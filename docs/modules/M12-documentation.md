# M12 – Documentation, diagrams & submission pack

**Owner:** all members · **Covers brief items:** "What every group submits": specification, architecture diagram as a picture, README for a clean machine, live Swagger, contribution statement, demonstration preparation.

## Submission checklist
| Required by the brief | Where |
|---|---|
| Specification: what it does, users, scope, out of scope, assumptions | `docs/SPECIFICATION.md` §1–3 |
| Data model and job state diagram | `docs/SPECIFICATION.md` §5, `docs/diagrams/erd.png`, `docs/diagrams/job-state.png` |
| Screen list with a one-line purpose each, and wireframes | `docs/SPECIFICATION.md` §6, `docs/diagrams/wireframes.png` |
| Answer to the privacy question | `docs/SPECIFICATION.md` §7 (details: `docs/modules/M09-tracking-privacy.md`) |
| Offline behaviour | `docs/SPECIFICATION.md` §8 (details: `docs/modules/M11-offline.md`) |
| Two planners, one job | `docs/SPECIFICATION.md` §9 (details: `docs/modules/M05-jobs-core.md`) |
| What we would build next, with another month | `docs/SPECIFICATION.md` §11 |
| Architecture diagram **as a picture** (draw.io preferred) | `docs/diagrams/architecture.png` + editable `docs/diagrams/architecture.drawio` (open at app.diagrams.net) |
| Source in Git with history; no secrets | This repository. `.env` is git-ignored; only `.env.example` with placeholders; the dev JWT key is labelled dev-only |
| README that lets a stranger clone, run and create the database | `README.md` (Docker one-liner, automatic migrations, demo logins, phone tunnel, troubleshooting) |
| Live API documentation via Swagger | `http://localhost:5080/swagger`: grouped by area, XML comments, response codes, JWT "Authorize" button |
| One-page contribution statement | `CONTRIBUTIONS.md` (fill in names and roll numbers; keep it honest) |
| Demonstration + individual questions | Demo scripts in every `docs/modules/Mxx-*.md`; study guides in `docs/viva/` |

## Diagrams
- `generate_diagrams.py` (matplotlib) draws `architecture.png`, `erd.png`, `job-state.png` and `wireframes.png`. To change a diagram, edit the script and run `python docs/diagrams/generate_diagrams.py docs/diagrams`.
- `architecture.drawio` is the same architecture as an editable draw.io file. The brief prefers draw.io; open it at https://app.diagrams.net to adjust it and export a PNG.
- `erd.md` and `job-state.md` also hold Mermaid and table versions, which GitHub renders.

## Final verification (clean machine simulation)
`docker compose down -v` (deletes all data), then `docker compose up --build`, then tests through nginx on http://localhost:4200, exactly like a group mate's machine:

| Check | Result |
|---|---|
| Migrations on an empty database | 0001, 0002, 0003 applied → "Database is up to date (3 new script(s) applied)" |
| Web app, deep link `/field/today`, Swagger, manifest, `ngsw.json`, `ngsw-worker.js` | all 200, correct content types |
| `/api/health` | Healthy, database Up |
| Demo logins (admin, planner, staff1); deactivated account | tokens issued; deactivated → 403 |
| Dashboard; users / customers / sites / today's jobs lists | figures and totals returned (9 users, 6 customers, 12 sites, 11 jobs today) |
| Roles | field staff on an office endpoint → 403; no token → 401 |
| Field report (photo + signature, multipart through nginx) with complete | job Completed, photo served (200 image/png) to the planner |
| State machine | start on a completed job → 409 "This job is already completed, so it cannot be started." |
| Privacy | going on duty at 21:44 on a Sunday → 409 "You can go on duty between 07:00 and 20:00." |
| Append-only history | `DELETE FROM job_status_history` → MySQL error 1644 from the trigger |
| Backend unit tests | 111 / 111 pass |

### Bugs this final check found (and fixed)
1. **The first migration failed on a brand-new database.** DbUp records each applied script with a *local* time, but the app's connection string has `DateTimeKind=Utc` (added in M06), which makes MySqlConnector reject local times. MySQL can't roll back `CREATE TABLE`, so the half-created tables then made every restart fail with "Table 'users' already exists". It never showed up locally, because that database had been created before the setting existed. **Fix:** `DatabaseMigrator` uses its own copy of the connection string with the default `DateTimeKind`. *Lesson:* always test the "stranger with an empty machine" path, and repeat it after configuration changes.
2. **`npm ci` / NuGet restore failed on an unstable connection inside Docker.** Both Dockerfiles now retry downloads (npm `--fetch-retries`, NuGet enhanced retry), which helps anyone building on a weak network.
3. **nginx served `manifest.webmanifest` as `application/octet-stream`.** It now sends `application/manifest+json`.

## Before 22 December – group to-do
1. Fill in `CONTRIBUTIONS.md` (names, roll numbers, the honest "how the work was done" paragraph).
2. Each member: do the exercises in your viva guide and **commit from your own account**.
3. Rehearse the 5–10 minute demo (suggested order: login → dashboard → schedule drag & drop → two-planner conflict → phone: start, report, complete → offline in flight mode → live map → privacy rules).
4. On demo day: `docker compose down -v && docker compose up --build` in the morning (fresh "today" data), start the HTTPS tunnel, and test the phone once.
5. Tag the final version: `git tag v1.0` and push the tags.
