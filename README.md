# FieldForce – Field Force Scheduling and Tracking

DI-322 Web Technologies semester project (**Project 3**).
Planners schedule jobs for field staff. Field staff work from their phones: they see today's jobs, start them, record a report with photos and the customer's signature, and complete them, even without signal. The office sees a live map of who is on duty and a dashboard of how the day is going.

**Stack:** Angular 21 + Angular Material · ASP.NET Core (.NET 10) · Dapper · MySQL 8.4 · Leaflet/OpenStreetMap · Docker Compose

| | |
|---|---|
| Specification | [docs/SPECIFICATION.md](docs/SPECIFICATION.md) (scope, data model, state diagram, screens, privacy, offline, two planners, next steps) |
| Architecture diagram | [docs/diagrams/architecture.png](docs/diagrams/architecture.png) (editable: [architecture.drawio](docs/diagrams/architecture.drawio)) |
| Data model / job states / wireframes | [erd.png](docs/diagrams/erd.png) · [job-state.png](docs/diagrams/job-state.png) · [wireframes.png](docs/diagrams/wireframes.png) |
| Live API documentation | **http://localhost:5080/swagger** (served by the running API) |
| How each part works | [docs/modules/](docs/modules/) (one explanation per module, M00–M12) |
| Viva study guides | [docs/viva/](docs/viva/) |
| Contribution statement | [CONTRIBUTIONS.md](CONTRIBUTIONS.md) |

---

## 1. Run it on a clean machine (recommended: Docker)

**You need:** [Docker Desktop](https://www.docker.com/products/docker-desktop/) (running) and [Git](https://git-scm.com/). Nothing else: no .NET, Node or MySQL install.

```powershell
git clone <repository-url> fieldforce
cd fieldforce
Copy-Item .env.example .env          # macOS/Linux: cp .env.example .env
docker compose up --build
```

The first build downloads base images and packages and takes several minutes; later starts take seconds. When the log shows `Now listening on: http://[::]:8080`, open:

| What | URL |
|---|---|
| **Web app** | http://localhost:4200 |
| **API documentation (Swagger)** | http://localhost:5080/swagger |
| Database admin (optional) | `docker compose --profile tools up -d adminer` → http://localhost:8090 (server `db`, user/password from `.env`) |

Stop with `Ctrl+C` or `docker compose down`.

### How the database is created
You don't run any SQL by hand. When the API starts it:
1. waits until MySQL accepts connections;
2. runs the migration scripts in `backend/src/FieldForce.Infrastructure/Migrations/Scripts/` **in order, each exactly once** (DbUp records them in the `schemaversions` table):
   - `0001_initial_schema.sql`: 9 tables, foreign keys, CHECK constraints, indexes
   - `0002_status_history_append_only.sql`: triggers that make the job status history append-only
   - `0003_seed_demo_data.sql`: demo users, customers, sites around Lahore, and 25 jobs dated around **today**

**Fresh start with new demo data** (do this on demo day, so "today" has jobs):
```powershell
docker compose down -v
docker compose up --build
```
`-v` deletes the database and uploads volumes.

### Demo accounts (demo data only, all with password `Demo@123`)
| Role | Email |
|---|---|
| Administrator | `admin@fieldforce.local` |
| Planner | `planner@fieldforce.local`, `planner2@fieldforce.local` |
| Field staff | `staff1@fieldforce.local` … `staff5@fieldforce.local` |
| Deactivated (can't log in) | `former.staff@fieldforce.local` |

The login page also has one-click demo account buttons.

### Settings (`.env`)
| Variable | Meaning |
|---|---|
| `MYSQL_*` | Database name, user and passwords (change them; `.env` is never committed) |
| `JWT_KEY` | Secret that signs login tokens. At least 32 random characters |
| `APP_TIMEZONE` | Company time zone (IANA name, default `Asia/Karachi`). "Today", job windows and "overdue" use it |
| `TRACKING_RETENTION_DAYS` | Location points older than this are deleted (default 30) |
| `WEB_PORT`, `API_PORT`, `DB_PORT` | Host ports (4200, 5080, 3310). Change them if they're busy |

---

## 2. Open the field app on a phone
The field side is a responsive web app (installable via "Add to home screen"). Browsers allow **GPS and offline mode only on HTTPS pages**, so for a real phone expose the web container through an HTTPS tunnel, for example:

```powershell
cloudflared tunnel --url http://localhost:4200
```
([cloudflared download](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/), no account needed for quick tunnels.) Open the printed `https://….trycloudflare.com` address on the phone and log in as `staff1@fieldforce.local`. Without a tunnel, `http://<laptop-ip>:4200` on the same Wi-Fi works for everything except GPS and offline mode.

**Location sharing** is only possible on work days (Mon–Sat) between 07:00 and 20:00, or on a day the person has a job. This is a privacy rule (see the specification), so test during those hours.

---

## 3. Local development (without Docker for the app)
You need the **.NET 10 SDK** and **Node.js 22.12+**.
```powershell
winget install Microsoft.DotNet.SDK.10
```
```powershell
docker compose up -d db                                     # MySQL only, on localhost:3310
dotnet run --project backend/src/FieldForce.Api             # API on http://localhost:5080 (Swagger opens)
cd frontend; npm install; npm start                         # Angular on http://localhost:4200 (proxies /api to 5080)
```
Run the backend tests (111 xUnit tests):
```powershell
dotnet test --solution backend/FieldForce.slnx
```
Local runs use `appsettings.Development.json`: the connection to `localhost:3310`, a dev-only JWT key and the Asia/Karachi time zone. Uploaded files go to `backend/src/FieldForce.Api/uploads/` (git-ignored). The offline service worker runs only in production builds (`npx ng build`), which the Docker web container serves.

---

## 4. Project structure
```
backend/
  src/FieldForce.Api/              controllers, auth, error handling, Swagger, background service
  src/FieldForce.Core/             business rules: services, JobStateMachine, validators, DTOs, interfaces (no SQL, no HTTP)
  src/FieldForce.Infrastructure/   Dapper repositories, transactions, DbUp migrations (SQL), file storage
  tests/FieldForce.Tests/          xUnit tests
frontend/src/app/
  core/       auth, interceptor, guards, offline outbox, location tracker, models, utilities
  shared/     reusable UI: state view, status chip, dialogs, maps, signature pad
  layout/     office shell (sidebar) and field shell (phone top bar)
  features/   office/* (dashboard, schedule, jobs, live map, customers, sites, staff) and field/* (today, job, report)
docs/         specification, diagrams, module explanations, viva guides, implementation plan
docker-compose.yml · .env.example
```

## 5. Troubleshooting
| Problem | Fix |
|---|---|
| `port is already allocated` | Another program uses 4200/5080/3310. Change `WEB_PORT`/`API_PORT`/`DB_PORT` in `.env` |
| API keeps restarting, log says `Jwt:Key must be at least 32 characters` | Set a longer `JWT_KEY` in `.env` |
| Login works but "today" has no jobs | The demo data was created on an earlier day: `docker compose down -v`, then `docker compose up --build` |
| Build fails downloading packages | Slow or unstable connection. Run `docker compose build` again; downloaded layers are reused |
| Phone can't share location | Use the HTTPS tunnel (§2), allow location in the browser, and check it's a work day between 07:00 and 20:00 |
| Want to look at the data | `docker compose --profile tools up -d adminer` → http://localhost:8090 |
