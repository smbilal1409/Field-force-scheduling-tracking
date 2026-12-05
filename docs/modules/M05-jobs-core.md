# M05 – Jobs core: CRUD, state machine, assignment, concurrency

**Owner:** Member C · **Covers brief items:**
- Job entity
- "A job moves through Created → Assigned → Started → Completed, or Failed with a reason … enforce it in the API"
- JobStatusHistory: "the status trail is never overwritten"
- CRUD for jobs and assignment
- job queries by staff and date (field) and by date range and status (planner)
- **"Two planners, one job"**
- the groundwork for **offline** retries

## What it does
This is the API that every job screen (M06–M11) uses. Planners query, create, edit, assign, unassign and delete jobs. The assigned field worker starts, completes or fails a job. Every status change goes through **one state machine**, runs in **one transaction** with its history row, and is protected against **two people changing the same job at once**.

## Files
**Core**
| File | Purpose |
|---|---|
| `Enums/JobEnums.cs` | `JobStatus`, `JobPriority`, `JobAction` |
| `StateMachine/JobStateMachine.cs` | The transition table (7 moves), `Next()` (throws 409 `invalid_transition` with a human message), `AllowedActions()`, `IsEditable()` |
| `Entities/Job.cs` | Job row plus joined site/customer/assignee fields; `JobStatusHistory` |
| `Dtos/JobDtos.cs` | `JobDto` (includes `allowedActions`, `isOverdue`, `rowVersion`, nested site), query, requests |
| `Validators/JobValidators.cs` | Title, site, date, window end after start, priority |
| `Interfaces/IJobRepository.cs` | Job and history repositories, `ITransactionRunner`, `ICompanyClock` |
| `Services/JobService.cs` | All job rules (see below) |
| `Exceptions/DomainExceptions.cs` | `DuplicateClientRequestException` (offline retry already applied) |

**Infrastructure**
| File | Purpose |
|---|---|
| `Repositories/JobRepository.cs` | One joined SELECT; filters (date range, statuses `IN @statuses`, staff, unassigned, overdue, search); `FOR UPDATE OF j` lock; updates guarded by `WHERE row_version = @expected` |
| `Repositories/JobHistoryRepository.cs` | Insert and select only; turns a duplicate `client_request_id` (MySQL 1062) into `DuplicateClientRequestException` |
| `Data/TransactionRunner.cs` | Open → BEGIN (READ COMMITTED) → work → COMMIT, or ROLLBACK on any exception |
| `Time/CompanyClock.cs` | "Today" and "now" in `Company:TimeZone` (Asia/Karachi) |

**API**
| File | Purpose |
|---|---|
| `Controllers/JobsController.cs` | Office only: list, create, update, assign, unassign, delete |
| `Controllers/JobActionsController.cs` | Any logged-in user: get, history (the service enforces ownership); field staff only: start, complete, fail |
| `Controllers/MeController.cs` | `GET /api/me/jobs?date=`: my jobs in the order to do them |
| `Program.cs`, `appsettings*.json`, `docker-compose.yml` | Registrations; enum names in error bodies too; `Company__TimeZone` |

**Tests:** `JobStateMachineTests.cs` (every status × action pair), `JobServiceTests.cs` (19 rules), `Fakes/InMemoryJobs.cs`. **86 tests in total.**
**Diagram:** `docs/diagrams/job-state.md`.

## Request flow: a field worker taps "Start"
1. `POST /api/jobs/27/start {clientRequestId: "…uuid…"}` with the worker's token. `[Authorize(Roles="FieldStaff")]` passes.
2. `JobService.FieldActionAsync`: has this `clientRequestId` already been applied? If yes, return the job as it is (an offline retry).
3. `TransactionRunner` → BEGIN.
4. `SELECT … FROM jobs … WHERE id = 27 FOR UPDATE OF j` locks the job row. Any other request for job 27 now waits.
5. Is the job assigned to this worker? (no → 403). Check the request id again (a duplicate may have committed while we waited).
6. `JobStateMachine.Next(Assigned, Start)` → `Started`. (From `Completed` it would throw 409 "This job is already completed, so it cannot be started.")
7. `UPDATE jobs SET status='Started', started_at=…, row_version = row_version + 1 WHERE id = 27 AND row_version = 2`.
8. `INSERT INTO job_status_history (…, 'Assigned', 'Started', worker, now, …, clientRequestId)`.
9. COMMIT → the lock is released → return the updated job (`allowedActions: ["Complete", "Fail"]`).

## Two planners, one job (our decision)
- Every job has `row_version`. Planners load it with the job and **send it back** with every change (edit, assign, unassign, delete).
- The service locks the row and compares versions. If someone else saved first, the version differs → **409 `concurrency_conflict`**, plus a message saying what changed ("…it is now assigned, assigned to Usman Tariq. Reload it and try again.") and **the current job** in `current`.
- **The first save wins and the second planner is told. Nobody is silently overwritten.** The UI (M06) shows a "reload" dialog.
- Why not lock a job while a planner has it open (pessimistic locking)? Planners leave forms open for minutes, which would block colleagues and needs lock timeouts. Conflicts are rare; telling the second person is cheap and clear.
- Why lock the row (`FOR UPDATE`) at all, then? To make "check version → update → write history" one indivisible step. It also protects field actions, which don't carry a version (an offline phone may hold an old one).

