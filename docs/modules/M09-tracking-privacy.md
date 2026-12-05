# M09 – Duty, location tracking, privacy & live map

**Owner:** Member E · **Covers brief items:**
- LocationPing entity ("recorded only while on duty")
- "Send location updates while on duty, and stop sending when off duty"
- "A live map showing where field staff currently are and which job each is on"
- "Location updates in, and a current-positions endpoint out"
- **the privacy problem** from the brief

## Our answer to the privacy question
| Question in the brief | Our answer, and where it's enforced |
|---|---|
| **What do we collect?** | Latitude, longitude, accuracy and the time the phone took the reading, plus the job in progress at that moment. Nothing else: no speed, no contacts, no device data. Report photos are re-encoded on the phone, which removes their GPS metadata (M08). |
| **When?** | **Only while the worker is on duty.** The phone watches GPS only while on duty (`LocationTracker`). The **server refuses points from anyone off duty (403)** and points recorded before the duty session started, so it never relies on the phone being honest. |
| **What stops tracking at the weekend / at night?** | Going on duty is only allowed on **work days (Mon–Sat) between 07:00 and 20:00**, unless the person actually has a job that day (a Sunday call-out), and even then only within the hours. Outside that the server answers 409. At **20:00 a background service takes everyone off duty automatically** (`TrackingHousekeepingService`). Deactivating an account also ends duty (M03). |
| **Who can see it?** | **Office users only** (planners/admins): the **current** position of people **on duty**, and one person's route **for today only**. Older history is never exposed by the API. Field staff can't read anyone's location. Off-duty staff simply don't appear. |
| **How long do we keep it?** | Raw points are **deleted after 30 days** (`Tracking:RetentionDays`) by the nightly purge. Duty sessions (start, end, reason) are kept as an audit of *when* tracking was possible. |
| **Transparency** | While on duty, the phone shows a green banner, "Sharing your location with the office while on duty", and the duty switch is always visible in the top bar. |

All of these rules live in **one class**, `Core/Services/TrackingService.cs`, and each has a unit test in `TrackingServiceTests.cs`.

## Files
**Backend**
| File | Purpose |
|---|---|
| `Core/Dtos/TrackingDtos.cs` | `TrackingOptions` (work days and hours, retention, staleness), duty / ping / position DTOs |
| `Core/Interfaces/ITrackingRepository.cs` | Duty sessions, pings, positions, trail, purge |
| `Core/Services/TrackingService.cs` | **The privacy rules**, duty on/off, ping validation, office views, housekeeping |
| `Infrastructure/Repositories/TrackingRepository.cs` | SQL: duty transactions, `INSERT IGNORE` dedupe, "latest point per person" query, batched purge |
| `Infrastructure/Time/CompanyClock.cs` | `TodayStartUtc` for "today only" queries |
| `Api/Controllers/TrackingController.cs` | `GET/POST /api/me/duty`, `POST /api/locations/pings`, `GET /api/locations/current`, `GET /api/locations/{id}/trail` |
| `Api/BackgroundServices/TrackingHousekeepingService.cs` | Every 5 min: end duty after hours. Daily: purge old points |
| `appsettings.json` | The `Tracking` section |
| `tests/.../TrackingServiceTests.cs` | 14 privacy tests |

**Frontend**
| File | Purpose |
|---|---|
| `core/tracking/location-tracker.service.ts` | Duty state; `watchPosition` only while on duty; throttle (1/min or 50 m, haversine); queue and batches; stops on 403 |
| `layout/field-shell/field-shell.ts` | Duty switch in the top bar; sharing banner (also explains "location blocked") |
| `features/office/live-map/live-map.page.ts` | Staff markers (amber = on a job, blue = available, grey = not seen for over 10 min), list, today's route of the selected person, 15 s refresh |
| `styles.scss` | `.ff-staff-pin` markers |

## Request flow: a worker on duty, seen by the office
1. The worker taps **Off duty → On duty**. `POST /api/me/duty {onDuty:true}` → `TrackingService.SetDutyAsync` checks the work day and hours (or a job today). In one transaction it inserts a `duty_sessions` row and sets `users.is_on_duty = 1`.
2. The phone starts `navigator.geolocation.watchPosition`. The first fix is sent immediately; after that, only if 60 s have passed **or** the worker moved 50 m or more. Points queue up and are posted in batches every 30 s.
3. `POST /api/locations/pings`: the server requires an open duty session (403 otherwise), then drops points that are impossible, from the future, or from before duty. It links each point to the job the worker has in progress and stores it with `INSERT IGNORE`, so a re-sent point is skipped. It answers `{accepted, ignored}`.
4. The office page polls `GET /api/locations/current` every 15 s. One SQL query returns each on-duty worker, their latest point since going on duty, and their Started job. Markers are moved in place, without flicker.
5. Off duty: the phone sends any queued points first, then `POST /me/duty {onDuty:false}` → the session ends (`Manual`), the GPS watch is cleared, and the person disappears from the map on the next refresh.
6. At 20:00 the housekeeping service ends every open session (`AutoEndOfDay`). The next batch from a phone gets 403, and the phone stops and tells the user.

