# Viva guide – Member B: Database, Users, Customers & Sites (M01, M03, M04)

## 1. The 60-second pitch
"I designed the database and built the management screens.
- **The database:** 9 MySQL tables with foreign keys and CHECK constraints, created by migration scripts. The job status history is **append-only**, enforced by MySQL triggers. The demo data is dated relative to today, so the demo always has fresh jobs.
- **Staff:** admins manage everyone, planners manage field staff only. An account can be deleted only while it has no jobs, history or location data (e.g. created by mistake); otherwise it is deactivated, and deactivation locks the person out and stops tracking at once.
- **Customers and sites:** each site has map coordinates, picked by clicking a Leaflet map. Records with history can't be deleted; the system tells you to deactivate them instead."

## 2. Concepts to know first
- **Primary key / foreign key:** a PK identifies a row; an FK points to another table's PK. `ON DELETE RESTRICT` refuses to delete a parent that has children; `CASCADE` deletes the children too.
- **CHECK constraint:** a rule the database enforces on every insert or update (`CHECK (window_end > window_start)`).
- **UNIQUE index:** no two rows may share the value (emails, `client_request_id`).
- **Index:** a sorted lookup structure that makes `WHERE`/`ORDER BY` fast. `ix_jobs_assignee_date` makes "my jobs today" fast.
- **Trigger:** SQL that runs automatically before or after a change. Ours raise an error (`SIGNAL SQLSTATE '45000'`) to block it.
- **Migration:** a numbered script that changes the schema. It's never edited after being committed; you add a new one instead.
- **Soft delete (deactivate):** keeping the row but marking it inactive, so history still points at it.
- **Validation (FluentValidation):** rules like "email required and valid", written once in C#. The errors are keyed by field name, so Angular can show each under the right input.
- **Paging:** `LIMIT @take OFFSET @skip`, plus a `COUNT(*)` for the total.
- **Leaflet:** a JavaScript map library. OpenStreetMap supplies the map tiles (free, no key).

## 3. Code walkthrough
**Database**
1. `Infrastructure/Migrations/Scripts/0001_initial_schema.sql`: read every table's comments.
   - `jobs` has `row_version`, and the CHECKs `ck_jobs_window`, `ck_jobs_assignee` and `ck_jobs_failure`
   - `job_status_history` has `client_request_id UNIQUE` and `ON DELETE CASCADE`
   - `location_pings` has `UNIQUE (user_id, recorded_at)`
