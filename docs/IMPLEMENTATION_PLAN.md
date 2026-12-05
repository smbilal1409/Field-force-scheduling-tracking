# FieldForce – Implementation Plan

DI-322 Web Technologies, **Project 3: Field Force Scheduling and Tracking**
Deadline: **Tuesday 22 December 2026, 11:59 pm.** The repository is frozen after that.

This is the plan we build from, module by module. Every module ends with:
working code, a passing `/verify`, a short explanation doc in `docs/modules/`, and its own commits.

---

## 1. What the professor marks, and how this plan answers it

| Area (marks) | What we do about it |
|---|---|
| Architecture & design (25) | Layered backend (Api → Core → Infrastructure), a state machine class for job status, optimistic concurrency, feature-based Angular structure. Every choice is written down in `docs/modules/*.md` with its reason. |
| Working implementation (25) | One `docker compose up --build` runs everything. Errors are returned as ProblemDetails and shown properly in the UI. No screen crashes or spins forever. |
| Documentation & diagrams (20) | `docs/SPECIFICATION.md`, a draw.io architecture diagram, a state diagram, Swagger at `/swagger`, a README a stranger can follow. |
| Thinking beyond the brief (15) | Privacy rules enforced on the server, offline outbox with idempotent retries, two-planner conflict handling (409 + reload dialog), append-only status history protected by a DB trigger, authorised photo serving, HTTPS tunnel for the phone demo. |
| Demo & viva (15, individual) | Every module has an owner and a viva guide (`docs/viva/`). Group mates learn their module from 9–21 December. |

---

## 2. Tech stack (mandatory parts in bold)

