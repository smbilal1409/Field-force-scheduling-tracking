# Viva guide – Member E: Location tracking, Privacy & Dashboard (M09, M10)

## 1. The 60-second pitch
"I built location tracking, its privacy rules, and the dashboard.
- **Duty:** field staff switch **On duty** to share location, and only then does the phone use GPS. It sends a point at most every minute or 50 metres.
- **The server enforces privacy:** it refuses points from anyone off duty, only allows duty on work days and hours, ends everyone's duty automatically at 20:00, shows the office only current positions and today's route, and deletes points after 30 days.
- **The live map** shows who is where and which job they're on.
- **The dashboard** counts completed, in-progress, overdue and unassigned jobs with **one SQL query on the server**, as the brief requires."

## 2. Concepts to know first
- **Geolocation API:** `navigator.geolocation.watchPosition(success, error, options)` gives repeated fixes (lat, lng, accuracy, timestamp); `clearWatch` stops it. HTTPS only.
- **Throttling:** not sending every fix; ours sends at most one per minute unless the worker moved at least 50 m.
- **Haversine formula:** the distance between two lat/lng points on a sphere (used for the 50 m rule).
- **Batching:** collecting points and sending up to 100 in one request (saves battery and data; works with offline queues).
- **BackgroundService (.NET):** a long-running task inside the API process; `PeriodicTimer` runs our housekeeping every 5 minutes.
- **DI scopes:** a background service is a singleton, so it creates a scope per run to use scoped services (repositories).
- **Polling vs push:** the map asks every 15 s (polling); push (SignalR) would be instant but more complex.
- **Conditional aggregation:** `SUM(CASE WHEN condition THEN 1 ELSE 0 END)` counts several things in one pass over the rows.
- **`LEFT JOIN`:** keeps rows from the left table even with no match (staff with no jobs still appear).

## 3. Code walkthrough
**Tracking (M09)**
1. `Core/Dtos/TrackingDtos.cs` → `TrackingOptions`: work days (Mon–Sat), 07:00–20:00, `RetentionDays` 30, `StaleAfterMinutes` 10. Read from `appsettings.json` `Tracking`.
2. `Core/Services/TrackingService.cs`, read the class comment (6 rules) first:
   - `SetDutyAsync` → `CanGoOnDutyAsync`: work day and in hours, or a job today and in hours; otherwise 409 `outside_work_hours`. Starting or ending duty runs in a transaction (`duty_sessions` + `users.is_on_duty`).
   - `RecordPingsAsync`:
     1. no open session → **403** (the phone stops)
     2. drops impossible coordinates, points from more than 30 s before duty started, and points more than 2 minutes in the future
     3. rounds the values
     4. links each point to the Started job
     5. inserts and returns `{accepted, ignored}`
   - `GetCurrentPositionsAsync`: the stale flag (last seen more than 10 min ago)
   - `GetTodayTrailAsync`: today only
   - `AutoEndDutyIfAfterHoursAsync`, `PurgeOldPingsAsync`
3. `Infrastructure/Repositories/TrackingRepository.cs`:
   - `InsertPingsAsync` uses **`INSERT IGNORE`**: duplicates (same user + recorded_at) are skipped and counted as 0
   - `GetCurrentPositionsAsync`: one query for open sessions, the latest point (subquery `ORDER BY recorded_at DESC LIMIT 1`, using the unique index) and the Started job
   - `PurgePingsAsync` deletes in batches of 5000
4. `Api/BackgroundServices/TrackingHousekeepingService.cs`: a 20 s start delay; every 5 min end duty after hours; once a day purge; errors logged, never crashing the API.
5. `Api/Controllers/TrackingController.cs`: roles per action (field: duty, pings; office: current, trail).
6. Frontend `core/tracking/location-tracker.service.ts`:
   - `refresh()` resumes sharing on app start
   - `setOnDuty()`: when going off duty it flushes queued points **first**
   - `startWatching`/`stopWatching` (`clearWatch`)
   - `onPosition` applies the throttle with `distanceMetres` (haversine)
   - `flush()` sends batches; 403 → stop and set off duty; network error → move the points into the offline outbox (M11)
7. `layout/field-shell/field-shell.ts`: the duty switch (`role="switch"`) and the sharing banner, which also explains "location blocked".
8. `features/office/live-map/live-map.page.ts`:
   - polls every 15 s
   - `render()` updates markers in place: moves existing ones, adds new ones, removes people who went off duty
   - pin states: working (amber), available (blue), stale (grey)
   - `select()` loads today's trail as a dashed polyline
   - `escapeHtml` in popups

**Dashboard (M10)**
9. `Infrastructure/Repositories/DashboardRepository.cs`: three statements in one `QueryMultiple`:
   - the headline `SUM(CASE…)` counts
   - per-staff progress (`LEFT JOIN … GROUP BY`)
   - the overdue list (oldest first, `LIMIT 10`)

   The same `OverdueCondition` is used as in the job list.
