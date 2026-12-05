# M02 – Authentication & role-based access

**Owner:** Member A · **Covers brief items:** "Login, with the correct landing page for the role"; "Authentication returning a token, with roles enforced on the server for every request".

## What it does
Users log in with email and password and get a signed **JWT** (JSON Web Token). The Angular app sends it on every API call. The API rejects requests without a valid token, and each endpoint can also require a role. After login, planners and admins land on the **office** area (sidebar layout), and field staff land on the **field** area (phone layout).

## Files
**Backend**
| File | Purpose |
|---|---|
| `Core/Enums/UserRole.cs`, `Core/Security/Roles.cs` | The three roles, plus constants for `[Authorize(Roles = Roles.Office)]` |
| `Core/Entities/User.cs`, `Core/Dtos/UserDto.cs`, `Core/Dtos/AuthDtos.cs` | User row; API shapes (never include the password hash) |
| `Core/Interfaces/IUserRepository, IPasswordHasher, ITokenService, ICurrentUser` | What Core needs, without knowing how it's done |
| `Core/Services/AuthService.cs` | Login rules: required fields, generic failure message, dummy-hash timing, deactivated accounts |
| `Core/Exceptions/DomainExceptions.cs` | New `AuthenticationFailedException` → 401 |
| `Infrastructure/Repositories/UserRepository.cs` | Dapper `SELECT ... WHERE email = @email` |
| `Infrastructure/Security/BCryptPasswordHasher.cs` | BCrypt hash/verify (work factor 11) |
| `Api/Security/JwtOptions.cs`, `JwtTokenService.cs` | Signs tokens with HMAC-SHA256: sub, email, name, role; 10-hour expiry |
| `Api/Security/HttpCurrentUser.cs` | Reads id and role from the validated token |
| `Api/Controllers/AuthController.cs` | `POST /api/auth/login` (anonymous, rate-limited), `GET /api/auth/me` |
| `Api/Program.cs` | JWT validation, **fallback policy = authenticated**, rate limiter, forwarded headers |
| `tests/.../AuthServiceTests.cs` | 9 tests for the login rules |

**Frontend**
| File | Purpose |
|---|---|
| `core/auth/auth.service.ts` | Session (token + user) in a signal and localStorage; login, logout, auto-logout at expiry, landing page per role |
| `core/auth/auth.interceptor.ts` | Adds `Authorization: Bearer …` to `/api` calls; on 401 logs out and remembers the page |
| `core/auth/auth.guards.ts` | `roleGuard([...])`, `guestGuard` (login page), `landingGuard` (`/`) |
| `core/app-title.strategy.ts` | "Dashboard · FieldForce" in the browser tab; the page title signal for the toolbar |
| `core/api/problem.ts` | `applyServerErrors()` puts server field errors under the right input |
| `features/auth/login/*` | Login screen: brand panel, validation, show/hide password, error banner, demo-account buttons |
| `layout/office-shell/*` | Responsive sidebar (overlay under 1024px), toolbar with page title and user menu |
| `layout/field-shell/field-shell.ts` | Phone top bar: date and user menu; content column with room for sticky action bars |
| `features/office/dashboard`, `features/field/today`, `shared/ui/coming-soon` | Landing pages and placeholders for later modules |

## Request flow: logging in and calling the API
1. The login form validates on the client: required fields and email format.
2. `AuthService.login()` → `POST /api/auth/login {email, password}`.
3. The rate limiter checks this IP has made fewer than 10 attempts in the last minute (otherwise 429).
4. `AuthController` → `AuthService.LoginAsync`, which loads the user by email (`UserRepository`) and runs `BCrypt.Verify`.
   - Unknown email or wrong password → `AuthenticationFailedException` → **401** "Email or password is incorrect."
   - Correct password but deactivated → **403**.
5. `JwtTokenService` signs a token with claims `sub`, `email`, `name` and `role`, valid for 10 hours.
6. Angular stores `{token, expiresAtUtc, user}`, then navigates to `returnUrl` or the role's landing page.
7. Every later request: the interceptor adds `Authorization: Bearer <token>`. The JWT middleware checks the signature, issuer, audience and expiry. `[Authorize(Roles=...)]` checks the `role` claim. With no valid token the API returns **401**, and the interceptor logs the user out.

