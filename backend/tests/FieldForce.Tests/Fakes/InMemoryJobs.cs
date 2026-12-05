using System.Data;
using FieldForce.Core.Dtos;
using FieldForce.Core.Entities;
using FieldForce.Core.Exceptions;
using FieldForce.Core.Interfaces;

namespace FieldForce.Tests.Fakes;

/// <summary>Behaves like the SQL repository: returns copies, checks row_version, increments it on save.</summary>
public sealed class InMemoryJobRepository : IJobRepository
{
    public List<Job> Rows { get; } = [];

    private static Job Copy(Job j) => (Job)typeof(Job).GetMethod("MemberwiseClone", System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic)!.Invoke(j, null)!;

    public Task<Job?> GetByIdAsync(int id) => Task.FromResult(Rows.Where(j => j.Id == id).Select(Copy).FirstOrDefault());
    public Task<Job?> GetForUpdateAsync(int id, IDbTransaction tx) => GetByIdAsync(id);
    public Task<PagedResult<Job>> ListAsync(JobQuery q, DateOnly today, TimeOnly now) =>
        Task.FromResult(new PagedResult<Job>(Rows.Select(Copy).ToList(), Rows.Count, q.Page, q.PageSize));
    public Task<IReadOnlyList<Job>> ListForStaffAsync(int userId, DateOnly date) =>
        Task.FromResult<IReadOnlyList<Job>>(Rows.Where(j => j.AssignedUserId == userId && j.ScheduledDate == date).OrderBy(j => j.WindowStart).Select(Copy).ToList());

    public Task<int> InsertAsync(Job job, IDbTransaction tx)
    {
        var row = Copy(job);
        row.Id = Rows.Count + 1;
        row.RowVersion = 1;
        Rows.Add(row);
        return Task.FromResult(row.Id);
    }

    private bool Save(Job job, int expected)
    {
        var i = Rows.FindIndex(r => r.Id == job.Id);
        if (i < 0 || Rows[i].RowVersion != expected) return false;
        var row = Copy(job);
        row.RowVersion = expected + 1;
        Rows[i] = row;
        return true;
    }

    public Task<bool> UpdateDetailsAsync(Job job, int expected, IDbTransaction tx) => Task.FromResult(Save(job, expected));
    public Task<bool> UpdateStatusAsync(Job job, int expected, IDbTransaction tx) => Task.FromResult(Save(job, expected));
    public Task<bool> DeleteAsync(int id, int expected, IDbTransaction tx) => Task.FromResult(Rows.RemoveAll(r => r.Id == id && r.RowVersion == expected) == 1);
}

public sealed class InMemoryHistoryRepository : IJobHistoryRepository
{
    public List<JobStatusHistory> Rows { get; } = [];

    public Task InsertAsync(JobStatusHistory e, IDbTransaction tx)
    {
        if (e.ClientRequestId is not null && Rows.Any(r => r.ClientRequestId == e.ClientRequestId))
            throw new DuplicateClientRequestException(e.ClientRequestId.Value);
        Rows.Add(e);
        return Task.CompletedTask;
    }

    public Task<IReadOnlyList<JobStatusHistory>> ListAsync(int jobId) => Task.FromResult<IReadOnlyList<JobStatusHistory>>(Rows.Where(r => r.JobId == jobId).ToList());
    public Task<JobStatusHistory?> FindByClientRequestAsync(Guid id) => Task.FromResult(Rows.FirstOrDefault(r => r.ClientRequestId == id));
}

/// <summary>No real database: just runs the work (rollback is not simulated).</summary>
public sealed class FakeTransactions : ITransactionRunner
{
    public Task<T> RunAsync<T>(Func<IDbTransaction, Task<T>> work) => work(null!);
}

public sealed class FakeClock(DateOnly today, TimeOnly now) : ICompanyClock
{
    public DateOnly Today { get; set; } = today;
    public TimeOnly NowTime { get; set; } = now;
    public DateTime UtcNow => DateTime.SpecifyKind(Today.ToDateTime(NowTime).AddHours(-5), DateTimeKind.Utc);
    public DateTime TodayStartUtc => DateTime.SpecifyKind(Today.ToDateTime(TimeOnly.MinValue).AddHours(-5), DateTimeKind.Utc);
}

/// <summary>Lets a test switch who is "logged in" between calls.</summary>
public sealed class SwitchableCurrentUser(int id, FieldForce.Core.Enums.UserRole role) : ICurrentUser
{
    public bool IsAuthenticated => true;
    public int Id { get; set; } = id;
    public FieldForce.Core.Enums.UserRole Role { get; set; } = role;
}