2. `0002_status_history_append_only.sql`: two triggers (`BEFORE UPDATE`, `BEFORE DELETE`). A single statement each, so no `DELIMITER` is needed (MySqlConnector doesn't support it).
3. `0003_seed_demo_data.sql`:
   - `@today = CURDATE()` and `@utc_offset_min` (local → UTC)
   - 25 jobs, inserted, then `UPDATE … started_at/completed_at`
   - the history is **generated** from the jobs with `INSERT … SELECT`
4. `Infrastructure/Data/DapperConfig.cs`: `MatchNamesWithUnderscores` maps `scheduled_date` to `ScheduledDate`; type handlers turn MySQL DATE/TIME into `DateOnly`/`TimeOnly`.

**Users (M03)**
5. `Core/Validators/UserValidators.cs`: name, email, password (8+ characters, a letter and a digit, max 72 because of BCrypt), phone pattern.
6. `Core/Services/UserService.cs`:
   - `ListAsync` forces `Role = FieldStaff` for planners
   - `CreateAsync`: unique email, BCrypt hash
   - `UpdateAsync`: you can't change your own role
   - `SetActiveAsync`: you can't deactivate yourself
   - `DeleteAsync`: you can't delete yourself; `CountReferencesAsync` > 0 → 409 `has_dependents` ("deactivate instead"). If a job is assigned in between, the foreign key refuses the delete and the repository returns false → same 409
   - `LoadManageableAsync`: planners asking for an admin get **404**
7. `Infrastructure/Repositories/UserRepository.cs`:
   - `ListAsync` builds the `WHERE` from fixed fragments, with values as parameters
   - `QueryMultiple` runs `COUNT` and the page in one round trip
   - `SetActiveAsync` uses a transaction that also ends the duty session, and the **SET order** matters (comment in code)
8. Frontend `features/office/staff/*`:
   - the table with debounced search (300 ms), filters and paging
   - `user-form.dialog.ts` with client validators matching the server's
   - `applyServerErrors` puts a server message such as "email already used" under the Email field

**Customers & sites (M04)**
9. `CustomerService.DeleteAsync`: counts the customer's sites; if there are any → `ConflictException("has_dependents", "…Deactivate it instead")` → 409. `SiteService` does the same with jobs, and only allows sites for **active** customers.
10. `shared/map/map.utils.ts`: `createMap` (OSM tiles), `pinIcon` (CSS pin), `escapeHtml` (popups use HTML).
11. `shared/map/map-picker.ts`: click, drag the pin, or "Use my location" → rounded lat/lng.
12. `shared/map/sites-map.ts`: many pins, `fitBounds`, and a re-fit after `invalidateSize` (the bug we fixed).
13. `core/ui/record-actions.service.ts`: one confirm → API → snackbar flow for deactivate/reactivate/delete.

## 4. Why it is built this way
| Decision | Why / alternative |
|---|---|
| ENUM columns for status and role | The database itself rejects bad values; lookup tables would be overkill for 3–5 fixed values |
| CHECK constraints | The last line of defence, even if service code has a bug |
| Triggers for append-only history | The brief says "never overwritten"; the code alone can't stop someone with Adminer |
| UTC timestamps + local DATE/TIME for job windows | Audit times are unambiguous; "09:00–11:00" means company time |
| Deactivate instead of delete | History, reports and pings reference users and sites |
| Planner scope enforced in the service | The UI hiding the role filter isn't security; a crafted URL must still get field staff only |
| 404 (not 403) for hidden users | Doesn't confirm the record exists |
| Leaflet/OSM | Free, no API key or billing for group mates |
| Coordinates as DECIMAL(9,6) | Exact; about 10 cm precision |

## 5. What breaks if…
1. **The triggers in 0002 are removed:** history can be edited or deleted silently.
2. **`ck_jobs_assignee` is removed:** an "Assigned" job without a person could exist and would be invisible in every view.
3. **`MatchNamesWithUnderscores` is removed:** every multi-word column stays empty in C# objects.
4. **`AllowUserVariables=true` is removed from the connection string:** the seed's `SET @today` fails.
5. **The planner `Role` override in `UserService.ListAsync` is removed:** planners can list admins via the URL.
6. **`CountSitesAsync` is removed:** deleting a customer with sites causes an FK error, and the user sees a 500 "Something went wrong".
7. **`escapeHtml` is removed:** a site named `<img onerror=…>` runs script in planners' browsers (stored XSS).
8. **The map re-fit is removed:** pins are off-screen when the map opens inside a card or dialog.

## 6. Likely viva questions
1. **Why is history append-only, and how do you enforce it?** It's an audit trail; changing it would falsify the record. The code only inserts, and MySQL triggers refuse UPDATE and DELETE. (Show it: try `DELETE FROM job_status_history` in Adminer.)
2. **What if you need to delete a job that has history?** Only jobs that haven't started can be deleted, and their history goes with them through `ON DELETE CASCADE`. MySQL doesn't fire triggers for cascades.
3. **How are migrations run, and why never edit an old one?** DbUp runs scripts not yet in `schemaversions`. A database that already ran the old version would never see the edit.
4. **Why are dates in the seed relative to CURDATE()?** So the demo on 22 December still has "today's" jobs.
5. **How do you avoid SQL injection in the search?** The value is a parameter; `%`/`_` are escaped (`LikeContains`), so they match literally.
6. **Explain the users list query.** Optional filters add fixed `AND …` fragments; `COUNT(*)` and the page run in one `QueryMultiple`, ordered active first, then by name.
7. **What happens when an admin deactivates a field worker who's on duty?** In one transaction: their duty session ends (reason "Deactivated") and `is_on_duty` becomes 0. Their existing token gets 401 on the next request.
8. **Why can't an admin deactivate themselves?** To prevent accidental lock-out, possibly of the last admin.
9. **Show how a server validation error reaches the right field.** The service throws `DomainValidationException("email", …)` → 400 with `errors.email`; `applyServerErrors` finds the `email` control and sets `{server: message}` → `<mat-error>`.
9b. **Why can a user be deleted only sometimes?** The brief asks for CRUD on users, so an account nobody has used yet can be removed. Once jobs, status history, reports or pings point at the person, deleting them would leave the trail pointing at nobody, so we answer 409 and offer deactivation.
10. **Why can't you delete a site that has jobs?** The jobs' history would point at nothing. We return 409 with advice to deactivate instead.
11. **How does the map picker work?** A Leaflet click event gives lat/lng, which are rounded to 6 decimals and patched into the form; dragging the pin does the same. "Use my location" calls `navigator.geolocation.getCurrentPosition`.
12. **Why did the map show the wrong area once?** `fitBounds` ran before the container had its final size; we now call `invalidateSize` and fit again.
13. **What index would you add for searching customers by name, and why?** There already is one, `ix_customers_name`. A leading-wildcard `LIKE '%x%'` can't use it, though; a FULLTEXT index would be the next step.
14. **Why BIGINT for location ping ids?** Pings grow fastest (one per minute per worker), and INT would overflow sooner.

## 7. Hands-on exercises
1. Add a `postal_code` column to sites: a new migration `0004_…sql`, then the entity, DTO, validator, repository SQL and site form.
2. Add a staff filter "On duty only" on the Staff page (the backend query parameter and the UI toggle).
3. Write a unit test: a planner trying to *update* an admin gets 404 (`UserServiceTests`).
4. Show each customer's number of jobs this month on the customer detail page (one SQL `COUNT`).
5. Add an index on `jobs(status)` in a new migration and explain when MySQL would use it.

## 8. Demo script
1. Adminer: show the tables, then try the DELETE on history → the trigger error.
2. **Staff:** search "zain"; add a person with an existing email → the error under the field; save → snackbar; deactivate → confirmation dialog.
3. **Customers** → open one → the map of its sites → **Add site** → click the map → save.
4. Delete a customer that has sites → the red snackbar explains "deactivate instead".
