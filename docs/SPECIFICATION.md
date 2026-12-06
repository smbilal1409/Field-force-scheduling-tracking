# FieldForce – System Specification

DI-322 Web Technologies · Project 3: Field Force Scheduling and Tracking
Stack: **Angular 21** (frontend) · **ASP.NET Core / .NET 10 + Dapper** (API) · **MySQL 8.4** · Docker Compose

---

## 1. What the system does and who uses it
A company sends field staff (engineers, technicians) to customer sites. FieldForce lets the office **plan** who goes where each day, lets staff **do the work from their phones**, and shows the office **where everyone is and whether the day is on plan**.

| User | Device | What they do |
|---|---|---|
| **Planner** | Office PC | Manages customers, sites and field staff; creates jobs; assigns them on a day/week schedule; watches the live map and dashboard |
| **Field staff** | Phone (responsive web app, installable) | Sees today's jobs in order; opens a job (site, contact, task); starts it, records a report (notes, photos, customer signature) and completes it, or marks it failed with a reason; shares location while on duty |
| **Administrator** | Office PC | Everything a planner does, plus managing planner and admin accounts |

## 2. Scope
**In scope (all implemented):**
- Login with a JWT token. Roles enforced on the server on every request; each role lands on its own start page.
- Staff/user management (create, edit, activate/deactivate, delete accounts that have no history yet); customers and sites with map coordinates.
- Jobs: one staff member, one date, a time window, a priority, a status, and an append-only status history.
- Status flow **Created → Assigned → Started → Completed / Failed (with reason)**, enforced by the API (§5).
- Planner day view (staff × hours, drag to assign) and week view (staff × days). Unassigned jobs always visible.
- Field app: today's ordered jobs; job details; start / complete / fail; report with notes, 1–5 photos and an on-screen signature.
- Location sharing while on duty; office live map with the job each person is on; today's route.
- Dashboard computed in SQL: completed today, in progress, overdue, unassigned, per-staff progress.
- Offline: actions and full reports are stored on the phone and sent when the signal returns (§8).
- Live API documentation (Swagger at `/swagger`); one-command setup with Docker Compose.

**Out of scope (deliberately):**
- skills matching, route optimisation, billing and invoicing (excluded by the brief)
- multi-day or multi-person jobs, recurring jobs
- push notifications, SMS/email to customers, password reset by email
- native iOS/Android apps (the field app is a responsive PWA)
- multiple companies (multi-tenancy); localisation into other languages

## 3. Assumptions
- One company, one time zone (`APP_TIMEZONE`, default Asia/Karachi). Job dates and time windows are local company time; audit timestamps are stored in UTC.
- Working days Monday–Saturday, 07:00–20:00 (configurable). Sunday is the weekly day off.
- Field staff have a smartphone with GPS, a modern browser and a mobile data connection that is sometimes missing.
- One job has at most one report. A completed or failed job is final; a new visit is a new job.
- A job may only be assigned to an **active field staff** member, and only created at an **active site** of an **active customer**.
- The demo runs on a laptop with Docker. Phones reach it through an HTTPS tunnel, because GPS and service workers require HTTPS.

## 4. Architecture
![Architecture](diagrams/architecture.png)
*(Editable source: `diagrams/architecture.drawio`.)*

- **Angular SPA**, served by nginx, which also reverse-proxies `/api` to the API. The browser talks to one origin, so no CORS is needed.
- **API in three layers:** `Api` (thin controllers, authentication, error mapping, background service) → `Core` (business rules, state machine, validators, interfaces; no SQL or HTTP) ← `Infrastructure` (Dapper SQL, transactions, migrations, file storage). Core defines interfaces and Infrastructure implements them (dependency inversion), so the rules can be unit-tested without a database (111 tests).
- **MySQL 8.4:** schema created and upgraded automatically on startup from plain SQL scripts (DbUp).
- **Uploads** (photos, signatures) live in a Docker volume and are served only through an authorised endpoint.

## 5. Data model and job state diagram
![ERD](diagrams/erd.png)