10. `Core/Services/DashboardService.cs`: adds company today/now. `DashboardController`: office only.
11. `features/office/dashboard/dashboard.page.ts`: KPI cards that are **links** to filtered job lists (`?overdue=true`, `?unassigned=true`, `?status=Started`); the stacked per-staff bars; a 30 s refresh that keeps the last data if a refresh fails.

## 4. Why it is built this way
| Decision | Why / alternative |
|---|---|
| The server enforces duty | The phone could be modified or buggy; the promise must hold anyway |
| Duty sessions table | An audit of when anyone *could* have been tracked |
| Throttle: 1/min or 50 m | Enough for the map; saves battery and data; collects less personal data |
| `recordedAt` from the phone + `INSERT IGNORE` | Offline batches arrive late and possibly twice |
| Auto end at 20:00 | People forget to switch off |
| Current + today only for the office | Planners need "where now", not a history of private movements |
| 30-day retention | Keep personal data only as long as needed |
| Polling | Simple and robust; SignalR is in "next month" |
| Counting in SQL | Required by the brief; scales (the browser gets about 1 KB, not every job) |
| Cards link to filtered lists | From a number to the actual jobs in one click |

## 5. What breaks if…
1. **The open-session check in `RecordPingsAsync` is removed:** anyone logged in can send locations at any time; off duty means nothing.
2. **The housekeeping service is removed:** forgotten duty means tracking all evening.
3. **`clearWatch` is removed:** GPS keeps running (battery) after going off duty.
4. **`INSERT IGNORE` or the unique key is removed:** a resent batch doubles the points.
5. **The flush before going off duty is removed:** the last minutes of points are refused (403) and lost.
6. **The dashboard's overdue condition differs from the list's:** the card shows 3, but the linked list shows 2.
7. **`LEFT JOIN` becomes `JOIN` in per-staff:** people with no jobs disappear (hidden spare capacity).
8. **The dashboard uses server time instead of company time:** "today" is the wrong day around midnight.

## 6. Likely viva questions
1. **Answer the brief's privacy question.** Collected: position, accuracy, time, current job, only on duty. Who sees it: office staff, current positions and today only. Kept: 30 days. Weekend and night: duty refused outside work days and hours (unless there's a job that day), auto-end at 20:00, and the server refuses points from anyone off duty.
2. **What if the app is hacked to keep sending at night?** The server answers 403: no open duty session (ended at 20:00).
3. **Can a planner see where someone was last week?** No. The trail endpoint returns today only, and points are deleted after 30 days.
4. **How do you avoid draining the battery?** At most one point per minute (unless moving 50 m), batched sends, and GPS fully stopped when off duty.
5. **What's the haversine formula for?** The distance between two GPS points, to decide whether the worker moved 50 m.
6. **How does the live map know which job someone is on?** The query joins each person's job in status Started; the point also stores `job_id`.
7. **Why is a marker grey?** The last point is more than 10 minutes old (no signal, or the phone is asleep).
8. **Why poll every 15 s instead of WebSockets?** Simpler, works through any proxy, and good enough for an office screen. SignalR is the next step.
9. **How does the background service use repositories?** It creates a DI scope per run (`IServiceScopeFactory`), because repositories are scoped and the service is a singleton.
10. **Explain `SUM(CASE WHEN …)`.** For each row, every CASE gives 1 or 0, and SUM adds them, so one pass counts several categories.
11. **Why must the dashboard be computed on the server?** The brief says so, and downloading thousands of jobs to count them in the browser doesn't scale.
12. **What if a phone's clock is wrong?** Points more than 2 minutes in the future are dropped; points from before going on duty are dropped.
13. **How is an offline batch of points handled?** It's moved into the outbox and later sent with the original `recordedAt`; duplicates are ignored.

## 7. Hands-on exercises
1. Make Sunday a working day through config only (`Tracking:WorkDays`) and show it works.
2. Add "on duty since 08:12" to the live map list (the data is already in `onDutySince`).
3. Add a dashboard card "Failed today", linking to `?status=Failed`.
4. Write a unit test: a ping with negative accuracy is dropped.
5. Change the throttle to 30 s / 25 m and explain the trade-off (precision vs battery and privacy).

## 8. Demo script
1. Laptop: **Live map** → "Nobody is on duty right now…" (read out the privacy text).
2. Phone (HTTPS tunnel, work hours): **Off duty → On duty** → allow location → banner → the pin appears on the laptop. Start a job → the pin turns amber with the job name.
3. Click the person → today's route.
4. Off duty → the pin disappears. (In the evening, show the API refusing duty: a live privacy proof.)
5. **Dashboard:** read the 4 numbers → click **Overdue** → the filtered list. Complete a job on the phone → within 30 s "Completed today" goes up.
