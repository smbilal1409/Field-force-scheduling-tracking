using System.Data;
using FieldForce.Core.Dtos;
using FieldForce.Core.Entities;
using FieldForce.Core.Enums;

namespace FieldForce.Core.Interfaces;

/// <summary>
/// Runs work inside one database transaction: everything commits together or nothing does.
/// (IDbTransaction is the .NET abstraction, not MySQL-specific, so Core stays database-neutral.)
/// </summary>
public interface ITransactionRunner
{
    Task<T> RunAsync<T>(Func<IDbTransaction, Task<T>> work);
}

public interface IJobRepository
{
    Task<Job?> GetByIdAsync(int id);

    /// <summary>Reads the job and LOCKS its row (SELECT … FOR UPDATE) until the transaction ends,
    /// so two requests cannot change the same job at the same moment.</summary>
    Task<Job?> GetForUpdateAsync(int id, IDbTransaction tx);

    Task<PagedResult<Job>> ListAsync(JobQuery query, DateOnly today, TimeOnly nowTime);

    /// <summary>A field worker's jobs for one day, in the order to do them (time window, then priority).</summary>
    Task<IReadOnlyList<Job>> ListForStaffAsync(int userId, DateOnly date);

    Task<int> InsertAsync(Job job, IDbTransaction tx);

    /// <summary>Saves edited details. Returns false if row_version no longer matches (someone else saved first).</summary>
    Task<bool> UpdateDetailsAsync(Job job, int expectedRowVersion, IDbTransaction tx);

    /// <summary>Saves status, assignee, failure reason and timestamps; increments row_version.</summary>
    Task<bool> UpdateStatusAsync(Job job, int expectedRowVersion, IDbTransaction tx);

    Task<bool> DeleteAsync(int id, int expectedRowVersion, IDbTransaction tx);
}

public interface IJobHistoryRepository
{
    Task InsertAsync(JobStatusHistory entry, IDbTransaction tx);
    Task<IReadOnlyList<JobStatusHistory>> ListAsync(int jobId);

    /// <summary>The history row already written for this client request id, if any (offline retry detection).</summary>
    Task<JobStatusHistory?> FindByClientRequestAsync(Guid clientRequestId);
}

/// <summary>"Today" and "now" in the company's time zone (job dates and windows are local times).</summary>
public interface ICompanyClock
{
    DateOnly Today { get; }
    TimeOnly NowTime { get; }
    DateTime UtcNow { get; }

    /// <summary>Midnight at the start of the company's today, expressed in UTC (for "today only" queries).</summary>
    DateTime TodayStartUtc { get; }
}