| Entity | Holds |
|---|---|
| User | name, email (login), BCrypt password hash, role (Admin/Planner/FieldStaff), phone, active flag, on-duty flag |
| Customer | name, contact name/phone/email, notes, active flag |
| Site | customer, name, address, city, **latitude/longitude**, access notes, active flag |
| Job | title, description, site, date, time window, priority, assigned staff (nullable), status, failure reason, started/completed times, **row_version** |
| JobStatusHistory | job, old status, new status, who, when, reason, client request id. **Append-only: MySQL triggers reject UPDATE and DELETE** |
| JobReport (+ photos) | job (one report per job), notes, photo files, signature image, signer name, who and when |
| LocationPing | staff member, coordinates, accuracy, time recorded (and job in progress). **Only accepted while on duty** |
| DutySession | when each person was on duty (audit for privacy) |

![Job states](diagrams/job-state.png)

The state machine (`JobStateMachine`) is the **only** way to change a status. Any request outside the diagram, e.g. "start" on a completed job, gets **409 invalid_transition** with a plain explanation. Completing also requires a submitted report. Each transition writes its history row **in the same transaction**.

## 6. Screens
![Wireframes](diagrams/wireframes.png)

| Screen | Purpose |
|---|---|
| Login | Sign in; land on the right page for your role (demo account buttons) |
| Office · Dashboard | Is the day going to plan? Four live figures (each a link), per-staff progress, overdue jobs |
| Office · Schedule (day) | Staff × hours timeline; unassigned tray; drag a job onto a person to assign it |
| Office · Schedule (week) | Staff × Monday–Sunday; the unassigned row is highlighted; spot gaps |
| Office · Jobs | Search and filter all jobs (date range, status, staff, overdue) |
| Office · Job detail panel | Details, actions allowed by the state machine, status history timeline, report with photos and signature |
| Office · Live map | Where on-duty staff are now and which job each is on; today's route |
| Office · Customers / customer detail | Customers, contacts and their sites on a map |
| Office · Sites | All sites; add or edit with a map picker (click, drag, or GPS) |
| Office · Staff | User accounts; activate/deactivate; delete an account with no history |
| Field · Today | Today's jobs in the order to do them; "Up next"; progress |
| Field · Job | Site, access notes, map, directions, call the contact, instructions; one thumb-reach action bar |
| Field · Report | Notes, photos (camera/gallery), customer signature; send and complete in one tap |
| Field · Sync sheet | What is saved on the phone and waiting; changes the server refused |

UX rules applied everywhere:
- every data screen has loading, empty and failed states
- destructive actions ask for confirmation, and every save shows a success message
- server validation errors appear under the matching field
- one colour per status, always with an icon and text
- field screens work one-handed at 375px, with tap targets of at least 48px

## 7. Privacy (tracking people is personal data)
| Question | Answer |
|---|---|
| What is collected? | Latitude, longitude, accuracy and time, plus the job in progress, **only while the person is on duty**. Nothing else. Report photos are re-encoded on the phone, which removes their GPS metadata. |
| What stops tracking off duty, at night or at the weekend? | (1) The phone watches GPS only while on duty. (2) **The server rejects location points from anyone off duty, and points recorded before their duty started.** (3) Going on duty is only allowed on work days within work hours, unless the person has a job that day. (4) **At 20:00 a background service takes everyone off duty automatically.** (5) Deactivating an account ends duty. |
| Who can see it? | Planners and admins only: the **current** position of people **on duty**, and one person's route **for today**. Older history is not exposed by any endpoint. Field staff can't see anyone's location. |
| How long is it kept? | Raw location points are **deleted after 30 days** (nightly job). Duty sessions are kept as an audit of when tracking was possible. |
| Is the person aware? | The duty switch is always visible, and a banner says "Sharing your location with the office while on duty". |

