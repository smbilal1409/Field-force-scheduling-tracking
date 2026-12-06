# Viva guide – Member C: Jobs core & Planner UI (M05, M06)

## 1. The 60-second pitch
"I built the heart of the system: jobs.
- **One status flow:** every status change goes through one state machine. Created → Assigned → Started → Completed, or Failed with a reason. Anything else is refused with 409, for example 'This job is already completed, so it cannot be started.'
- **One transaction per change:** each change locks the job row, checks the rules, updates the job and writes a history row, all in one transaction.
- **Two planners, one job:** every change sends back the version the planner loaded. If someone else saved first, the second planner gets 409 and a 'reload' dialog, so no change is silently overwritten.
- **The planner screens:** a day view where you drag unassigned jobs onto people, a week view, a jobs list with filters, and a detail panel showing the history."

## 2. Concepts to know first
- **State machine:** a fixed set of states and allowed transitions. Ours is a lookup table `(fromStatus, action) → toStatus`.
- **Transaction:** a group of SQL statements that commit together or not at all (rollback on error).
- **Row lock (`SELECT … FOR UPDATE`):** the row stays locked until the transaction ends; a second request for the same job waits.
- **Optimistic concurrency:** don't lock while the user edits. When saving, check that nobody changed the row since you loaded it (`row_version`). If they did, refuse with 409.
- **Idempotency:** doing the same request twice has the same effect as once. Here that's done with `clientRequestId`.
- **HTTP 409 Conflict:** "your request conflicts with the current state." We use it for `invalid_transition`, `concurrency_conflict` and `report_required`.
- **Signals (Angular):** reactive values. `computed()` recalculates automatically when its inputs change.
- **CDK drag & drop:** `cdkDrag` items and `cdkDropList` targets. `cdkDropListGroup` connects the lists.

## 3. Code walkthrough
**Backend**
1. `Core/StateMachine/JobStateMachine.cs`:
   - the `Transitions` dictionary (7 entries)
   - `Next()` throws `ConflictException("invalid_transition", Explain(...))`
   - `AllowedActions()` tells the UI which buttons to show
   - `IsEditable()`
2. `Core/Services/JobService.cs`, the most important file:
   - `CreateAsync`: validate, check the site is active and the staff member assignable, then in a transaction insert the job, add a "Created" history row and, if an assignee was given, call `ApplyAsync(Assign)`
   - `AssignAsync` / `UnassignAsync` / `UpdateAsync` / `DeleteAsync`: `LockAsync` (FOR UPDATE) → `EnsureVersion(job, request.RowVersion)` → the rules → save
   - `FieldActionAsync` (start/complete/fail):
     1. if the `clientRequestId` was already applied, return the job as it is
     2. lock the row and check the assignee is the caller
     3. **check the request id again** (a duplicate may have committed while we waited for the lock)
     4. `ApplyAsync`
   - `ApplyAsync`: `JobStateMachine.Next` → change → `UpdateStatusAsync(... expectedRowVersion)` → history row
   - `Stale()` builds the 409 message with the current assignee, and includes the current job
   - `IsOverdue()`: not finished and the window has passed, in company time
3. `Infrastructure/Repositories/JobRepository.cs`:
   - one joined `Select` (site, customer, assignee, `EXISTS` report)
   - `GetForUpdateAsync` uses `FOR UPDATE OF j` (locks only the job row)
   - `ListAsync` filters, including `IN @statuses` and the overdue condition
   - the updates use `WHERE id = @Id AND row_version = @expected`
