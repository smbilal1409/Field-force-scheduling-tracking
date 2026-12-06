# M03 – Users / staff management

**Owner:** Member B · **Covers brief items:** "Manage staff" (office), User entity with "role and active status", CRUD for users, "every destructive action asks for confirmation", "every save tells the user it succeeded", "forms validate on the client and report server-side errors against the right field".

## What it does
Office users manage accounts on the **Staff** page: search, filter by role and status, page through the list, add a person, edit details or reset a password, deactivate or reactivate, and delete an account that has no history yet. Administrators manage everyone. Planners see and manage **field staff only**. It also adds the shared UI pieces every later screen reuses.

## Files
**Backend**
| File | Purpose |
|---|---|
| `Core/Dtos/UserRequests.cs`, `PagedResult.cs` | Query, create, update and set-active request shapes; one page of results plus the total |
| `Core/Validators/UserValidators.cs` | FluentValidation rules: name, email, password (8+, a letter and a digit, max 72), phone |
| `Core/Validators/ValidationExtensions.cs` | `ValidateOrThrowAsync()` turns failures into errors keyed by camelCase field names |
| `Core/Services/UserService.cs` | Rules: planner scope, no self-deactivation or self-deletion, delete only without references, no changing your own role, unique email, hashing |
| `Infrastructure/Repositories/UserRepository.cs` | Paged, filtered list (`COUNT` + page in one round trip); insert/update; deactivation in a transaction that ends duty; `CountReferencesAsync` + `DeleteAsync` (FK refusal → false) |
| `Api/Controllers/UsersController.cs` | `GET/POST /api/users`, `GET/PUT/DELETE /api/users/{id}`, `PATCH /api/users/{id}/active`; `[Authorize(Roles = Office)]` |
| `Api/Security/TokenValidationEvents.cs` | On every request: reject the token if the account is inactive or its role has changed |
| `tests/.../UserServiceTests.cs`, `Fakes/InMemoryUserRepository.cs` | 13 tests for the rules; an in-memory repository so no MySQL is needed |

**Frontend**
| File | Purpose |
|---|---|
| `core/ui/notification.service.ts` | Green success and red error snackbars, the same everywhere |
| `core/ui/confirm.service.ts`, `shared/ui/confirm-dialog/` | `confirm.ask({...})` → `Observable<boolean>`; red button for destructive actions |
| `shared/ui/page-header/` | Page title, subtitle and action buttons, consistent on every office page |
| `styles.scss` | `.ff-pill` status pills, snackbar colours |
| `features/office/staff/staff.api.ts` | The only place that calls `/api/users` |
| `features/office/staff/staff.page.*` | Table: debounced search, role filter (admin only), Active/Inactive/All, server-side paging, row actions, all three load states |
| `features/office/staff/user-form.dialog.ts` | Create/edit form with client validation matching the server rules; server errors shown under the right field |

## Request flow: "Add person" with an email that already exists
1. The dialog validates on the client (required fields, email format, password rule) before anything is sent.
2. `StaffApi.create()` → `POST /api/users` with the bearer token.
3. JWT middleware checks the signature. `TokenValidationEvents` loads the caller and confirms they're still active with the same role. `[Authorize(Roles = "Admin,Planner")]` passes.
4. `UserService.CreateAsync` runs the validator (OK), checks planner scope (OK), then `EmailExistsAsync` → **true** → `DomainValidationException("email", "This email is already used…")`.
5. `GlobalExceptionHandler` → `ProblemMapper` → **400** `{ errors: { email: [...] } }`.
6. `applyServerErrors(form, err)` finds the `email` control and sets `{server: message}`. `<mat-error>` shows it under the Email field.
7. The user fixes it and saves again → 201 → the dialog closes with the new user → a green snackbar says "Sana Iqbal was added." → the list reloads.

