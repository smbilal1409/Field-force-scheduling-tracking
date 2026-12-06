# Contribution statement

**Group:** ___ · **Project 3 – Field Force Scheduling and Tracking** · DI-322 Web Technologies

Each member can explain, in the viva, how their part works, why it is built that way, and what would break if a piece of it were removed. The module explanations are in `docs/modules/`, and each member's study guide is in `docs/viva/`.

| Member (name, roll no.) | Owns and will explain | Main files |
|---|---|---|
| **A** – ____________ | **M00** foundation, Docker, layered architecture · **M02** authentication & role-based access | `docker-compose.yml`, `backend/Dockerfile`, `frontend/Dockerfile`, `nginx.conf`, `Program.cs`, `Middleware/*`, `Security/*`, `AuthService.cs`, `core/auth/*`, login page, shells |
| **B** – ____________ | **M01** database schema, migrations, seed · **M03** users/staff · **M04** customers & sites (maps) | `Migrations/Scripts/*.sql`, `UserService.cs`, `CustomerService.cs`, `SiteService.cs`, their repositories, staff/customers/sites pages, `shared/map/*` |
| **C** – ____________ | **M05** jobs core: state machine, concurrency, history · **M06** planner UI (schedule day/week, jobs, assign) | `JobStateMachine.cs`, `JobService.cs`, `JobRepository.cs`, `JobsController.cs`, `features/office/jobs/*`, `features/office/schedule/*` |
| **D** – ____________ | **M07** field app · **M08** job reports (photos, signature) · **M11** offline outbox / PWA | `features/field/*`, `ReportService.cs`, `LocalFileStorage.cs`, `signature-pad.ts`, `core/offline/*`, `ngsw-config.json` |
| **E** – ____________ | **M09** location tracking, privacy, live map · **M10** dashboard | `TrackingService.cs`, `TrackingRepository.cs`, `TrackingHousekeepingService.cs`, `location-tracker.service.ts`, live map page, `DashboardRepository.cs`, dashboard page |
| All | Specification, diagrams, README, testing | `docs/` |

*(With four members: E's modules go to A (M10) and D (M09).)*

## How the work was done
<!-- Be honest and specific. Suggested wording – edit it so it is true for your group: -->
The system was scaffolded module by module between 5 and 8 December with the help of an AI coding assistant (Claude Code), following a plan the group agreed on (`docs/IMPLEMENTATION_PLAN.md`). Every module was tested (111 automated backend tests, API checks and browser checks) and documented in `docs/modules/`.

From 9 to 21 December each member studied the modules they own using the explanations and their viva guide (`docs/viva/`), and made their own commits in that area: tests, fixes, improvements and documentation (see the Git history for each author). Each member can explain and change their part of the code.
