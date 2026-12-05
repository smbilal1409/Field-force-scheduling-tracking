# FieldForce – Field Force Scheduling and Tracking

DI-322 Web Technologies semester project (Project 3).
Planners schedule jobs for field staff; field staff work from their phones (start, complete or fail jobs, record reports with photos and a customer signature); the office sees live positions and a dashboard.

**Stack:** Angular + Angular Material · ASP.NET Core (.NET 10) · Dapper · MySQL 8.4 · Docker Compose

> Status: under construction – see [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) for the module plan and progress.

## Run it (clean machine)

Prerequisites: **Docker Desktop** and **Git**. Nothing else is needed to run the system.

```powershell
git clone <repo-url> fieldforce
cd fieldforce
Copy-Item .env.example .env      # bash: cp .env.example .env  – then edit the passwords/JWT key
docker compose up --build
```

| What | URL |
|---|---|
| Web app | http://localhost:4200 |
| API docs (Swagger) | http://localhost:5080/swagger |
| Database admin (optional) | `docker compose --profile tools up` → http://localhost:8090 |

**The database is created automatically:** on start-up the API runs the SQL migration scripts in `backend/src/FieldForce.Infrastructure/Migrations/Scripts` (DbUp) – tables, the status-history trigger and demo data. To start again from an empty database: `docker compose down -v` then `docker compose up --build`.

### Demo logins (demo data only)

| Role | Email | Password |
|---|---|---|
| Administrator | admin@fieldforce.local | Demo@123 |
| Planner | planner@fieldforce.local | Demo@123 |
| Field staff | staff1@fieldforce.local | Demo@123 |

Also `planner2@`, `staff2@` … `staff5@fieldforce.local` (same password). Demo jobs are dated relative to the day the database is created – run `docker compose down -v` before a demo to get fresh "today" data. Job times use `APP_TIMEZONE` from `.env` (default `Asia/Karachi`).

## Local development without Docker for the app

Needs .NET 10 SDK (`winget install Microsoft.DotNet.SDK.10`) and Node.js 22 LTS.

```powershell
docker compose up -d db                                   # MySQL only
dotnet run --project backend/src/FieldForce.Api           # API on http://localhost:5080
cd frontend; npm install; npm start                       # Angular on http://localhost:4200 (proxies /api)
```

## Opening the field app on a phone

Phones only allow location (GPS) and the offline service worker on **HTTPS** pages. For the demo, expose the web container through an HTTPS tunnel, e.g. `cloudflared tunnel --url http://localhost:4200`, and open the printed `https://…` address on the phone.

## Documentation
- [Specification](docs/SPECIFICATION.md) · [Implementation plan](docs/IMPLEMENTATION_PLAN.md) · [Architecture diagram](docs/diagrams/) · [Module notes](docs/modules/) · [Contribution statement](CONTRIBUTIONS.md)
