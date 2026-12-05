# M04 – Customers & Sites

**Owner:** Member B · **Covers brief items:** "Manage customers and sites"; Customer (name, contact details) and Site (customer, address, coordinates for the map); CRUD for customers and sites.

## What it does
- **Customers page:** search, Active/Inactive/All, site counts, contact links (tap to call or email), add/edit, deactivate/reactivate, delete.
- **Customer detail page:** contact card, a map of the customer's sites, and the site list with access notes.
- **Sites page:** every site with its customer, searchable by site, address, city or customer, with a map of the current page.
- **Site form:** pick the location by **clicking the map, dragging the pin, typing coordinates, or "Use my location"** (GPS).

## Files
**Backend**
| File | Purpose |
|---|---|
| `Core/Entities/Customer.cs`, `Site.cs` | Rows; `SiteCount` and `CustomerName` are display-only extras from joins/sub-queries |
| `Core/Dtos/CustomerDtos.cs` | DTOs, queries and save requests for both |
| `Core/Validators/CustomerSiteValidators.cs` | Required fields, lengths, email/phone format, coordinate ranges |
| `Core/Services/CustomerService.cs`, `SiteService.cs` | Rules: delete only without dependents (otherwise 409 "deactivate instead"); sites only for active customers; coordinates rounded to 6 decimals |
| `Core/Interfaces/ICustomerRepository.cs` | Customer + site repository contracts |
| `Infrastructure/Repositories/CustomerRepository.cs`, `SiteRepository.cs`, `SqlHelpers.cs` | Dapper SQL; shared escaped `LIKE` helper (also used by users now) |
| `Api/Controllers/CustomersController.cs`, `SitesController.cs` | REST endpoints, office roles only |
| `Api/Program.cs` | Registrations; **request logging moved outside the exception handler** (see bugs) |
| `tests/.../CustomerSiteServiceTests.cs` | 10 tests |

**Frontend**
| File | Purpose |
|---|---|
| `shared/map/map.utils.ts` | `createMap()` (OpenStreetMap tiles, Lahore default), `pinIcon()` (CSS pin), `escapeHtml()` |
| `shared/map/map-picker.ts` | Click/drag/GPS location picker, emits rounded lat/lng |
| `shared/map/sites-map.ts` | Read-only multi-pin map that fits all pins; clicking a pin highlights the row |
| `shared/forms/field-error.ts` | One wording for every `<mat-error>` |
| `shared/ui/list-page.scss` | Shared list-page look (moved from the staff page) |
| `core/ui/record-actions.service.ts` | Same confirm → API → snackbar flow for deactivate/reactivate/delete everywhere |
| `features/office/customers/*` | API service, list page, detail page, form dialog |
| `features/office/sites/*` | Sites page and the site form with map picker |
| `angular.json` | Leaflet CSS added to global styles |

## Request flow: deleting a customer that still has sites
1. A row menu → **Delete** → `RecordActions.delete` → red confirmation "This cannot be undone." → Delete.
2. `DELETE /api/customers/1` → `CustomerService.DeleteAsync` → `CountSitesAsync(1)` = 2 → `ConflictException("has_dependents", "This customer has 2 site(s)… Deactivate it instead…")`.
3. `ProblemMapper` → **409** with that message → a red snackbar shows it word for word. Nothing is deleted.
4. The user picks **Deactivate** instead → confirmation explaining the consequence → `PATCH …/active {isActive:false}` → green snackbar.

## Design decisions
| Decision | Why | Rejected alternative |
|---|---|---|
| Delete allowed only when nothing depends on the record; otherwise 409 + "deactivate instead" | Job history must keep pointing at real sites and customers. The message tells the user what to do | Cascade delete (wipes history); a raw FK error (500, confusing) |
| New sites only for **active** customers (checked in the service) | Deactivated means "no new work"; existing work stays visible | Allowing it silently |
| Leaflet + OpenStreetMap | Free, no API key, no billing setup for group mates; widely used | Google Maps (key and billing); Mapbox (token) |
| CSS `divIcon` pins instead of Leaflet's PNG markers | Leaflet's default marker images break with bundlers (wrong asset paths); CSS pins can also be coloured by status later | Copying marker PNGs into assets |
| Coordinates rounded to 6 decimals on client and server | Matches `DECIMAL(9,6)`; about 10 cm is plenty | Storing raw doubles |
| Map picker: click, drag, type, or GPS | The planner in the office clicks; someone standing at the site taps "Use my location" | Typing coordinates only (nobody knows them) |
| Map re-fits after the container settles (`invalidateSize` + fit) | Maps inside dialogs or loading wrappers start with the wrong size and would show the wrong area | Fixed `setTimeout` without re-fitting (the bug we hit) |
| Shared `RecordActions` service | Customers, sites and later screens behave and read identically | Copy-pasted confirm/snackbar code per page |
| Customer filter by searching the customer name | One search box covers site, address, city and customer | A separate customer dropdown (more UI, same result) |

## Bugs found while building (and fixed)
- **The map showed no pins and the wrong area.** `fitBounds` ran while the container still had its initial size. Fixed by re-measuring and re-fitting after the layout settles.
- **Map tiles were scattered over the page.** The Leaflet CSS wasn't loaded. It's added in `angular.json` (the dev server must be restarted after editing `angular.json`).
- **Expected errors were logged as 500.** The request logger sat inside the exception handler, so it saw the exception before the handler turned it into 409/400. It now sits outside, and logs show `responded 409`.

## What breaks if…
- **The `CountSitesAsync` check is removed:** MySQL's `fk_sites_customer RESTRICT` still blocks the delete, but as an unhandled exception, so the user gets a 500 "Something went wrong" instead of advice.
- **`leaflet.css` is removed from `angular.json`:** map tiles render as a jumble over the page.
- **The re-fit in `SitesMap` is removed:** maps inside dialogs and cards open zoomed on the wrong place, with pins off-screen.
- **`escapeHtml` in popups is removed:** a site named `<img onerror=…>` would run script in the planner's browser (stored XSS through Leaflet popups, which use innerHTML).
- **`EnsureCustomerUsableAsync` is removed:** sites could be added to deactivated (or non-existent → FK 500) customers.

## Verified
- `dotnet test`: 38 tests pass (10 new).
- curl:
  - lists with site counts; search "canal" finds sites by name and by address
  - deleting a customer with sites → 409 with advice; deleting a site with jobs → 409
  - created a customer and site (coordinates rounded to 6 decimals), deleted both → 204
  - a site for a deactivated customer → 400 on `customerId`; an invalid site → errors for each field
- Browser:
  - the Sites page map shows all 12 Lahore pins
  - in the Add site dialog, clicking the map drops a pin and fills in the coordinates
  - the customer detail page shows the contact card, the map with 2 pins and the site list
  - the customers list shows site counts and contact links

## How to demo
1. **Customers** → open *Green Valley Apartments* → contact card + map with two pins → click a pin and its row highlights.
2. **Add site** → click the map (or "Use my location") → the coordinates fill in → save → the new pin appears.
3. Back on **Customers** → Delete *Green Valley Apartments* → the red snackbar explains it has sites → **Deactivate** instead → the **Add site** button is now disabled, with a tooltip saying why.
4. **Sites** → search "Lahore" or a customer name → the map updates to show those sites.
