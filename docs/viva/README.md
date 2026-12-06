# Viva preparation

The professor's rule: *if you cannot explain how your own area works, why it is built the way it is, or what would break if a piece of it were removed, you get zero for that work.* These guides are written for a group member who did not type the code.

| Guide | Member | Modules |
|---|---|---|
| [A-foundation-auth.md](A-foundation-auth.md) | A | M00 foundation & Docker · M02 authentication |
| [B-data-users-sites.md](B-data-users-sites.md) | B | M01 database · M03 users · M04 customers & sites |
| [C-jobs-planner.md](C-jobs-planner.md) | C | M05 jobs core · M06 planner UI |
| [D-field-reports-offline.md](D-field-reports-offline.md) | D | M07 field app · M08 reports · M11 offline |
| [E-tracking-dashboard.md](E-tracking-dashboard.md) | E | M09 tracking & privacy · M10 dashboard |

For each module also read `docs/modules/Mxx-*.md`. Each one has the request flow, design decisions, "what breaks if…" and a demo script.

## How to study (9–21 December)
1. **Run it.** `docker compose up --build`, log in with the demo accounts and click through your screens.
2. **Read your guide**, then open every file it mentions and find the code it describes.
3. **Do the exercises** in your guide. Change the code, run it, then commit it from **your own GitHub account** with a clear message. This is both your best preparation and real, visible contribution.
4. **Explain your part out loud** to another group member in 3 minutes, without notes. Then let them ask you the questions from your guide.
5. **Break it on purpose:** remove one line from the "what breaks if" list, run it, see what happens, and undo it. This is exactly what the professor asks.

## Questions anyone in the group may get
**Q: Draw the architecture.**
Angular in the browser talks to nginx. nginx serves the Angular files and forwards `/api` to the ASP.NET Core API. The API has three projects:
- **Api:** controllers, security, error handling
- **Core:** business rules, with no SQL or HTTP
- **Infrastructure:** Dapper SQL, migrations, files

The API stores data in MySQL and files in a Docker volume. Everything runs in Docker Compose.

**Q: Why three projects instead of one?**
Separation of concerns. The rules in Core can be tested without a database (111 tests) and can't accidentally contain SQL. Infrastructure could be swapped (another database, cloud storage) without touching the rules. Api only translates HTTP to service calls.

**Q: What is Dapper and why not Entity Framework?**
Dapper is a small library that runs **our own SQL** and maps the result rows to C# objects. The brief requires it. Its advantages: we see and control every query (joins, locks, `SUM(CASE…)` aggregates), and it's fast. The cost is writing the SQL ourselves.

**Q: How do you prevent SQL injection?**
Every value goes in as a **parameter** (`WHERE id = @id`, with Dapper passing the values separately); user input is never concatenated into SQL. Even the dynamic filters only append fixed SQL fragments; the values are still parameters.

**Q: How are roles enforced?**
On the **server**, on every request:
- the JWT is validated (signature, expiry, and the account still active with the same role)
- a fallback policy makes every endpoint require login unless it's marked `[AllowAnonymous]`
- `[Authorize(Roles=…)]` restricts roles
- services check ownership (e.g. a field worker can only start their own job)

The Angular guards only improve the experience.

**Q: What happens when something goes wrong in the API?**
Services throw domain exceptions (`NotFound`, `Forbidden`, `DomainValidation`, `Conflict`). One global exception handler turns them into RFC 7807 **ProblemDetails** JSON (404, 403, 400 with field errors, 409 with a code). Unexpected errors become a logged 500, without internal details. Angular has one place that reads these (`problem.ts`) and shows them under fields or in snackbars.

**Q: How does someone run the project from scratch?**
Install Docker Desktop, clone, run `cp .env.example .env`, then `docker compose up --build`. The database is created automatically by the migration scripts when the API starts.

**Q: What would you do with another month?**
See the specification §11: SignalR live updates, offline action times, notifications, routing and recurring jobs, PDF reports, refresh tokens, cloud deployment and CI.

**Q: Where did AI help, and how do you know the code is right?**
Be honest: an AI assistant helped write the code from a plan the group agreed on. We verified it with 111 automated tests, API checks with curl, and click-through tests, and the bugs found are documented in each module file. Then *show* that you understand: explain a flow, or change something live.
