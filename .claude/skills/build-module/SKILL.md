---
name: build-module
description: Implement one module (M00–M12) of the FieldForce plan end to end – backend, frontend, verification and module doc. Use when the user types /build-module Mxx.
argument-hint: "M00..M12"
disable-model-invocation: true
---

# Build module $ARGUMENTS

1. **Read first.** Open `docs/IMPLEMENTATION_PLAN.md`, find the section for **$ARGUMENTS**, and re-read §4 (data model), §5 (API), §6 (decisions) and §7 (UI) as they apply. Run `git log --oneline -15` and check that the modules this one depends on are committed (see "Module dependencies"). If a dependency is missing, stop and tell the user.
2. **Plan.** Put the module's concrete steps on the task list (backend steps, frontend steps, docs). Keep to the module's scope; note anything you deliberately leave out.
3. **Backend first** (skip if the module has none). Follow the `backend-feature` skill: migration script (new file only) → entity/DTOs → repository interface (Core) → Dapper repository (Infrastructure) → service with business rules (Core) → validator → controller with roles and `ProducesResponseType` → DI registration. Add xUnit tests for every business rule.
4. **Frontend next.** Follow the `frontend-feature` and `ui-design-system` skills: models → `*.api.ts` service → components with loading/empty/error, confirm dialogs, success snackbars, server-error mapping → routes with role guards. Field screens: check at 375px width.
5. **Verify.** Run the `/verify` steps (backend build + tests, `ng build`). If Docker is running, rebuild and smoke-test the new endpoints with curl through http://localhost:5080. Fix everything that fails; do not leave the build red.
6. **Document.** Write `docs/modules/$ARGUMENTS-<short-name>.md` with these sections:
   - What this module does (2–3 lines) and which brief requirements it covers
   - Files added/changed (grouped by layer) with one line each
   - Request flow walkthrough (e.g. "Angular button → api service → controller → service → state machine → repository → SQL → response → UI")
   - Design decisions and the reason for each, plus the alternative we rejected
   - What would break if X were removed (3–5 items)
   - How to demo it (exact clicks / logins)
7. **Tick** the module's box (☐ → ☑) in `docs/IMPLEMENTATION_PLAN.md`.
8. **Report** to the user: what works, how to try it, anything not done. Then suggest `/commit-module $ARGUMENTS`. Do not commit inside this command.
