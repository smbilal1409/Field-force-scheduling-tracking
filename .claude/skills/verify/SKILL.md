---
name: verify
description: Build and test the whole FieldForce stack (dotnet build/test, Angular build, Docker build, API smoke test). Use when the user types /verify, and at the end of every module.
---

# Verify the stack

Run each step, stop at the first failure, fix it, and run again. Report a short pass/fail table at the end.

1. **Backend build:** `dotnet build backend/FieldForce.slnx -warnaserror:false` – no errors.
2. **Backend tests:** `dotnet test backend/FieldForce.slnx --no-build` – all green.
3. **Frontend build:** `cd frontend && npx ng build --configuration development` – no errors. (Run `npm install` first if `node_modules` is missing.)
4. **Frontend tests** (only if spec files exist for changed code): `npx ng test --watch=false`. If no browser is available for Karma, say so instead of failing.
5. **Docker** (if Docker Desktop is running): `docker compose up --build -d`, wait for `docker compose ps` to show `api` running, then:
   - `curl -s http://localhost:5080/api/health` → healthy
   - log in: `curl -s -X POST http://localhost:5080/api/auth/login -H "Content-Type: application/json" -d '{"email":"planner@fieldforce.local","password":"Demo@123"}'` (after M02) and call one endpoint of the module just built with the token
   - `curl -s -o /dev/null -w "%{http_code}" http://localhost:4200/` → 200
   - on failure read `docker compose logs --tail 80 api`
6. **Behaviour checks for the module:** forbidden role → 403, invalid input → 400 with field errors, invalid status transition → 409 (from M05 on).

If Docker is not running, do steps 1–4 and say clearly that the Docker check was skipped.
