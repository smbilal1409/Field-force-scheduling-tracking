using System.Data;
using Dapper;
using FieldForce.Core.Entities;
using FieldForce.Core.Exceptions;
using FieldForce.Core.Interfaces;
using FieldForce.Infrastructure.Data;
using MySqlConnector;

namespace FieldForce.Infrastructure.Repositories;

/// <summary>Append-only: there is deliberately no Update or Delete method (and MySQL triggers forbid them).</summary>
public sealed class JobHistoryRepository(IDbConnectionFactory db) : IJobHistoryRepository
{
    public async Task InsertAsync(JobStatusHistory e, IDbTransaction tx)
    {
        try
        {
            await tx.Connection!.ExecuteAsync("""
                INSERT INTO job_status_history (job_id, old_status, new_status, changed_by, changed_at, reason, client_request_id)
                VALUES (@JobId, @OldStatus, @NewStatus, @ChangedBy, @ChangedAt, @Reason, @ClientRequestId)
                """, new
                {
                    e.JobId, OldStatus = e.OldStatus?.ToString(), NewStatus = e.NewStatus.ToString(),
                    e.ChangedBy, e.ChangedAt, e.Reason, e.ClientRequestId,
                }, tx);
        }
        catch (MySqlException ex) when (ex.ErrorCode == MySqlErrorCode.DuplicateKeyEntry && e.ClientRequestId is not null)
        {
            throw new DuplicateClientRequestException(e.ClientRequestId.Value);
        }
    }

    public async Task<IReadOnlyList<JobStatusHistory>> ListAsync(int jobId)
    {
        using var connection = db.Create();
        var rows = await connection.QueryAsync<JobStatusHistory>("""
            SELECT h.id, h.job_id, h.old_status, h.new_status, h.changed_by, h.changed_at, h.reason,
                   h.client_request_id, u.full_name AS changed_by_name
              FROM job_status_history h
              JOIN users u ON u.id = h.changed_by
             WHERE h.job_id = @jobId
             ORDER BY h.changed_at, h.id
            """, new { jobId });
        return rows.ToList();
    }

    public async Task<JobStatusHistory?> FindByClientRequestAsync(Guid clientRequestId)
    {
        using var connection = db.Create();
        return await connection.QuerySingleOrDefaultAsync<JobStatusHistory>(
            "SELECT id, job_id, old_status, new_status, changed_by, changed_at, reason, client_request_id FROM job_status_history WHERE client_request_id = @clientRequestId",
            new { clientRequestId });
    }
}