## Design decisions
| Decision | Why | Rejected alternative |
|---|---|---|
| **Server-enforced** duty check on every batch | A modified or buggy app can't track someone off duty | Trusting the phone to stop |
| Duty sessions table | An audit trail: exactly when anyone *could* have been tracked | Only an on/off flag |
| Throttle: 1/min or 50 m | Enough for a "where is everyone" map; saves battery, data and storage, and collects less personal data | Every GPS fix (several per second) |
| Batches + `RecordedAt` from the phone + `INSERT IGNORE` on (user, recorded_at) | Works with patchy signal and offline queues (M11); retries never duplicate | One request per point, with server time |
| Polling every 15 s | Simple, works through any proxy, easy to explain; good enough for an office map | SignalR/WebSockets (better, more moving parts → "next month") |
| Current positions + today's trail only | Planners need "where now" and "what route today", not a history of private movements | Full history browsing |
| Retention purge in batches of 5000 | Bounded storage; never locks the table for long | Keeping everything |
| `BackgroundService` inside the API | No extra infrastructure; scopes per run for scoped services | An external cron job / Hangfire |
| Configurable work days and hours (`Tracking:*`) | Different companies and countries (Pakistan's weekend is Sunday) | Hard-coded rules |

## Bugs found while building (and fixed)
1. **Duplicate points counted as accepted.** MySqlConnector reports rows *found* by default, so `ON DUPLICATE KEY UPDATE id=id` returned 1 for a duplicate. `INSERT IGNORE` returns 0 for a skipped duplicate.
2. **The office map showed no position** for points taken in the 30 s grace period just before duty started: the insert allowed them, the query didn't. Both now use the same grace period.
3. **Times without a time zone were converted as server local time.** They're now treated as UTC (the phone sends UTC with a `Z`).

## What breaks if…
- **The `GetOpenSessionAsync` check in `RecordPingsAsync` is removed:** anyone logged in can send locations at any time; "off duty" becomes a promise the server doesn't keep.
- **`TrackingHousekeepingService` is removed:** someone who forgets to go off duty is tracked all evening.
- **`clearWatch` in `stopWatching` is removed:** the phone keeps using GPS (battery) after going off duty, even though the server refuses the points.
- **The `INSERT IGNORE` unique key is removed:** an offline batch sent twice doubles the points, and the route draws twice.
- **`escapeHtml` in the marker popup is removed:** a staff name containing HTML would run script in planners' browsers.

## Verified
- **Unit tests:** 111 pass (14 new). They cover off-duty refused; on-duty stored; pre-duty, future and impossible points dropped; duplicates stored once; more than 100 per batch refused; Sunday without a job refused; Sunday with a job allowed; 21:30 refused; manual off; auto-end after hours and not during them; purge after 30 days.
- **API at 03:06 (night):** `canGoOnDuty:false` "You can go on duty between 07:00 and 20:00"; on duty → **409**; ping → **403**.
- **API with test hours:**
  - 3 workers on duty; a batch of 5 → `accepted:2, ignored:3`; the same point again → `accepted:0, ignored:1`
  - `/current` lists positions and the job in progress; a worker going off duty disappears, and their next ping → 403
  - the trail returns today's points; field staff reading `/current` → 403
- **Browser:**
  - office live map: the list of 2 on duty, pins, "Updated just now"
  - phone: duty switch → "On duty", banner and snackbar → the office API shows Usman at 31.503, 74.3225 on "Demo race check"
  - off duty → banner gone, **GPS watch cleared**, snackbar
- **Background service:** restarted the API at 03:11 → "End of working day: 2 duty session(s) closed" (`AutoEndOfDay`), `on_duty = 0`.

## How to demo
1. Office laptop: **Live map** (empty: "Nobody is on duty right now…", which explains the privacy rule on screen).
2. Phone (HTTPS tunnel): field login → tap **Off duty** → **On duty** → allow location → the green banner. Within seconds the worker's pin appears on the laptop. Start a job and the pin turns amber with the job name.
3. Click the person in the list → today's route appears as a dashed line.
4. Tap **On duty** → **Off duty** → the pin disappears on the next refresh.
5. Explain the rules: weekend, night, auto-end at 20:00, 30-day deletion, office sees today only, and the server enforces all of it. (At night the API refuses duty, a nice live proof.)