## Other design decisions
| Decision | Why | Rejected alternative |
|---|---|---|
| State machine as a lookup table + `Next()` | One place to read, test and explain; impossible to forget a check in one endpoint | `if` statements spread through controllers |
| `allowedActions` in every `JobDto` | The UI shows only valid buttons, with no duplicated rules in Angular. The server still checks | Angular re-implementing the flow |
| Job update + history insert in **one transaction** | The trail can never disagree with the job (no "Started" job without a history row) | Two separate saves |
| `complete` requires a report (409 `report_required`) | The brief's report (notes, photo, signature) is the proof of work; prevents empty completions | Completing without evidence |
| Fail allowed from Assigned too | "Couldn't get into the site" happens before work starts | Forcing a fake "Start" first |
| Edit and delete only before work starts | Started and finished jobs are history; changing them would falsify the record | Editable forever |
| Field staff reading someone else's job → **404** | Doesn't reveal that the job exists | 403 |
| `clientRequestId` + UNIQUE column + re-check after lock | An offline phone may send the same action twice; it's applied exactly once, and every copy gets 200 | Hoping retries never happen |
| "Overdue" and "today" in company time (`ICompanyClock`) | Windows are local times; the server may run in UTC | `DateTime.Now` on the server |
| READ COMMITTED transactions | Combined with explicit row locks, it's simpler and takes fewer gap locks than MySQL's default REPEATABLE READ | Default isolation |

## Bugs found while building (and fixed)
1. **Field staff got 403 on start.** `[Authorize]` attributes on a controller and on an action are combined with **AND**, so an office-only controller can't contain field endpoints. Fixed by splitting them into `JobActionsController`.
2. **500 when reading history.** MySqlConnector maps `CHAR(36)` to `Guid` automatically; the entity used `string`. `ClientRequestId` is now `Guid?`.
3. **The `current` job in error bodies had numeric statuses.** ProblemDetails is written with the minimal-API JSON options, not MVC's, so `ConfigureHttpJsonOptions` now adds the enum converter too.

## What breaks if…
- **`FOR UPDATE OF j` is removed:** two requests can read the same version at the same moment, and both pass the check. The row-version `WHERE` still saves the job row, but the second request's history insert could happen before it discovers the conflict.
- **The `WHERE row_version = @expected` in the UPDATEs is removed:** the version check depends only on the service code. A future method that forgets `EnsureVersion` would silently overwrite.
- **`JobStateMachine.Next` is bypassed (e.g. setting `job.Status` directly):** a completed job could be started again, which is exactly what the brief warns about.
- **`client_request_id` UNIQUE or the request-id checks are removed:** an offline retry creates a second "Started" history row, and the trail lies.
- **`IsEditable` checks are removed:** planners could rewrite the date or site of a job that has already been completed.
- **`ICompanyClock` is replaced with UTC:** from 00:00 to 05:00 PKT the field app shows yesterday's jobs, and "overdue" is wrong by 5 hours.

## Verified (real MySQL, curl)
- Today's list returns 11 jobs; `status=Created&status=Started` filters correctly; `overdue=true` returns yesterday's unfinished job.
- `/me/jobs` for staff1 is in time order, and `allowedActions` matches each status.
- **Two planners:** A assigns with v1 → OK (v2). B assigns with v1 → **409 `concurrency_conflict`**, with A's assignment in `current`.
- Another worker: GET → 404, start → 403. A planner trying start → 403.
- Start sent 3 times with the same `clientRequestId` → all 200, one history row. 4 near-parallel copies → one "Started".
- Complete without a report → 409 `report_required`. Editing a started job → 409. Fail with no reason → 400. Fail with a reason → `Failed`, `allowedActions: []`.
- Start on a failed job → 409 "This job was marked as failed, so it cannot be started."
- The history shows each step with names. Deleting history in MySQL is still blocked by the trigger.

## How to demo (Swagger)
1. Authorize as **planner** → `GET /api/jobs?from=<today>&to=<today>`.
2. `POST /api/jobs` with `assignedUserId: 4` → `status: Assigned`, `rowVersion: 2`.
3. As **planner2**, `POST /api/jobs/{id}/assign` with `rowVersion: 1` → 409 with a clear message and the current job.
4. Authorize as **staff1** → `POST /api/jobs/{id}/start` → Started. Call start again → 409 invalid_transition.
5. `POST /api/jobs/{id}/complete` → 409 `report_required` (reports come in M08). `GET /api/jobs/{id}/history` → the full trail.