## Design decisions
| Decision | Why | Rejected alternative |
|---|---|---|
| JWT bearer token | Stateless: the API needs no session table; the same token works from the phone and the office | Cookie sessions (server-side session store, CSRF handling) |
| **Fallback policy requires authentication** | Every endpoint is protected by default; forgetting `[Authorize]` fails safe | Adding `[Authorize]` to each controller (one missed attribute = data leak) |
| Same 401 message for unknown email and wrong password, plus a dummy BCrypt check | Attackers can't find out which emails exist, from the message or from the response time | "No account with that email" (user enumeration) |
| "Deactivated" revealed only after the correct password | Helpful to the real user, useless to an attacker | Always revealing it |
| BCrypt, work factor 11 | Salted and deliberately slow, so a leaked table resists cracking | SHA-256 (fast to brute force); plain text |
| Rate limit: 10 logins per minute per IP | Slows password guessing at almost no cost | No limit |
| `ForwardedHeaders` (trust X-Forwarded-For) | Behind nginx every request comes from nginx's IP; without this all users would share one rate-limit bucket | Ignoring it. Trade-off: trusting every proxy is fine for a local demo; production would list only nginx's address |
| `MapInboundClaims = false`, `RoleClaimType = "role"` | Short, readable claim names; `[Authorize(Roles)]` reads our claim | Default mapping to long XML URIs |
| Token in localStorage | Survives refresh and works offline (M11) | Memory only (logged out on every refresh). Risk: XSS could read it. Angular escapes all bindings by default, which mitigates this |
| Guards are UX only; `/api/auth/me` re-checked on shell load | Hiding pages is convenience; the server decides. Re-checking catches accounts deactivated after login | Trusting the stored user object |
| Separate office and field shells | Different users, devices and navigation patterns (sidebar vs one-handed phone) | One responsive layout trying to serve both |

## What breaks if…
- **The fallback policy is removed:** new endpoints without `[Authorize]` become public. `/api/auth/me` would throw (no user) instead of returning 401.
- **`app.UseAuthentication()` is moved after `UseAuthorization()`:** the user is never identified before authorization runs, so every protected request returns 401.
- **`RoleClaimType = "role"` is removed:** `[Authorize(Roles = "Planner")]` looks for a different claim type, so every role check returns 403.
- **The interceptor is removed:** no token is sent and every call returns 401. And an expired session would leave the app on a broken screen instead of going back to login.
- **`[AllowAnonymous]` is removed from `login`:** nobody can log in, because you'd need a token to get a token.
- **The `returnUrl` check (`startsWith('/')`) is removed:** a crafted link like `/login?returnUrl=https://evil.example` could redirect users off-site after login (an open redirect).

## Verified
- `dotnet test`: 15 tests pass.
- curl:
  - login works for every role
  - wrong password and unknown email → 401 with the same message
  - inactive account → 403; empty fields → 400 with an error per field
  - `/me` without a token → 401; a tampered token → 401
  - more than 10 login attempts in a minute → 429
- Browser:
  - opening `/office/staff` while logged out → login with `returnUrl` → after login, back on `/office/staff`
  - a field user opening `/office/dashboard` → redirected to `/field/today`
  - the 375px phone layout works
  - editing the stored role to "Admin" in DevTools → the API rejects the token and the app logs out

## How to demo
1. Open http://localhost:4200 → login. Click **Planner** under *Demo accounts*, then **Sign in** → office dashboard.
2. Open the user menu → **Sign out**. Log in as **Field staff** on a phone (or DevTools at 375px) → "Today's jobs" in the phone layout.
3. As field staff, type `/office/dashboard` in the address bar → you're sent back to `/field/today`.
4. Swagger: call `GET /api/auth/me` → 401. Log in with `POST /api/auth/login`, click **Authorize**, paste the token, call `/me` again → 200.
5. Try a wrong password 10+ times → "Too many attempts".