## Design decisions
| Decision | Why | Rejected alternative |
|---|---|---|
| Delete only while nothing refers to the user; otherwise deactivate | The brief asks for CRUD on users, and an account created by mistake should be removable. Once jobs, history, reports, duty sessions or pings reference the person, deleting would break the audit trail, so the API answers 409 `has_dependents` ("deactivate instead"). The foreign keys (`ON DELETE RESTRICT`) are the last guard if a job is assigned between the check and the delete | Never deleting (not full CRUD); hard delete with cascade (lost history) |
| Planner scope enforced in the **service**, even in `List` | A planner sending `?role=Admin` still gets field staff only; the UI hiding the filter isn't security | Trusting the client filter |
| Planner asking for an admin's id → **404**, not 403 | Doesn't confirm that the account exists | 403 (leaks existence) |
| Can't deactivate yourself or change your own role | Prevents locking yourself (or the last admin) out by accident | Allowing it and hoping |
| Token re-checked against the DB on every request | Deactivation and role changes take effect on the next request, not after the token expires (up to 10 h). Costs one primary-key lookup | Short-lived tokens plus refresh tokens (more moving parts); accepting the delay |
| Deactivation also ends duty in the same transaction | Privacy: a deactivated person must stop being tracked immediately (sets up M09) | Leaving them "on duty" |
| FluentValidation, errors keyed by camelCase field name | Rules live in one readable class; keys match Angular control names, so errors land on the right field automatically | `if` statements spread through the service |
| Client validators mirror the server rules | Instant feedback without a round trip. The server still validates, because the client can be bypassed | Server-only validation (slow feedback) |
| Server-side paging and search (`LIMIT/OFFSET`, `LIKE` with escaped `%`/`_`) | Scales beyond a few hundred users; downloads only one page | Loading every user into Angular |
| `COUNT` + page in one `QueryMultiple` call | One round trip instead of two | Two separate queries |
| Search debounced by 300 ms | One request when typing pauses, not one per key | Searching on every keystroke |
| Validators registered by hand in `Program.cs` | Avoids another NuGet package on a slow connection; two lines are clear | `AddValidatorsFromAssembly` (needs the DI-extensions package) |

## Bug found while building (and fixed)
`UPDATE users SET is_on_duty = 0, duty_changed_at = IF(is_on_duty = 0, …)`: MySQL applies `SET` assignments **left to right**, so the second expression already saw the new value. The assignment that reads `is_on_duty` now comes first, with a comment explaining why.

## What breaks if…
- **The `Role = IsAdmin ? query.Role : FieldStaff` line is removed:** planners could list administrators and planners (with emails and phones) by changing the URL.
- **`TokenValidationEvents` is removed:** a deactivated employee keeps full API access until their token expires, up to 10 hours later.
- **`EscapeLike` is removed:** searching for `_` or `%` matches everything, which is confusing (not a security hole, because the value is still a parameter).
- **`applyServerErrors` is removed:** a duplicate email shows only a generic banner, and the user has to guess which field is wrong.
- **The `ROLE_LABELS`/`roleLabel()` helper is removed:** raw enum values like "FieldStaff" appear in the table instead of "Field staff".
- **The duty-ending SQL in `SetActiveAsync` is removed:** a deactivated staff member who was on duty would still show on the live map.

## Verified
- `dotnet test`: 28 tests pass (13 new).
- curl:
  - admin sees everyone; a planner asking for `role=Admin` gets field staff only; search works
  - field staff → 403; invalid create → 400 with `fullName` and `password` errors; a planner creating an admin → 403
  - created a user and logged in → 200; deactivated them → **their existing token got 401 at once**
  - deactivating yourself → 400 on `isActive`
- Browser (admin):
  - the table renders
  - a short password is blocked on the client
  - a duplicate email shows the server message under Email
  - a valid save shows a snackbar and the list refreshes
  - Deactivate → red confirmation dialog → the user disappears from the Active list, with a snackbar

## How to demo
1. Log in as **Administrator** → Staff. Show the search ("zain"), the role filter, and Active/Inactive/All.
2. **Add person** with email `staff2@fieldforce.local` → the server error appears under Email. Change it → saved, with a snackbar.
3. Row menu → **Deactivate** → the confirmation explains the consequences → the user is gone from Active. Switch to Inactive → **Reactivate**.
4. Log in as **Planner** → Staff shows field staff only. The role list in the form offers only "Field staff".
5. Two browsers: log in as a staff member in one, deactivate them in the other. Their next action gets 401 and they're back at login.