## 8. Offline behaviour
- **Actions without signal:** start, fail and complete are stored in the phone's **IndexedDB outbox** and shown immediately ("Saved on this phone"), with a counter badge.
- **Reports without signal:** the whole report, **photos and signature included**, is stored the same way.
- **Location points without signal:** queued and sent later with their original times.
- **Replay:** the outbox replays in the original order when the connection returns, every 30 s, and when the app starts. It survives closing the app.
- **No duplicates:** every request carries a client-generated id, and the server ignores duplicates. A retry after a lost reply is applied **exactly once**.
- **Refused items:** if the server refuses a stored change (e.g. the job was reassigned), it's shown to the worker with the server's reason instead of blocking the queue.
- **Opening the app offline:** a service worker caches the app shell and recent job data, so the app opens and shows today's jobs without signal (production build, HTTPS).
- **Known limitation:** status times are stamped when the request reaches the server, not when the button was pressed offline.

## 9. Two planners, one job
**Decision: optimistic concurrency, where the first save wins and the second planner is told.**
- Every job carries `row_version`. The planner's screen sends back the version it loaded with every change (edit, assign, unassign, delete).
- The API locks the job row (`SELECT … FOR UPDATE`) and compares versions. If someone else saved in between, it answers **409 concurrency_conflict**, with a message saying what changed ("…it is now assigned to Usman Tariq. Reload it and try again.") and the current job.
- The UI shows a "changed by someone else" dialog and reloads. Nobody's change is silently overwritten.
- Pessimistic locking (blocking a job while a planner has it open) was rejected: planners keep forms open for minutes, which would block colleagues and need lock timeouts.

## 10. API (live documentation at `/swagger`)
| Area | Endpoints |
|---|---|
| Auth | `POST /api/auth/login`, `GET /api/auth/me` |
| Users | `GET/POST /api/users`, `GET/PUT/DELETE /api/users/{id}`, `PATCH /api/users/{id}/active` (delete only while nothing refers to the user; otherwise 409 "deactivate instead") |
| Customers | `GET/POST /api/customers`, `GET/PUT/DELETE /api/customers/{id}`, `GET /api/customers/{id}/sites`, `PATCH …/active` |
| Sites | `GET/POST /api/sites`, `GET/PUT/DELETE /api/sites/{id}`, `PATCH …/active` |
| Jobs (planner) | `GET/POST /api/jobs` (filters: from, to, status, assignedUserId, unassigned, overdue, search), `PUT/DELETE /api/jobs/{id}`, `POST /api/jobs/{id}/assign`, `POST /api/jobs/{id}/unassign` |
| Jobs (field) | `GET /api/me/jobs?date=`, `GET /api/jobs/{id}`, `GET /api/jobs/{id}/history`, `POST /api/jobs/{id}/start / complete / fail` |
| Reports | `POST /api/jobs/{id}/report` (multipart), `GET /api/jobs/{id}/report`, `GET /api/files/photos/{id}`, `GET /api/files/signatures/{id}` |
| Tracking | `GET/POST /api/me/duty`, `POST /api/locations/pings`, `GET /api/locations/current`, `GET /api/locations/{userId}/trail` |
| Dashboard | `GET /api/dashboard/summary?date=` |

Errors use RFC 7807 ProblemDetails: 400 with field errors, 401, 403, 404, and 409 with a `code` (`invalid_transition`, `concurrency_conflict`, `report_required`, `report_exists`, `has_dependents`, `outside_work_hours`).

## 11. What we would build next, with another month
1. **Real-time updates with SignalR:** the live map, schedule and dashboard update the moment something changes, instead of polling every 15–30 s.
2. **Offline action times:** send `occurredAt` with each queued action, and let the server accept it within limits.
3. **Notifications:** push notification to the worker when a job is assigned or changed; SMS to the customer "your engineer is on the way" (with their consent).
4. **Better scheduling:** travel time between sites from a routing service, a suggested job order, recurring jobs (weekly inspections), and multi-day jobs.
5. **Reports as PDF** emailed to the customer after completion; searchable photo archive.
6. **Security hardening:** refresh tokens with short-lived access tokens, password reset by email, account lockout, audit log of admin actions, and HTTPS inside the stack.
7. **Operations:** cloud deployment (managed MySQL, blob storage via the existing `IFileStorage` interface), monitoring, automated backups, CI pipeline running the 111 tests on every push.
8. **More tests:** Angular unit tests for the outbox and guards; end-to-end tests (Playwright) for the full job flow.
