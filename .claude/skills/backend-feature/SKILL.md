---
name: backend-feature
description: Patterns for adding a FieldForce backend feature in .NET 10 with Dapper and MySQL – migration, entity, repository, service, validator, controller, ProblemDetails, transactions, optimistic concurrency, tests. Use whenever writing or changing backend C# or SQL in this repo.
---

# Backend feature pattern (Api → Core → Infrastructure)

## 1. Migration (Infrastructure/Migrations/Scripts)
New file `NNNN_short_name.sql`, next number, marked `<EmbeddedResource>` (the csproj includes `Migrations\Scripts\*.sql`). Never edit a committed script. MySQL 8.4 syntax, `utf8mb4`, InnoDB, `DATETIME(3)` in UTC, snake_case.

## 2. Core
```csharp
// Entities/Job.cs – mirrors the table; Dapper maps snake_case via MatchNamesWithUnderscores
public sealed class Job { public int Id { get; set; } public string Title { get; set; } = ""; public DateOnly ScheduledDate { get; set; } public TimeOnly WindowStart { get; set; } public JobStatus Status { get; set; } public int RowVersion { get; set; } /* ... */ }

// Dtos – records, separate request/response shapes; never return password_hash
public sealed record CreateJobRequest(string Title, string? Description, int SiteId, DateOnly ScheduledDate, TimeOnly WindowStart, TimeOnly WindowEnd, JobPriority Priority, int? AssignedUserId);

// Interfaces/IJobRepository.cs
public interface IJobRepository { Task<Job?> GetByIdAsync(int id, IDbTransaction? tx = null); Task<bool> UpdateStatusAsync(int id, JobStatus status, int expectedRowVersion, IDbTransaction tx); /* ... */ }
```
- Business rules live in `Services/*Service.cs`. Throw domain exceptions: `NotFoundException`, `ValidationException(field, message)`, `ForbiddenException`, `ConflictException(code, message, current?)` (`concurrency_conflict`, `invalid_transition`). Middleware maps them to 404 / 400 / 403 / 409 ProblemDetails.
- Status changes: `JobStateMachine.EnsureCanTransition(current, JobAction.Start)` – never compare statuses ad hoc in controllers.
- Current user: inject `ICurrentUser` (Id, Role) implemented in Api from `HttpContext.User`.

## 3. Infrastructure – Dapper repository
```csharp
public sealed class JobRepository(IDbConnectionFactory db) : IJobRepository
{
    public async Task<Job?> GetByIdAsync(int id, IDbTransaction? tx = null)
    {
        const string sql = "SELECT * FROM jobs WHERE id = @id";
        if (tx is not null) return await tx.Connection!.QuerySingleOrDefaultAsync<Job>(sql, new { id }, tx);
        using var conn = db.Create();
        return await conn.QuerySingleOrDefaultAsync<Job>(sql, new { id });
    }

    // optimistic concurrency: 0 rows = someone else changed it first
    public async Task<bool> UpdateStatusAsync(int id, JobStatus status, int expectedRowVersion, IDbTransaction tx)
    {
        const string sql = @"UPDATE jobs SET status = @status, row_version = row_version + 1, updated_at = UTC_TIMESTAMP(3)
                             WHERE id = @id AND row_version = @expectedRowVersion";
        return await tx.Connection!.ExecuteAsync(sql, new { id, status = status.ToString(), expectedRowVersion }, tx) == 1;
    }
}
```
- **Always parameters** (`@name`), never string concatenation. Enums stored as their name (`.ToString()`), MySQL `ENUM` column.
- Transactions in the service: `using var conn = db.Create(); conn.Open(); using var tx = conn.BeginTransaction(); ... tx.Commit();` – job update + history insert together.
- Lists: build `WHERE` from optional filters with a `DynamicParameters` and fixed SQL fragments (`AND status = @status`), ordered, with paging (`LIMIT @take OFFSET @skip`).
- Aggregates (dashboard) in SQL: `SUM(CASE WHEN status='Completed' AND DATE(completed_at)=@today THEN 1 ELSE 0 END)`.
- `DateOnly`/`TimeOnly` need the registered Dapper type handlers (`Data/DapperTypeHandlers.cs`).

## 4. Validation
FluentValidation `AbstractValidator<CreateJobRequest>` in Core/Validators; property names in camelCase in the error dictionary so Angular can match form controls (`errors: { "windowEnd": ["End must be after start"] }`). Validate in the controller via a shared filter/helper that returns `ValidationProblem`.

## 5. Controller (thin)
```csharp
[ApiController, Route("api/jobs"), Tags("Jobs")]
[Authorize(Roles = "Admin,Planner")]
public sealed class JobsController(JobService jobs) : ControllerBase
{
    /// <summary>Assign a job to a field staff member.</summary>
    [HttpPost("{id:int}/assign")]
    [ProducesResponseType<JobDto>(200), ProducesResponseType<ProblemDetails>(404), ProducesResponseType<ProblemDetails>(409)]
    public async Task<ActionResult<JobDto>> Assign(int id, AssignJobRequest req) => Ok(await jobs.AssignAsync(id, req));
}
```
- XML doc comments on actions (Swagger shows them). Correct status codes: 201 + `CreatedAtAction` for POST create, 204 for delete.
- Field-staff endpoints check ownership in the service (403 if the job is not theirs).

## 6. Register & test
- DI in `Program.cs` (or `ServiceCollectionExtensions`): repositories `AddScoped`, services `AddScoped`, state machine `AddSingleton`.
- xUnit in `tests/FieldForce.Tests`: pure logic (state machine, validators, service rules with fake repositories). Name tests `Method_Condition_Expected`.
- Smoke test through Swagger or curl, including one 400, one 403 and (for jobs) one 409.
