# Viva guide – Member A: Foundation, Docker & Authentication (M00, M02)

## 1. The 60-second pitch
"I built the foundation and the security.
- **The foundation** is three backend layers, an Angular app, and Docker Compose, so anyone runs the whole system with one command.
- **The database** is created automatically by SQL migration scripts when the API starts.
- **Errors** from the API always come back as ProblemDetails JSON, so the app never crashes or shows a stack trace.
- **Security:** users log in with email and password and get a signed JWT. Every request must carry it.
- **Roles are checked on the server** for every endpoint, and the account is re-checked on every request, so a deactivated user is locked out immediately.
- **On the client,** Angular adds the token automatically, sends each role to its own start page, and logs out when the token expires."

## 2. Concepts to know first
- **Docker image vs container:** an image is a packaged app (like a class); a container is a running instance (like an object). `docker compose` starts several containers (db, api, web) on one private network, where they find each other by name (`db`, `api`).
- **Multi-stage Dockerfile:** stage 1 uses the big SDK image to build; stage 2 copies only the output into a small runtime image. The result is a smaller, safer image.
- **Volume:** storage that survives container restarts (`db_data`, `uploads`). `docker compose down -v` deletes it.
- **Reverse proxy (nginx):** receives every browser request and either serves Angular files or forwards `/api` to the API container. The browser sees one origin, so there are no CORS problems.
- **Middleware pipeline:** each request passes through components in order: forwarded headers → logging → exception handler → rate limiter → authentication → authorization → controller. **Order matters.**
- **JWT (JSON Web Token):** `header.payload.signature`, Base64 encoded. The payload (user id, role, expiry) is **readable by anyone but cannot be changed**: changing it breaks the HMAC-SHA256 signature, which only the server's key can produce.
- **BCrypt:** a slow, salted, one-way password hash. You can't reverse it; you can only check a guess, and each check is slow on purpose.
- **Interceptor (Angular):** code that runs for every HTTP request. Ours adds `Authorization: Bearer <token>` and reacts to 401.
- **Route guard:** a function that decides whether a page may open (UX only; the server decides access).

## 3. Code walkthrough (in request order)
1. `docker-compose.yml`: three services. `api` waits for `db` to be **healthy** (`healthcheck` with `mysqladmin ping`); secrets come from `.env`; ports 4200/5080/3310.
2. `frontend/nginx.conf`:
   - `location ^~ /api/ { proxy_pass http://api:8080; }`: the `^~` stops the static-file rule from catching API URLs ending in `.png`
   - `try_files … /index.html` sends Angular routes to the SPA
3. `backend/src/FieldForce.Api/Program.cs`, read top to bottom:
   - Serilog logging
   - `AddProblemDetails` + `GlobalExceptionHandler`
   - JWT settings: `ValidateIssuerSigningKey`, `ValidateLifetime`, `RoleClaimType = "role"`
   - the **fallback policy** `RequireAuthenticatedUser`
   - the rate limiter (10 logins/min per IP)
   - forwarded headers (real IP behind nginx)
   - `DatabaseMigrator.Migrate`
   - then the middleware order
4. `Middleware/ProblemMapper.cs`: a `switch` from exception type to status code. `GlobalExceptionHandler.cs` logs the error and writes the response.
5. `Infrastructure/Migrations/DatabaseMigrator.cs`: `WaitForDatabase` (retries), then DbUp `WithScriptsEmbeddedInAssembly`, `WithVariablesDisabled`, and `PerformUpgrade`.
6. `Core/Services/AuthService.cs` → `LoginAsync`:
   - validates the fields
   - unknown email → runs one BCrypt check against a **dummy hash** (equal timing), then the generic 401
   - wrong password → the same 401
   - deactivated account → 403, revealed only after the correct password
7. `Api/Security/JwtTokenService.cs`: builds the claims (`sub`, `email`, `name`, `role`), sets the expiry to 10 h, and signs with the key.
8. `Api/Security/TokenValidationEvents.cs`: after the signature is checked, loads the user from the database. Inactive, or a different role → `context.Fail` → 401.
9. Frontend `core/auth/auth.service.ts`:
   - the session (token, user) lives in a **signal** and in localStorage
   - `login()`, `logout()` (also clears cached data)
   - `landingPath()` (office vs field)
   - `scheduleExpiry()` logs out automatically when the token expires
10. `core/auth/auth.interceptor.ts`: adds the bearer token only to `/api/…`. On a 401 (except from the login call itself) it runs `logout(returnUrl)`.
11. `core/auth/auth.guards.ts`: `roleGuard`, `guestGuard`, `landingGuard`. `app.routes.ts` puts `/office` behind Admin/Planner and `/field` behind FieldStaff.
12. `features/auth/login/login.page.*`: reactive form, show/hide password, error banner per status (401/403/429/0), and only internal `returnUrl`s are followed.