4. `Infrastructure/Data/TransactionRunner.cs`: BEGIN (READ COMMITTED) → work → COMMIT, or ROLLBACK.
5. `Api/Controllers/JobsController.cs` (office) and `JobActionsController.cs` (any user: get/history; field staff: start/complete/fail). They're split because **controller and action `[Authorize]` attributes combine with AND** (a bug we hit).
6. Tests: `JobStateMachineTests.cs` (every status × action pair) and `JobServiceTests.cs` (the concurrency conflict keeps planner A's change, idempotent start, `report_required`, …).

**Frontend**
7. `features/office/jobs/job-commands.service.ts`: every planner action. `fail()` turns 409 `concurrency_conflict` into the "changed by someone else → Reload" dialog. `changed$` makes all open views reload.
8. `features/office/schedule/schedule.page.*`:
   - **day view:** `dayRows` computed; `placeInLanes` (greedy lanes for overlapping jobs); the unassigned tray; `dropped()` → `commands.assign(job, userId)`; the now-line
   - **week view:** `weekCells` map keyed by `userId|date`, with the unassigned row first
9. `assign.dialog.ts`: loads the staff and that day's jobs, counts each person's jobs, detects overlaps (`a.start < b.end && b.start < a.end`), sorts free people first.
10. `job-detail.dialog.ts`: the side panel; buttons come from `allowedActions`; the history timeline; the report (M08).
11. `job-form.dialog.ts`: the customer → site cascade, a date picker, `windowOrder` validator (end > start), priority.
12. `core/util/dates.ts`: `toIsoDate` uses **local** date parts (`toISOString` would give yesterday's date after midnight in Pakistan).

## 4. Why it is built this way
| Decision | Why / alternative |
|---|---|
| A state machine table | One place to read and test; scattered `if`s get forgotten in one endpoint |
| Lock + version check + history in one transaction | The trail can't disagree with the job; two requests can't interleave |
| Optimistic concurrency for planners | Locking while a form is open blocks colleagues and needs timeouts |
| Field actions don't send a version | Offline phones may hold an old version; the row lock + state machine + request id are enough |
| `allowedActions` from the server | No duplicated rules in Angular; impossible buttons are never shown |
| Drag & drop **plus** an Assign button | Drag is fast; the button is accessible (keyboard, touch, screen reader) |
| Clash warning but "Assign anyway" | No skills or routing optimisation in scope; the planner stays in control |
| Complete requires a report | The report is the evidence of the work |

## 5. What breaks if…
1. **Status is set without `JobStateMachine.Next`:** a completed job can be started again.
2. **`FOR UPDATE OF j` is removed:** two requests read the same version at once, and both may pass the checks before either saves.
3. **`WHERE row_version = @expected` is removed:** only the service's check protects you; a future method that forgets it overwrites silently.
4. **The second request-id check (after the lock) is removed:** two identical offline retries arriving together → the second gets 409 instead of 200.
5. **The history insert is moved outside the transaction:** a crash between the two writes leaves a Started job without a history row.
6. **The 409 handling in `JobCommands.fail` is removed:** the second planner sees a red error with stale data and keeps retrying.
7. **`cdkDropListGroup` is removed:** dropping a card does nothing.
8. **`toIsoDate` is replaced by `toISOString()`:** the schedule shows the wrong day after midnight.

## 6. Likely viva questions
1. **Show the state diagram and where it's enforced.** `docs/diagrams/job-state.png` and `JobStateMachine.cs`, tested by `JobStateMachineTests`.
2. **What happens if someone POSTs `/start` on a completed job?** `Next(Completed, Start)` throws → 409 `invalid_transition` "This job is already completed, so it cannot be started."
3. **Two planners assign the same job at the same moment. Walk me through it.** Both loaded v1. A's request locks the row, sees v1, assigns and commits v2. B's request was waiting for the lock; it then sees v2 ≠ v1 → 409 with "assigned to Usman", and the UI shows the reload dialog. A's change is kept.
4. **Why lock the row if you already check the version?** To make check → update → history one atomic step, and to protect field actions that carry no version.
5. **What is `clientRequestId` for?** An offline phone may resend the same action; the server recognises it (UNIQUE column + checks) and applies it only once.
6. **Why can a job fail from Assigned?** "Couldn't get into the site" happens before work starts.
7. **Why can't planners edit a started job?** That would rewrite the record of work already being done.
8. **How is "overdue" defined?** Not completed/failed, and the date is past, or it's today and `window_end` has passed (company time). The same definition is used in the list, the job DTO and the dashboard.
9. **How does the day view position jobs?** `left = (start − 07:00) / 13 h`, `width = duration / 13 h`. Overlapping jobs are placed in the first free lane (greedy interval partitioning).
10. **How do you detect a time clash in the assign dialog?** Two intervals overlap if `startA < endB && startB < endA`.
11. **Why are there two jobs controllers?** ASP.NET combines controller-level and action-level `[Authorize]` with AND, so field staff could never pass the office-only controller.
12. **What does READ COMMITTED change?** Each statement sees committed data; with explicit row locks we don't need REPEATABLE READ's snapshot and gap locks. It also lets the re-check after the lock see a duplicate that just committed.
13. **How do the open screens stay in sync after a change?** `JobCommands.changed$` emits, and the schedule, list and panel subscribe and reload.

## 7. Hands-on exercises
1. Add a "Cancelled" status for jobs that are no longer needed: the ENUM migration, `JobStatus`, a transition `(Created|Assigned, Cancel) → Cancelled`, tests, and a button in the panel.
2. Add a unit test: unassigning a Started job → 409.
3. Show the number of jobs per day in the week view header.
4. In the assign dialog, disable "Assign" when the chosen person is deactivated (think about where that information comes from).
5. Add a `priority` filter to the jobs list (backend `JobQuery` and the UI chips).

## 8. Demo script
1. **Schedule (day):** the unassigned tray → drag a job onto a person → snackbar, and the block appears.
2. **Two windows** (planner and planner2) on the same job: assign in one, assign in the other → the conflict dialog → Reload.
3. Open a job → the history timeline → Swagger as a field user: `start` on a completed job → 409 with its message.
4. Run `dotnet test` → show the state machine tests (the full matrix).
