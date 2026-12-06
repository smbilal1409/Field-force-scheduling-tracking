# FieldForce – Claude Code project instructions

University project (DI-322 Web Technologies, Project 3). Field force scheduling and tracking.
**The full plan is `docs/IMPLEMENTATION_PLAN.md`. Read the relevant module section before building anything.**

## Stack (mandatory parts must not change)
- Frontend: **Angular** (standalone components, signals, SCSS) + Angular Material, Leaflet, @angular/service-worker; own canvas signature pad and IndexedDB outbox (no extra libraries). Lives in `frontend/`.
- Backend: **.NET 10 ASP.NET Core Web API + Dapper + MySQL 8.4** (MySqlConnector). No Entity Framework. Lives in `backend/`.
- Migrations: DbUp, plain SQL in `backend/src/FieldForce.Infrastructure/Migrations/Scripts/NNNN_name.sql` (embedded resources). Never edit a script that is already committed; add a new one.
- Runtime: `docker compose up --build` (db, api, web). Ports: web 4200, api 5080, MySQL 3310 (host), adminer 8090 (`--profile tools`).

## Layering rules (marked under "architecture" – keep them strict)
- `FieldForce.Api`: controllers (thin), middleware, background services, DI wiring. No SQL.
- `FieldForce.Core`: entities, DTOs, enums, services (business rules), `JobStateMachine`, repository interfaces, validators, exceptions. No database or HTTP code.
- `FieldForce.Infrastructure`: Dapper repositories, connection factory, migrations, type handlers, file storage.
- Angular: `core/` (auth, interceptors, api, models), `shared/` (reusable UI), `layout/`, `features/office/*`, `features/field/*`. Components never call `HttpClient` directly – go through a feature `*.api.ts` service.

## Non-negotiable behaviour (from the brief)
- Roles enforced on the server on every endpoint (fallback policy = authenticated; `[Authorize(Roles=...)]`).
- Job status changes only through `JobStateMachine`; each change writes `job_status_history` in the same transaction.
- Every data screen handles loading / empty / error (`<app-state-view>`). Destructive actions confirm. Saves show a success snackbar. Server validation errors appear under the matching form field.
- Field screens must work one-handed at 375px width.
- Dashboard numbers are computed in SQL, not in Angular.
- Errors return RFC 7807 ProblemDetails; 409 for `concurrency_conflict` and `invalid_transition`.

## Conventions
- C#: file-scoped namespaces, async all the way, `record` DTOs, nullable enabled. SQL: snake_case columns, parameterised only (never string-concatenate input).
- TypeScript: strict mode, `inject()`, signals for component state, typed models in `core/models`.
- Commits: Conventional Commits with module scope, e.g. `feat(m05): enforce job state machine`. Small commits per layer.
- Never commit `.env`, real passwords, or keys. Config secrets come from environment variables.

## After finishing each module
1. `/verify` must pass.
2. Write `docs/modules/Mxx-<name>.md`: what was built, files, how a request flows through it, design decisions and why, what breaks if parts are removed.
3. Tick the module's box in `docs/IMPLEMENTATION_PLAN.md`.
4. Commit with `/commit-module Mxx`.

## Useful commands
- Backend: `dotnet build backend/FieldForce.slnx`, `dotnet test --solution backend/FieldForce.slnx`, `dotnet run --project backend/src/FieldForce.Api` (needs MySQL: `docker compose up -d db`).
- Frontend: `cd frontend && npm install && npm start` (proxy to api at localhost:5080), `npx ng build`.
- Docker: `docker compose up --build -d`, `docker compose logs -f api`, reset DB: `docker compose down -v`.