## 4. Why it is built this way
| Decision | Alternative we didn't choose, and why |
|---|---|
| JWT bearer tokens | Server sessions: need a session store, and CSRF protection with cookies |
| Fallback policy = logged in | `[Authorize]` on each controller: one forgotten attribute leaks data |
| Re-check the account on each request | Short tokens + refresh tokens: more parts; without either, a fired employee keeps access for up to 10 h |
| Same message for wrong email and wrong password, plus dummy hash timing | Telling "no such user" lets attackers discover valid emails |
| BCrypt | SHA-256: fast, so leaked hashes are brute-forced quickly |
| ProblemDetails everywhere | Ad-hoc error formats: Angular would need a parser per endpoint |
| DbUp + SQL scripts | A "run this SQL" README step that strangers get wrong; EF migrations (we use Dapper) |
| nginx reverse proxy | Calling `http://localhost:5080` from Angular breaks on phones and needs CORS |

## 5. What breaks if…
1. **`UseAuthentication()` goes after `UseAuthorization()`:** the user is never identified, so every protected call returns 401.
2. **`RoleClaimType = "role"` is removed:** role checks can't find the role, so every office call returns 403.
3. **The fallback policy is removed:** any endpoint without `[Authorize]` becomes public.
4. **`[AllowAnonymous]` is removed from login:** nobody can log in (you'd need a token to get a token).
5. **The interceptor is removed:** no token is sent, so everything returns 401.
6. **The `depends_on: condition: service_healthy` is removed:** the API can start before MySQL is ready. That's partly covered by `WaitForDatabase`, but it's slower and noisier.
7. **The `^~` in nginx is removed:** `/api/files/...png` URLs could be served as static files, giving 404.
8. **The `returnUrl` check is removed:** an open redirect, where a crafted link sends users to another website after login.

## 6. Likely viva questions (with short answers)
1. **What's inside a JWT? Can the user change their role in it?** User id, email, name, role and expiry. They can *read* it but not change it: the signature would no longer match, and the API rejects it. (Show it: edit the role in localStorage and the app gets logged out.)
2. **Where is the token stored, and is that safe?** In localStorage. It survives refreshes and works offline. The risk is XSS reading it; Angular escapes all template bindings, and we never inject raw HTML.
3. **What happens when the token expires?** The API returns 401, the interceptor logs out and remembers the page, and the auth service also logs out on a timer at the exact expiry time.
4. **How do you stop password guessing?** BCrypt makes each guess slow; the rate limiter allows 10 attempts per minute per IP, then 429.
5. **Why does the API need forwarded headers?** Behind nginx, every request seems to come from nginx's IP, so all users would share one rate-limit bucket. X-Forwarded-For gives the real client IP.
6. **What is a fallback policy?** The authorization rule used when an endpoint declares none. Ours requires a logged-in user.
7. **Explain the middleware order.** Forwarded headers first (real IP), then logging outside the exception handler (so it logs the final status), the exception handler (catches everything below it), the rate limiter, authentication (who are you), authorization (may you), and the controllers.
8. **How is the database created on a new machine?** DbUp runs the embedded SQL scripts in name order, recording each in `schemaversions`, so each runs once.
9. **Why multi-stage Docker builds?** The SDK image is about 800 MB and only needed to compile; the runtime image is much smaller, with less attack surface.
10. **Why does the API container run as a non-root user?** If it were compromised, the attacker would get fewer rights.
11. **What does `GlobalExceptionHandler` do with an unexpected exception?** Logs it with the stack trace and returns 500 ProblemDetails with no details outside Development.
12. **How would you add a new role, e.g. "Supervisor"?** Add it to the MySQL ENUM (a new migration script), the C# `UserRole` enum, the `Roles` constants, `[Authorize]` attributes, the Angular `UserRole` type, `ROLE_LABELS` and `landingPath`.
13. **Why does the login form keep the password after a failed login?** Clearing it made Material show a second red "required" error next to the real message, which was confusing. We noticed this while testing.
14. **What is CORS, and why do we have almost none?** Browsers block calls to other origins unless the server allows them. nginx makes the API the same origin, so CORS only matters for `ng serve` in dev.
15. **How do you know the security works?** Unit tests for the login rules, plus curl tests: wrong password → 401, inactive → 403, no token → 401, tampered token → 401, too many tries → 429, and a field user calling office endpoints → 403.

## 7. Hands-on exercises (do them, commit from your account)
1. Change the token lifetime to 8 hours (`JwtOptions.ExpiryHours`) and explain where it's read.
2. Add a "Last login" timestamp: a migration script adds `users.last_login_at`, `AuthService` updates it on success, and `UserDto` shows it.
3. Make the rate limit configurable from `appsettings.json` (`RateLimit:LoginPerMinute`).
4. Add a unit test: login with an email that has spaces and upper case still works (look at `AuthServiceTests`).
5. Add a "Change password" endpoint for the logged-in user (it needs the old password; validate the new one like `UserRules.ValidPassword`).

## 8. Demo script (your 1–2 minutes)
1. `docker compose up --build`: show the three containers and the log line "Database is up to date".
2. Open Swagger: `GET /api/auth/me` → 401. `POST /api/auth/login` → copy the token → **Authorize** → `/me` → 200.
3. Show the login page; log in as a planner, then as field staff → different start pages.
4. As field staff, type `/office/dashboard` → you're sent back to `/field/today`.
5. DevTools → Application → localStorage → change the role to "Admin" → reload → logged out (the server rejected the token).
