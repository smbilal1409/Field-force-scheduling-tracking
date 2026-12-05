# M00 – Foundation & Docker

**Owner:** Member A · **Covers brief items:** source in Git, README/run on a clean machine, Swagger served by the app, errors handled instead of crashing, layered architecture.

## What it does
Sets up the empty-but-working system. It has three backend projects in layers plus a test project, and an Angular app with Material and our design tokens. Docker Compose runs MySQL, the API and the web app together. The start page calls `/api/health`, which proves every layer is connected: browser → nginx → API → MySQL.

## Files
**Backend (`backend/`)**
| File | Purpose |
|---|---|
| `FieldForce.slnx`, `Directory.Build.props` | Solution; shared settings (net10.0, nullable, implicit usings) for every project |
| `src/FieldForce.Core/Exceptions/DomainExceptions.cs` | `NotFound`, `Forbidden`, `DomainValidation`, `Conflict` – business errors with no HTTP knowledge |
| `src/FieldForce.Infrastructure/Data/DbConnectionFactory.cs` | Creates pooled MySQL connections from the `Default` connection string |
| `src/FieldForce.Infrastructure/Data/ConnectionStrings.cs` | Reads the connection string and fails fast with a clear message if it is empty |
| `../global.json` (repo root) | Pins .NET SDK 10 and turns on the new `dotnet test` runner (Microsoft.Testing.Platform) |
| `src/FieldForce.Infrastructure/Data/DapperConfig.cs` | snake_case → PascalCase mapping, `DateOnly`/`TimeOnly` type handlers |
| `src/FieldForce.Infrastructure/Migrations/DatabaseMigrator.cs` | Waits for MySQL, then runs embedded SQL scripts once each with DbUp |
| `src/FieldForce.Infrastructure/DependencyInjection.cs` | `AddInfrastructure()` – registers DB services (repositories later) |
| `src/FieldForce.Api/Program.cs` | Logging, JSON enums as strings, ProblemDetails, exception handler, Swagger with JWT button, CORS (dev), migration on startup |
| `src/FieldForce.Api/Middleware/ProblemMapper.cs` | Pure function: exception → ProblemDetails (400/403/404/409/500) |
| `src/FieldForce.Api/Middleware/GlobalExceptionHandler.cs` | `IExceptionHandler` that logs and writes the ProblemDetails response |
| `src/FieldForce.Api/Controllers/HealthController.cs` | `GET /api/health` – runs `SELECT 1` against MySQL; 200 or 503 |
| `tests/FieldForce.Tests/ProblemMapperTests.cs` | 6 xUnit tests for the error mapping |
| `Dockerfile` | Multi-stage: SDK image builds, small ASP.NET image runs as non-root user |

**Frontend (`frontend/`)**
| File | Purpose |
|---|---|
| `src/styles/_tokens.scss` | Design tokens: brand, status colours, spacing, radii (CSS variables) |
| `src/styles.scss` | Material 3 theme mapped to our brand colours; base typography |
| `src/app/app.config.ts` / `app.routes.ts` | HttpClient, router with lazy-loaded pages |
| `src/app/core/api/health.api.ts` | The only place that calls `/api/health` |
| `src/app/core/api/problem.ts` | Turns any HTTP error into a user-friendly sentence |
| `src/app/shared/ui/state-view/state-view.ts` | Reusable loading / empty / error wrapper (a brief requirement) |
| `src/app/features/home/home.page.ts` | System status page (replaced by login in M02) |
| `proxy.conf.json` | `ng serve` forwards `/api` to `localhost:5080` |
| `Dockerfile`, `nginx.conf` | Build with Node, serve with nginx; nginx proxies `/api` and `/swagger` to the API container |

**Root:** `docker-compose.yml`, `.env.example` (copy to `.env`).

## Request flow: the health check
1. `HomePage.ngOnInit()` → `HealthApi.get()` → `GET /api/health` (relative URL).
2. In Docker, **nginx** (`location ^~ /api/`) forwards it to `http://api:8080`. In local dev, the **Angular dev proxy** does the same to `localhost:5080`. The browser only ever talks to one origin, so no CORS is needed.
3. ASP.NET pipeline: exception handler → request logging → routing → `HealthController.Get()`.
4. The controller asks `IDbConnectionFactory` for a connection and runs `SELECT 1` with Dapper.
5. It returns 200 `{status:"Healthy", database:"Up", ...}`, or 503 with `database:"Down"`.
6. The page's `state` signal goes `loading → ready` (or `error`). `<app-state-view>` shows the matching UI.

## Design decisions
| Decision | Why | Rejected alternative |
|---|---|---|
| Three projects: Api / Core / Infrastructure | Separation of concerns: business rules don't depend on SQL or HTTP and can be unit-tested | One project with folders: nothing stops a controller from writing SQL |
| DbUp + plain `.sql` scripts | SQL we wrote ourselves and can explain; the DB is created automatically on any machine; each script runs once | EF migrations (we use Dapper, not EF); a manual "run this SQL file" step in the README |
| Exceptions → ProblemDetails in one handler | Every error has the same JSON shape, and Angular has one parser (`problemMessage`). The app never crashes on a bad request | try/catch in every controller (repetitive, inconsistent) |
| `ProblemMapper` as a pure function | Can be unit-tested without starting a web server | Logic inside the handler |
| nginx reverse proxy for `/api` | Same origin → no CORS, and the frontend uses relative URLs that work in dev and Docker | Hard-coding `http://localhost:5080` in Angular (breaks on phones and other machines) |
| Swagger on in all environments | The brief requires live API docs served by the application | Development-only Swagger |
| Angular 21 (not 22) | Runs on Node 22.12+, which group mates already have; Angular 22 needs Node ≥ 22.22 | Forcing everyone to upgrade Node |
| .NET 10 | Current LTS (supported to Nov 2028) | .NET 9 (support ended Nov 2026), .NET 11 (short-term support) |
| MySQL on host port 3310 | 3306/3307 are often taken by XAMPP or other projects | Default 3306 |
| API runs as non-root in Docker | Basic container security | Default root user |

## What breaks if…
- **`app.UseExceptionHandler()` is removed:** an unexpected error returns a raw 500 with no JSON. The UI can only show a generic message, and in development a stack trace page could leak internals.
- **`DefaultTypeMap.MatchNamesWithUnderscores` is removed:** columns like `scheduled_date` no longer fill `ScheduledDate`. Those properties silently stay empty.
- **The `^~` in nginx `location ^~ /api/` is removed:** an API URL ending in `.png` would be caught by the static-files rule and return 404 instead of reaching the API.
- **`<EmbeddedResource Include="Migrations\Scripts\*.sql" />` is removed:** DbUp finds no scripts and the database stays empty.
- **`WaitForDatabase` is removed:** on a cold start the API can crash because MySQL isn't accepting connections yet.
- **`JsonStringEnumConverter` is removed:** statuses go over the wire as numbers (`2`), and Angular's `'Assigned'` comparisons break.

## How to demo
1. `Copy-Item .env.example .env`, then `docker compose up --build`.
2. Open http://localhost:4200 → "System status" shows Web app / API / MySQL all green.
3. Stop the database (`docker compose stop db`), click **Check again** → MySQL turns red (API returns 503). Start it again → green.
4. Open http://localhost:5080/swagger → the "System" group with `/api/health`, documented from XML comments.
