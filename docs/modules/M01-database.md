# M01 – Database schema, migrations & seed data

**Owner:** Member B · **Covers brief items:** the required data model (User, Customer, Site, Job, JobStatusHistory, JobReport, LocationPing), "the status trail is never overwritten", README "how to create the database".

## What it does
Creates the whole MySQL schema the rest of the system builds on. Makes the status history append-only **inside MySQL**. Loads realistic demo data whose dates are always relative to "today". All of this runs automatically when the API starts: there's no manual SQL step.

## Files
| File | Purpose |
|---|---|
| `backend/src/FieldForce.Infrastructure/Migrations/Scripts/0001_initial_schema.sql` | 9 tables, foreign keys, CHECK constraints, unique keys, indexes |
| `.../Scripts/0002_status_history_append_only.sql` | Triggers that reject UPDATE and DELETE on `job_status_history` |
| `.../Scripts/0003_seed_demo_data.sql` | 9 users, 6 customers, 12 Lahore sites, 25 jobs over 7 days, 55 history rows |
| `.../Migrations/DatabaseMigrator.cs` | `WithVariablesDisabled()` added (see decisions) |
| `docker-compose.yml` | MySQL runs in the company time zone and with `--skip-log-bin` |
| `.env.example` | `APP_TIMEZONE=Asia/Karachi` |
| `docs/diagrams/erd.md` | ERD (Mermaid; PNG export in M12) |

## How the database gets created
1. `docker compose up` starts MySQL. Its entrypoint creates the empty `fieldforce` database and the `fieldforce` user from `.env`.
2. The API starts, and `DatabaseMigrator` waits until MySQL accepts connections.
3. DbUp reads the `schemaversions` table and runs, in name order, every embedded `NNNN_*.sql` script not yet listed there. It records each one after it succeeds.
4. On the next start nothing runs again ("0 new scripts"). A new change is always a **new** numbered script. Scripts already committed are never edited, because databases that already ran them wouldn't pick up the edit.

## Tables in one line each
- **users**: login, role, active flag, on-duty flag. Users are deactivated, never deleted, because history, reports and pings point at them.
- **customers / sites**: a customer has many sites. Each site has an address and coordinates (`DECIMAL(9,6)`, CHECKed to valid ranges).
- **jobs**: one site, one date, a time window, a priority, an optional staff member and a status. `row_version` handles the "two planners" problem. CHECKs: window end after start; an assigned or later job must have a staff member; a failed job must have a reason.
- **job_status_history**: one row per status change (old → new, who, when, reason). Append-only.
- **job_reports / job_report_photos**: at most one report per job (UNIQUE), with many photos. The files live on disk; the table stores paths.
- **duty_sessions**: when each person was on duty. This is the audit behind the privacy answer.
- **location_pings**: positions recorded only while on duty. UNIQUE(user_id, recorded_at) removes duplicate offline retries and also serves "latest position per user" queries.

## Design decisions
| Decision | Why | Rejected alternative |
|---|---|---|
| Statuses and roles as MySQL `ENUM` | The DB itself rejects an unknown status; readable in Adminer; matches the C# enum names | Lookup tables (more joins, no real benefit for 5 fixed values); free text (typos) |
| CHECK constraints for business invariants | The last line of defence: even a buggy service can't save a failed job without a reason | Only validating in C# |
| **Triggers make history append-only** | The brief says the trail is never overwritten. The app only INSERTs, but the triggers also stop manual edits and future bugs | Trusting the code alone |
| History `ON DELETE CASCADE` from jobs | Deleting a not-yet-started job (allowed in M05) removes its trail. MySQL doesn't fire triggers on FK cascades, so this still works | RESTRICT (then no job could ever be deleted); soft delete (more complexity than needed) |
| `client_request_id` / `client_submission_id` UNIQUE | When the phone retries a queued offline request, the DB refuses the duplicate (used in M11) | Hoping retries never happen |
| Timestamps in UTC, job date/window as local `DATE`/`TIME` | Audit times are unambiguous; "09:00–11:00 on Monday" is what a planner means, whatever the server's zone | Everything local (breaks with servers in other zones); everything UTC (09:00 local would show as 04:00) |
| MySQL runs in `APP_TIMEZONE` | `CURDATE()` in the seed and in later "today" queries means the company's today, not the UTC date (between 00:00 and 05:00 PKT they differ) | UTC server (seed would put "today's" jobs on yesterday late at night) |
| Seed dates relative to `CURDATE()` | The demo on 22 December always has yesterday / today / this week | Fixed dates (stale by the demo) |
| Seed history generated from the jobs (`INSERT … SELECT`) | 55 rows that are always consistent with each job's final status | Writing 55 rows by hand |
| `DECIMAL(9,6)` coordinates | Exact; about 10 cm precision is plenty for a map pin | `FLOAT` (rounding) or MySQL spatial types (unneeded complexity) |

## Problems found while building it (and fixes)
- **DbUp read `$2b$11$` inside the BCrypt hash as template variables.** Fixed with `WithVariablesDisabled()`.
- **`DELIMITER` doesn't work with MySqlConnector.** Each trigger body is a single `SIGNAL` statement, so `BEGIN…END` and `DELIMITER` aren't needed.
- **MySQL 8.4 with binary logging on refuses `CREATE TRIGGER` from a non-root user.** The dev database runs with `--skip-log-bin`; we don't need replication.

## What breaks if…
- **The triggers in 0002 are removed:** history rows can be edited or deleted silently, and the "never overwritten" promise only holds if every line of code is correct.
- **`ck_jobs_assignee` is removed:** an "Assigned" job with no staff member could exist. The day view and the field app would hide it, so nobody would do the job.
- **`uq_reports_job` is removed:** an offline retry could store two reports for one job.
- **`ix_jobs_assignee_date` is removed:** "my jobs today" would scan the whole jobs table. That's fine with 25 rows, slow with 100,000.
- **`TZ` on the db service is removed:** if the database is created after midnight but before 05:00 PKT, "today's" demo jobs land on the wrong day.
- **`AllowUserVariables=true` is removed from the connection string:** the seed's `SET @today = ...` fails, because MySqlConnector refuses user variables by default.

## How to demo
1. `docker compose down -v`, then `docker compose up --build`. The API log shows the three scripts running.
2. `docker compose --profile tools up -d adminer` → http://localhost:8090 (server `db`, user and password from `.env`). Browse the tables.
3. In Adminer's SQL box run `DELETE FROM job_status_history WHERE id = 1;`. MySQL replies *"job_status_history is append-only…"*.
4. Restart the API. The log says `0 new script(s) applied`, which shows migrations run only once.

Demo logins (all `Demo@123`): `admin@`, `planner@`, `planner2@`, `staff1@` … `staff5@fieldforce.local`. `former.staff@` is inactive.
