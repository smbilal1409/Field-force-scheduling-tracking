# M06 – Planner UI: jobs, day view, week view

**Owner:** Member C · **Covers brief items:**
- "Create a job and assign it to a staff member for a date and time window"
- "A day view and a week view of who is doing what, with unassigned jobs clearly visible"
- the UI half of "Two planners, one job"
- one consistent way of showing status

## What it does
- **Schedule (day view):**
  - every field worker on an hour timeline (07:00–20:00), with a red "now" line on today
  - an **Unassigned tray** at the top: **drag a job onto a person to assign it**, or click it
  - drag an assigned job onto another person to reassign it
  - overlapping jobs stack in separate lanes
- **Schedule (week view):** staff × Monday–Sunday. The **Unassigned row comes first and is highlighted orange.** Click a day header to open that day; click an empty cell to create a job for that person and day.
- **Jobs list:** search, date range, status chips, staff (or "Unassigned only"), "Overdue only", paging. Opening `/office/jobs?overdue=true` or `?unassigned=true` pre-sets the filter, ready for the M10 dashboard to link to.
- **Job form:** title, customer → site cascade (picks the site automatically if there's only one), date picker, time window (end after start, checked on the client and the server), priority toggle, optional assignee, instructions.
- **Assign dialog:** each worker's number of jobs that day, plus **time-clash warnings** ("Overlaps 'CCTV camera repair' 11:00–13:00"). Free people are listed first; you can still "Assign anyway".
- **Job detail panel (slides in from the right):** details, contact (tap to call), access notes, failure reason, actions (Assign/Reassign, Edit, Unassign, Delete — only the ones the state machine allows), and the **status history timeline**.

## Files
| File | Purpose |
|---|---|
| `core/models/job.ts` | Job types matching the API; status labels and icons |
| `core/util/dates.ts` | Local-time date helpers (`toIsoDate`, `startOfWeek`, …) |
| `shared/ui/status-chip/status-chip.ts` | `<app-status-chip>` (colour + icon + text, plus an "Overdue" chip) and `<app-priority-badge>` – the only way status and priority are shown |
| `features/office/jobs/jobs.api.ts` | HTTP calls; repeats `status=` for arrays |
| `features/office/jobs/job-commands.service.ts` | **Every planner action in one place**, with conflict handling and the `changed$` stream |
| `features/office/jobs/job-form.dialog.ts` | Create/edit form |
| `features/office/jobs/assign.dialog.ts` | Staff picker with workload and clash detection |
| `features/office/jobs/job-detail.dialog.ts` | Side panel + `openJobDetail()` |
| `features/office/jobs/jobs.page.ts` | Jobs list |
| `features/office/schedule/schedule.page.*` | Day and week views, drag & drop, lane layout |
| `app.config.ts` | Native date adapter, `en-GB` locale (dd/mm/yyyy, Monday first) |
| `docker-compose.yml`, `appsettings.Development.json` | `DateTimeKind=Utc` in the connection string (see bugs) |

## Request flow: dragging a job onto a person
1. The day view renders unassigned jobs as `cdkDrag` cards. Each staff row is a `cdkDropList` whose `data` is the user id. They're connected through `cdkDropListGroup`.
2. On drop, `dropped(event)` gets `event.item.data` (the job) and `event.container.data` (the user id). Nothing happens if it's the same person, or if the state machine no longer allows "Assign" (`allowedActions`).
3. `JobCommands.assign(job, userId)` → `POST /api/jobs/{id}/assign { userId, rowVersion }`, using the version this screen loaded.
4. **OK:** a green snackbar "Assigned to Hira Javed." → `changed$` emits → the schedule (and any open panel) reloads quietly.
5. **409 `concurrency_conflict`:** a dialog says "This job was just changed by someone else" with the server's explanation → Reload → fresh data. The other planner's change is never overwritten.

## Design decisions
| Decision | Why | Rejected alternative |
|---|---|---|
| `JobCommands` service for all actions | List, day view, week view and detail panel behave identically; conflict handling is written once; `changed$` keeps every open view in sync | Each page calling the API itself |
| Unassigned **tray** above the day timeline, and a highlighted **first row** in the week view | The brief says unassigned jobs must be "clearly visible"; they can't be scrolled past | An "unassigned" filter you have to remember to turn on |
| Drag-to-assign **plus** an Assign button | Drag is fast with a mouse; the button works with keyboard, screen reader and touch | Drag only (inaccessible) |
| Assign dialog shows workload and clashes, but allows "Assign anyway" | No skills matching or route optimisation (out of scope), yet a planner shouldn't double-book by accident. They stay in control | Blocking overlaps (sometimes intended, e.g. two short jobs at one site) |
| Lane stacking (greedy interval partitioning) | Overlapping jobs stay readable instead of drawing on top of each other | Fixed one-line rows |
| Buttons come from the server's `allowedActions` | No duplicated state rules in Angular; impossible actions are never offered | Re-implementing the state machine in TypeScript |
| Detail as a right-side panel | You keep the schedule in view while inspecting a job | Navigating to a separate page |
| URL holds view and date (`?view=week&date=…`) | Refresh keeps your place, and a schedule link can be shared | State only in memory |
| Local-date helpers instead of `toISOString()` | `toISOString()` converts to UTC, so between 00:00 and 05:00 in Pakistan it gives **yesterday's** date | Built-in conversion |
| Status = colour + icon + text | Readable for colour-blind users; one consistent visual language | Colour alone |

## Bug found while building (and fixed)
**Times without a time zone.** MySQL `DATETIME` values came back as `2026-12-06T03:10:00`, with no `Z`, so the browser treated UTC times as local and history times were 5 hours off. Fixed at the source with `DateTimeKind=Utc` in the connection string: MySqlConnector now marks the values as UTC, and JSON includes the `Z`.

## What breaks if…
- **`JobCommands.fail`'s 409 branch is removed:** the second planner just sees a red error with stale data still on screen, and may try again and again.
- **`cdkDropListGroup` is removed:** the tray and the rows aren't connected, so dropping a card does nothing.
- **The `allowedActions.includes('Assign')` checks are removed:** started jobs become draggable; the server refuses with 409, but the UI invites a mistake.
- **`toIsoDate` is replaced by `toISOString().slice(0, 10)`:** after midnight in Pakistan the schedule opens on the previous day.
- **`changed$` subscriptions are removed:** after assigning from the panel, the schedule behind it still shows the job as unassigned until you refresh.

## Verified in the browser (admin, 1366×900)
- **Day view:** the tray shows 3 unassigned jobs; staff rows with coloured blocks; overlapping jobs stacked (Usman).
- **Drag** "Door access fault" onto Hira Javed → snackbar "Assigned to Hira Javed."; the block appears in her row at 12:00; the tray shows 2.
- **Two planners:** opened "Leaking pipe in kitchen" (v1). Planner 2 assigned it to Omar through the API (v2). Assigning from the stale panel → dialog "This job was just changed by someone else … assigned to Omar Farooq" → Reload → the panel shows Omar and the history "Unassigned → Assigned by Fatima Noor".
- **Assign dialog:** free people first, orange overlap warnings for busy ones.
- **Week view:** the Unassigned row is on top; status-coloured cards.
- **Jobs list:** Yesterday/Today labels, priority badges, status + Overdue chips.
- **New job:** customer → site cascade → Create → "Job created – it is waiting to be assigned."

## How to demo
1. **Schedule** (day) → point out the orange Unassigned tray → **drag** a job onto a person → snackbar, and the block appears.
2. Click the block → the side panel shows details, actions and the history timeline.
3. **Two browser windows** (planner and planner2) on the same job: assign in window 1, then assign in window 2 → the conflict dialog → Reload.
4. **Week** → the Unassigned row is impossible to miss → click a day header to jump to that day.
5. **Jobs** → filter "In progress" + a staff member, or "Overdue only".