| Layer | Choice | Why |
|---|---|---|
| Frontend | **Angular 21** (standalone components, signals; 22 needs Node ≥ 22.22) + Angular Material | Mandatory. Material gives one consistent visual language and accessible components. |
| Map | Leaflet + OpenStreetMap tiles | Free, no API key, works the same on every machine. |
| Signature | `signature_pad` | Small, touch-friendly canvas signature. |
| Offline | `@angular/service-worker` + Dexie (IndexedDB) | Cache the app shell; queue writes while offline. |
| Backend | **.NET 10 (C#) ASP.NET Core Web API** | Mandatory (.NET Core). .NET 10 is the current LTS. |
| Data access | **Dapper** + MySqlConnector | Mandatory. Hand-written SQL we can explain line by line. |
| Database | **MySQL 8.4** (LTS) | Mandatory. |
| Migrations | DbUp (SQL scripts embedded in the Infrastructure project) | Database is created and upgraded automatically on API start; scripts are plain SQL. |
| Auth | JWT bearer tokens, BCrypt password hashing | Stateless, standard, roles enforced with `[Authorize(Roles=...)]`. |
| Validation | FluentValidation → ProblemDetails `errors{field:[...]}` | Angular maps each error to the right form field. |
| API docs | Swashbuckle (Swagger UI at `/swagger`) with JWT "Authorize" button | Required live API docs. |
| Logging | Serilog (console) | Readable logs in `docker compose logs api`. |
| Tests | xUnit (state machine, services), Angular unit tests for key services | Proves the business rules. |
| Runtime | Docker Compose: `db`, `api`, `web` (nginx), optional `adminer` | Group mates need only Docker Desktop to run it. |

---

## 3. Architecture

```
 Phone / Browser
   │  Angular SPA (served by nginx in the "web" container)
   │    ├─ office area  (/office/...)  Planner, Admin
   │    └─ field area   (/field/...)   FieldStaff  – mobile first, offline outbox
   │
   │  HTTPS/HTTP  /api/*  (nginx reverse-proxies to the api container → no CORS in Docker)
   ▼
 ASP.NET Core API  (FieldForce.Api)
   Controllers ── thin: auth attributes, model binding, HTTP status codes
   Middleware  ── exception → ProblemDetails, JWT auth, Serilog request log
   Background  ── duty auto-close, location-ping retention purge
        │
        ▼
 FieldForce.Core  (no database code here)
   Entities, DTOs, Enums, Services (business rules), JobStateMachine,
   Repository interfaces, Validators, domain exceptions
        │
        ▼
 FieldForce.Infrastructure
   Dapper repositories (SQL), DbConnectionFactory, DbUp migrations,
   Dapper type handlers (DateOnly/TimeOnly), file storage for photos
        │
        ▼
 MySQL 8.4  (volume: db_data)        Upload files (volume: uploads)
```

### Repository layout

```
/
├─ CLAUDE.md                     Claude Code project instructions
├─ .claude/skills/               Our Claude Code skills and /commands
├─ docker-compose.yml            db + api + web (+ adminer with --profile tools)
├─ .env.example                  copy to .env (never commit .env)
├─ README.md                     clone → run → log in
├─ CONTRIBUTIONS.md              one-page contribution statement
├─ backend/
│  ├─ Dockerfile
│  ├─ FieldForce.slnx
│  ├─ src/FieldForce.Api/              Program.cs, Controllers/, Middleware/, BackgroundServices/
│  ├─ src/FieldForce.Core/             Entities/, Dtos/, Enums/, Services/, Interfaces/, Validators/, StateMachine/
│  ├─ src/FieldForce.Infrastructure/   Data/ (connection, type handlers), Repositories/, Migrations/Scripts/*.sql, Storage/
│  └─ tests/FieldForce.Tests/
├─ frontend/
│  ├─ Dockerfile, nginx.conf, proxy.conf.json
│  └─ src/app/
│     ├─ core/        auth (service, guard, interceptor), api base, error handling, models
│     ├─ shared/      ui components (state-view, status-chip, confirm-dialog, page-header), pipes
│     ├─ layout/      office-shell (sidenav), field-shell (mobile top bar + bottom nav)
│     └─ features/
│        ├─ auth/ (login)
│        ├─ office/ dashboard, users, customers, sites, jobs, schedule (day/week), live-map
│        └─ field/  today, job-detail, report, duty, sync-status
└─ docs/
   ├─ IMPLEMENTATION_PLAN.md (this file)
   ├─ SPECIFICATION.md
   ├─ diagrams/  architecture.drawio + .png, job-state.png, erd.png, wireframes/
   ├─ modules/   M00..M12 explanation per module (written as each module is built)
   └─ viva/      study guide per member
```

---

## 4. Data model (MySQL)

All tables: `id INT AUTO_INCREMENT PRIMARY KEY`, `created_at`, `updated_at` (`DATETIME(3)`, UTC).

| Table | Columns (besides id/timestamps) | Notes |
|---|---|---|
| `users` | full_name, email (UNIQUE), password_hash, role ENUM('Admin','Planner','FieldStaff'), phone, is_active, is_on_duty, duty_changed_at | Deactivate, never hard-delete (history references users). |
| `customers` | name, contact_name, contact_phone, contact_email, notes, is_active | |
| `sites` | customer_id FK, name, address_line, city, latitude DECIMAL(9,6), longitude DECIMAL(9,6), access_notes, is_active | Coordinates picked on a map. |
| `jobs` | title, description, site_id FK, scheduled_date DATE, window_start TIME, window_end TIME, priority ENUM('Low','Normal','High','Urgent'), assigned_user_id FK NULL, status ENUM('Created','Assigned','Started','Completed','Failed'), failure_reason, started_at, completed_at, created_by FK, **row_version INT** | Indexes: (scheduled_date, status), (assigned_user_id, scheduled_date). `row_version` = optimistic concurrency. |
| `job_status_history` | job_id FK, old_status NULL, new_status, changed_by FK, changed_at, reason, client_request_id UNIQUE NULL | **Append-only.** A MySQL trigger rejects UPDATE/DELETE. |
| `job_reports` | job_id FK UNIQUE, notes, signature_path, signed_by_name, submitted_by FK, submitted_at, client_submission_id UNIQUE | One report per job. `client_submission_id` makes offline retries idempotent. |
| `job_report_photos` | report_id FK, file_path, content_type, size_bytes | One or more photos per report. |
| `duty_sessions` | user_id FK, started_at, ended_at NULL, ended_reason | Audit of on/off duty — backs up the privacy answer. |
| `location_pings` | user_id FK, latitude, longitude, accuracy_m NULL, recorded_at (device time), received_at, job_id NULL | UNIQUE(user_id, recorded_at) dedupes offline retries. Index (user_id, recorded_at). Purged after N days. |

### Job state machine (enforced in `JobStateMachine` in Core, tested in xUnit)

```
            assign                start (assigned staff only)        complete (report must exist)
 Created ───────────▶ Assigned ─────────────────────▶ Started ──────────────────────────▶ Completed
    ▲                  │  │ ▲ reassign (stays Assigned)  │
    └──── unassign ────┘  │ └──────────┘                  │ fail (reason required)
                          │ fail (reason required)        ▼
                          └───────────────────────────▶ Failed
 Completed and Failed are terminal. Any other request → 409 Conflict "invalid_transition".
```

Every transition writes one `job_status_history` row in the **same transaction** as the job update.

### Business definitions (server-side)

- **Today's jobs order (field):** `window_start ASC`, then priority (Urgent → Low).
- **Overdue:** status not Completed/Failed AND (`scheduled_date < today` OR (`scheduled_date = today` AND `window_end < now`)).
- **In progress:** status = Started. **Unassigned:** status = Created.

---

## 5. API surface (all under `/api`, all documented in Swagger)

| Area | Endpoints | Roles |
|---|---|---|
| Auth | `POST /auth/login` → `{token, user}`; `GET /auth/me` | anonymous / any |
| Users | `GET /users?role=&active=&search=`, `GET /users/{id}`, `POST /users`, `PUT /users/{id}`, `PATCH /users/{id}/active` | Admin (Planner: read FieldStaff, create/edit FieldStaff) |
| Customers | `GET/POST /customers`, `GET/PUT/DELETE /customers/{id}`, `GET /customers/{id}/sites` | Admin, Planner |
| Sites | `GET /sites?customerId=`, `POST /sites`, `GET/PUT/DELETE /sites/{id}` | Admin, Planner |
| Jobs | `GET /jobs?from=&to=&status=&assignedUserId=&unassigned=`, `GET /jobs/{id}`, `POST /jobs`, `PUT /jobs/{id}` (needs rowVersion), `DELETE /jobs/{id}` (only Created/Assigned) | Admin, Planner |
| Assignment | `POST /jobs/{id}/assign {userId,rowVersion}`, `POST /jobs/{id}/unassign {rowVersion}` | Admin, Planner |
| Status | `POST /jobs/{id}/start`, `POST /jobs/{id}/complete`, `POST /jobs/{id}/fail {reason}` – each takes `clientRequestId` | FieldStaff (own jobs only) |
| History | `GET /jobs/{id}/history` | office + owner |
| Field queries | `GET /me/jobs?date=` (ordered) | FieldStaff |
| Reports | `POST /jobs/{id}/report` (multipart: notes, photos[], signature, signedByName, clientSubmissionId), `GET /jobs/{id}/report`, `GET /files/{photoId}` (authorised, not public static) | FieldStaff writes; office reads |
| Duty & location | `GET/POST /me/duty {onDuty}`, `POST /locations/pings` (batch array), `GET /locations/current` | FieldStaff / office |
| Dashboard | `GET /dashboard/summary?date=` → completedToday, inProgress, overdue, unassigned, perStaff[] (SQL `COUNT ... GROUP BY`, not counted in Angular) | Admin, Planner |
| Health | `GET /health` | anonymous |

**Error contract:** RFC 7807 ProblemDetails. 400 → `errors: { "email": ["Email is already used"] }`; 401/403; 404; 409 → `code: "concurrency_conflict" | "invalid_transition"` plus the current job state.

---

## 6. The three "problems left for you" – our decisions

1. **Privacy (location).**
   - Collect only lat/lng/accuracy/time, **only while on duty**. The browser stops `watchPosition` when off duty, and the **server rejects pings** from users who are off duty (it does not trust the client).
   - Duty can only be switched on during configured working days/hours (`Tracking:WorkDays`, `Tracking:WorkStart/WorkEnd`), e.g. no weekend tracking unless that person has a job scheduled that day. A background service auto-ends duty at `WorkEnd`.
   - Who sees what: planners/admins see **current position of on-duty staff only** and today's trail; staff see their own data; nobody sees off-duty positions.
   - Retention: raw pings deleted after `Tracking:RetentionDays` (default 30) by a nightly background service. Duty sessions kept as an audit.
2. **Offline.** App shell cached by the service worker; today's jobs cached. Writes (start/complete/fail, reports with photos, pings) go into an IndexedDB **outbox** with a client-generated UUID and are sent FIFO when the connection returns. The server is idempotent on those UUIDs, so a retry never duplicates. The UI shows "3 changes waiting to sync" and lists items the server rejected (e.g. job was reassigned meanwhile).
3. **Two planners, one job.** Optimistic concurrency: every job carries `row_version`. `UPDATE jobs SET ..., row_version = row_version + 1 WHERE id=@Id AND row_version=@RowVersion`. 0 rows affected → **409 Conflict** with the current job. The UI shows "This job was just changed by another planner (assigned to X). Reload and try again?" — the first save wins, the second planner is told, nobody is silently overwritten. (Why not locks: planners leave forms open for minutes; locks would block others and need timeouts.)

---

## 7. UI / UX standards (applies to every module)

- **One visual language:** Angular Material theme (primary indigo, accent teal), Inter/Roboto, 16px base text, 8px spacing grid, one button style per intent (filled = primary action, outlined = secondary, warn = destructive).
- **Status colours everywhere via `<app-status-chip>`:** Created grey · Assigned blue · Started amber · Completed green · Failed red. Priority: Urgent red outline, High orange, Normal plain, Low muted.
- **Three data states on every data screen** via `<app-state-view>`: loading skeleton/spinner, friendly empty state with an action ("No jobs today – enjoy the quiet"), error state with message + Retry button.
- **Destructive actions** → `ConfirmDialog`. **Every save** → success snackbar. **Server validation errors** → shown under the matching field.
- **Office layout:** left sidenav (Dashboard, Schedule, Jobs, Live map, Customers, Sites, Staff), top toolbar with user menu, data tables with search/sort/paginate.
- **Field layout (phone, one-handed):** top bar with duty toggle + sync badge, job cards with big tap areas (≥48px), primary actions in a **sticky bottom bar** within thumb reach, large inputs, camera capture (`<input type="file" accept="image/*" capture="environment">`), full-width signature pad.
- Contrast ≥ 4.5:1, no text below 14px, visible focus states.

Details: `.claude/skills/ui-design-system/SKILL.md`.

---

## 8. Modules — build order

Each module = backend + frontend + docs for one slice, committed separately. Tick the box when committed.

### M00 — Foundation & Docker  ☑
- **Backend:** solution `FieldForce.slnx` with Api / Core / Infrastructure / Tests projects (net10.0). NuGet: Dapper, MySqlConnector, dbup-mysql, Swashbuckle.AspNetCore, Serilog.AspNetCore, FluentValidation.DependencyInjectionExtensions, Microsoft.AspNetCore.Authentication.JwtBearer, BCrypt.Net-Next, xunit. `Program.cs` with Swagger (+JWT button), Serilog, exception→ProblemDetails middleware, CORS for `http://localhost:4200` (dev only), `GET /api/health` that checks the DB. DbUp runs embedded scripts on startup (retry until MySQL is ready).
- **Frontend:** `ng new fieldforce-web` (standalone, routing, SCSS) in `frontend/`, `ng add @angular/material`, theme file, `proxy.conf.json` (/api → localhost:5080), app shell placeholder that calls `/api/health` and shows "API: OK".
- **Docker:** `backend/Dockerfile`, `frontend/Dockerfile`, `frontend/nginx.conf`, `docker-compose.yml`, `.env.example`, `.dockerignore`s.
- **Done when:** `docker compose up --build` → http://localhost:4200 shows "API: OK", http://localhost:5080/swagger opens.
- Commits: `chore(m00): scaffold backend solution`, `chore(m00): scaffold angular app`, `build(m00): docker compose setup`.

### M01 — Database schema, migrations & seed data  ☑
- `Migrations/Scripts/0001_initial_schema.sql` (all tables in §4, FKs, indexes), `0002_status_history_append_only_trigger.sql`, `0003_seed_demo_data.sql` (1 admin, 2 planners, 5 field staff, 6 customers, 12 sites with real coordinates in our city, ~25 jobs across this week in all statuses).
- Infrastructure: `IDbConnectionFactory`, Dapper `DefaultTypeMap.MatchNamesWithUnderscores = true`, type handlers for `DateOnly`/`TimeOnly`.
- Seed passwords are documented in README as demo-only (e.g. `Demo@123`), hashed with BCrypt in the seed script (pre-computed hash).
- **Done when:** fresh `docker compose down -v && docker compose up` creates all tables + seed rows; ERD in `docs/diagrams/erd.md` (PNG export in M12).

### M02 — Authentication & role-based access  ☑
- **Backend:** `AuthService` (BCrypt verify, inactive users refused), `JwtTokenService` (claims: sub, name, email, role; 8h expiry), `POST /api/auth/login`, `GET /api/auth/me`, global `[Authorize]` fallback policy so every endpoint is protected unless `[AllowAnonymous]`.
- **Frontend:** login page (branded, centered card, show/hide password, error states), `AuthService` with signals (token in localStorage, user, role), HTTP interceptor (adds bearer, on 401 → logout + redirect), `roleGuard`, role landing: Admin/Planner → `/office/dashboard`, FieldStaff → `/field/today`. Office shell (sidenav) and field shell (mobile bar) created here.
- **Done when:** each seed role logs in and lands on the right page; calling an office endpoint with a field token returns 403.

### M03 — Users / staff management  ☑
- **Backend:** `UserRepository`, `UserService` (unique email, password rules, planner may only manage FieldStaff), validators, `UsersController`.
- **Frontend:** Staff list (Material table: search, role filter, active filter, paginator), create/edit dialog with client validation + server error mapping, activate/deactivate with confirmation, success snackbars. Shared `<app-state-view>`, `<app-confirm-dialog>`, `<app-page-header>`, `NotificationService` are built here and reused everywhere.
- **Done when:** create a field staff member, log in as them, deactivate them, they can no longer log in.

### M04 — Customers & Sites  ☑
- **Backend:** CRUD repos/services/controllers; cannot delete a customer/site that has jobs (409 with a clear message) → soft-deactivate instead.
- **Frontend:** Customers list + form; Customer detail page listing its sites; Site form with a **Leaflet map picker** (click to drop a pin → fills lat/lng; address field).
- **Done when:** create customer → add site by clicking on the map → it appears in the job form site dropdown later.

### M05 — Jobs core: CRUD, state machine, assignment, concurrency  ☑
- **Core:** `JobStatus` enum, `JobStateMachine` (transition table + `EnsureCanTransition(from, action)`), `JobService` (create, update, assign, unassign, start, complete, fail – each inside a transaction with a history insert), `ConcurrencyException`, `InvalidTransitionException` → mapped to 409 by middleware.
- **Infrastructure:** `JobRepository` with filtered queries (date range, status, staff, unassigned), `row_version` checked updates, `JobStatusHistoryRepository` (insert + select only).
- **API:** all job endpoints from §5, `GET /me/jobs?date=` ordered, history endpoint. Field staff can only act on jobs assigned to them (403 otherwise).
- **Tests (xUnit):** every allowed and forbidden transition; completed job cannot be started; fail requires a reason; stale rowVersion → ConcurrencyException.
- **Done when:** tests pass and Swagger shows a completed job returning 409 on `/start`.

### M06 — Planner UI: jobs, day view, week view  ☑
- Job list (filters: date range, status, staff; status chips), job create/edit form (customer → site cascade, date picker, time window with end > start validation, priority, optional staff), job detail drawer with **status history timeline**.
- **Day view:** rows = field staff, columns = hours (07:00–20:00), job blocks positioned by time window and coloured by status; **"Unassigned" lane pinned at the top**; drag an unassigned job onto a staff row (CDK drag-drop) or use an Assign dialog.
- **Week view:** rows = staff, columns = Mon–Sun, compact job cards per cell with counts; unassigned count per day highlighted.
- **409 handling:** conflict dialog "changed by someone else – reload".
- **Done when:** create a job, assign it by drag in the day view, see it in the week view; two browser windows prove the conflict dialog.

### M07 — Field app: today's jobs and job actions  ☑
- `/field/today`: date header, progress ("2 of 5 done"), ordered job cards (time window, site name, address, priority, status chip), pull-to-refresh style Reload button.
- `/field/jobs/:id`: site & address with "Open in Maps" link (geo/Google Maps URL), contact with tap-to-call `tel:` link, description, small Leaflet map, sticky bottom bar: **Start** (Assigned) → **Complete / Mark failed** (Started). Fail opens a bottom-sheet asking for a reason (required). Confirmation on every status change.
- **Done when:** on a 375px-wide screen a field user can do the whole flow with one thumb.

### M08 — Job reports: notes, photos, signature  ☑
- **Backend:** multipart endpoint (max 5 photos, ≤ 8 MB each, image types only, validated), files saved under `/app/uploads/{jobId}/` with random names, rows in `job_reports` + `job_report_photos` in one transaction, idempotent on `clientSubmissionId`; `GET /files/{id}` streams the file after an authorisation check. `complete` requires a report to exist.
- **Frontend (field):** report page: notes textarea, camera/gallery photo picker with thumbnails + remove, client-side image downscale (canvas, ~1600px) to save mobile data, `signature_pad` full-width with Clear, signer name, Submit → then Complete.
- **Frontend (office):** report shown in the job detail drawer (notes, photo gallery, signature).
- **Done when:** a job is completed with 2 photos + signature from a phone and the planner sees them.

### M09 — Duty, location tracking, privacy & live map  ☑
- **Backend:** `DutyService` (work-hours/weekend rule, duty_sessions), `POST /locations/pings` (batch; rejected if off duty; dedupe), `GET /locations/current` (latest ping per on-duty staff + their Started job, via one SQL query), `DutyAutoCloseService` and `PingRetentionService` (BackgroundService).
- **Frontend (field):** duty toggle in the top bar ("On duty – sharing location" banner), `LocationService` using `navigator.geolocation.watchPosition`, throttled to one ping / 60 s or 50 m moved, stops immediately when off duty, explains permission denial.
- **Frontend (office):** live map page: staff markers (initials, colour by status, grey if last seen > 10 min), popup with name, current job, last seen; today's job sites as small pins; side list of staff; auto-refresh every 15 s with "updated 5 s ago".
- **Done when:** phone on duty moves a marker on the office map; going off duty removes it; a ping sent while off duty is rejected by the server.

### M10 — Dashboard  ☐
- **Backend:** `DashboardRepository` with aggregate SQL (`SUM(CASE WHEN ...)`) for completedToday, inProgress, overdue, unassigned + per-staff progress for today.
- **Frontend:** 4 KPI cards (clickable → filtered job list), per-staff progress list, "overdue jobs" table, auto-refresh every 30 s.
- **Done when:** numbers match the seed data and change when a job is completed on the phone.

### M11 — Offline support (PWA + outbox)  ☐
- `ng add @angular/pwa`; `ngsw-config.json` caches app shell + `GET /api/me/jobs` (freshness strategy).
- `OutboxService` (Dexie): queue items `{id(uuid), type, url, payload (incl. photo Blobs), createdAt, attempts, lastError}`; all field writes go through it; flush on `online` event + every 30 s; FIFO; stop on 4xx and mark the item as rejected; retry 5xx/network with backoff.
- Sync badge in field top bar ("Offline · 3 waiting" / "All synced"), list of pending/rejected items.
- **Done when:** with DevTools "Offline", start + report + complete a job, go online, everything arrives exactly once.

### M12 — Polish, tests, documentation & submission pack  ☐
- UX pass over every screen (3 states, confirmations, snackbars, mobile check at 375px).
- `docs/SPECIFICATION.md` final, `docs/diagrams/architecture.drawio` + PNG, job-state diagram PNG, ERD, wireframes of main screens.
- README final (prerequisites, `.env`, `docker compose up --build`, demo logins, local dev without Docker, how the DB is created, phone demo via HTTPS tunnel, troubleshooting).
- `CONTRIBUTIONS.md` filled in honestly. `docs/viva/` guide per member (`/viva-guide`).
- Swagger: XML comments, examples, grouped by tag.

### Module dependencies

```
M00 → M01 → M02 → M03 → M04 → M05 → M06
                                   ├→ M07 → M08 → M11
                                   ├→ M09
                                   └→ M10
M12 last.
```

---

## 9. Schedule (Claude Code available until 8 December)

| When | Modules | Goal by end of block |
|---|---|---|
| Sat 5 Dec (today) | M00, M01, M02 | Running stack in Docker, login works per role |
| Sun 6 Dec | M03, M04, M05, M06 | Office side complete: staff, customers, sites, jobs, day/week view |
| Mon 7 Dec | M07, M08, M09, M10 | Field side complete, live map, dashboard |
| Tue 8 Dec (buffer – may be lost) | M11, M12 | Offline, docs, viva guides. Treat Mon night as the hard stop for features. |
| 9 – 21 Dec | Learning, own commits | Each member studies their module, makes real improvements/tests/docs from their own account, practises the demo |
| 22 Dec 23:59 | Freeze | Final push, tag `v1.0` |

If time runs short, drop in this order (the brief still passes): drag-and-drop (keep the Assign dialog) → image downscaling → offline outbox (write the design in the spec instead – the brief explicitly gives credit for that).

---

## 10. Team ownership (viva)

Five members — adjust names in `CONTRIBUTIONS.md`. With four, merge D and E's extras (M10 goes to A).

| Member | Owns (must explain in viva) |
|---|---|
| A (lead) | M00 Foundation & Docker, M02 Auth & security, overall architecture |
| B | M01 Database & migrations, M03 Users, M04 Customers & Sites |
| C | M05 Jobs core, state machine, concurrency; M06 Planner UI |
| D | M07 Field app, M08 Reports, M11 Offline |
| E | M09 Tracking, privacy & live map; M10 Dashboard |

### Important: commit history and the viva rule

The brief says *"Commit often and commit individually"* and that the professor reads the commit history first. If every commit comes from one account over three days, that is visible, and it hurts the other members. **Do not fake authorship** (e.g. committing as a group mate) — that would be dishonest and is easy to spot. Instead:

1. Be open about it: the contribution statement says the lead scaffolded the system with AI assistance, and who owns, studies, tests and improves each module.
2. From 9–21 December each member commits **real work from their own account** in their own module: unit tests, bug fixes, UI improvements, their `docs/viva` notes, the spec section for their area. That is genuine contribution and the best viva preparation.
3. Each member must be able to answer: how does my module work, why is it built this way, what breaks if piece X is removed.

---

## 11. How to build each module with Claude Code

Skills/commands live in `.claude/skills/`. In a Claude Code session in this folder:

| Command | What it does |
|---|---|
| `/build-module M05` | Reads this plan's section for the module, implements backend → frontend, runs verification, writes `docs/modules/M05-*.md`, ticks the box here. |
| `/verify` | Builds backend + tests, builds Angular, builds Docker images, smoke-tests the API. |
| `/commit-module M05` | Splits the work into small conventional commits (backend / frontend / docs), checks no secrets are staged. |
| `/viva-guide M05` | Writes a study guide for the module: walkthrough, design reasons, "what breaks if…", likely viva questions with answers, exercises. |

Knowledge skills Claude loads automatically: `backend-feature` (layering + Dapper patterns), `frontend-feature` (Angular patterns + 3 data states + server error mapping), `ui-design-system` (colours, layout, mobile rules).

Typical loop per module: `/build-module Mxx` → check the app in the browser → `/commit-module Mxx` → next module. Start a fresh session (or `/clear`) between modules to keep context small.
