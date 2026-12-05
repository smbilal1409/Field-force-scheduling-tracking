using System.Data;
using Dapper;
using FieldForce.Core.Dtos;
using FieldForce.Core.Entities;
using FieldForce.Core.Enums;
using FieldForce.Core.Interfaces;
using FieldForce.Infrastructure.Data;

namespace FieldForce.Infrastructure.Repositories;

public sealed class JobRepository(IDbConnectionFactory db) : IJobRepository
{
    // One SELECT used everywhere: the job plus what screens need to show it (site, customer, assignee).
    private const string Select = """
        SELECT j.id, j.title, j.description, j.site_id, j.scheduled_date, j.window_start, j.window_end,
               j.priority, j.assigned_user_id, j.status, j.failure_reason, j.started_at, j.completed_at,
               j.created_by, j.row_version, j.created_at, j.updated_at,
               s.name AS site_name, s.address_line AS site_address, s.city AS site_city,
               s.latitude AS site_latitude, s.longitude AS site_longitude, s.access_notes AS site_access_notes,
               c.id AS customer_id, c.name AS customer_name, c.contact_name, c.contact_phone,
               u.full_name AS assigned_user_name,
               EXISTS (SELECT 1 FROM job_reports r WHERE r.job_id = j.id) AS has_report
          FROM jobs j
          JOIN sites s ON s.id = j.site_id
          JOIN customers c ON c.id = s.customer_id
          LEFT JOIN users u ON u.id = j.assigned_user_id
        """;

    // Urgent first when two jobs share a time slot
    private const string PriorityOrder = "FIELD(j.priority, 'Urgent', 'High', 'Normal', 'Low')";

    public async Task<Job?> GetByIdAsync(int id)
    {
        using var connection = db.Create();
        return await connection.QuerySingleOrDefaultAsync<Job>($"{Select} WHERE j.id = @id", new { id });
    }

    public Task<Job?> GetForUpdateAsync(int id, IDbTransaction tx) =>
        // FOR UPDATE OF j: lock only the job row (not the joined site/customer/user rows)
        tx.Connection!.QuerySingleOrDefaultAsync<Job>($"{Select} WHERE j.id = @id FOR UPDATE OF j", new { id }, tx);

    public async Task<PagedResult<Job>> ListAsync(JobQuery q, DateOnly today, TimeOnly nowTime)
    {
        var where = new List<string>();
        var p = new DynamicParameters();
        if (q.From is not null) { where.Add("j.scheduled_date >= @from"); p.Add("from", q.From.Value); }
        if (q.To is not null) { where.Add("j.scheduled_date <= @to"); p.Add("to", q.To.Value); }
        if (q.Status is { Length: > 0 }) { where.Add("j.status IN @statuses"); p.Add("statuses", q.Status.Select(s => s.ToString()).ToArray()); }
        if (q.AssignedUserId is not null) { where.Add("j.assigned_user_id = @assignedUserId"); p.Add("assignedUserId", q.AssignedUserId.Value); }
        if (q.Unassigned == true) where.Add("j.assigned_user_id IS NULL");
        if (q.SiteId is not null) { where.Add("j.site_id = @siteId"); p.Add("siteId", q.SiteId.Value); }
        if (q.Overdue == true)
        {
            where.Add("""
                j.status IN ('Created', 'Assigned', 'Started')
                AND (j.scheduled_date < @today OR (j.scheduled_date = @today AND j.window_end < @nowTime))
                """);
            p.Add("today", today);
            p.Add("nowTime", nowTime);
        }
        if (q.Search is not null)
        {
            where.Add("(j.title LIKE @search OR s.name LIKE @search OR c.name LIKE @search OR u.full_name LIKE @search)");
            p.Add("search", SqlHelpers.LikeContains(q.Search));
        }
        var whereSql = where.Count > 0 ? "WHERE " + string.Join(" AND ", where) : "";
        p.Add("take", q.PageSize);
        p.Add("skip", (q.Page - 1) * q.PageSize);

        using var connection = db.Create();
        using var multi = await connection.QueryMultipleAsync($"""
            SELECT COUNT(*) FROM jobs j
              JOIN sites s ON s.id = j.site_id JOIN customers c ON c.id = s.customer_id
              LEFT JOIN users u ON u.id = j.assigned_user_id
            {whereSql};
            {Select} {whereSql}
            ORDER BY j.scheduled_date, j.window_start, {PriorityOrder}, j.id
            LIMIT @take OFFSET @skip;
            """, p);
        var total = await multi.ReadSingleAsync<int>();
        var items = (await multi.ReadAsync<Job>()).ToList();
        return new PagedResult<Job>(items, total, q.Page, q.PageSize);
    }

    public async Task<IReadOnlyList<Job>> ListForStaffAsync(int userId, DateOnly date)
    {
        using var connection = db.Create();
        // uses index ix_jobs_assignee_date (assigned_user_id, scheduled_date)
        var rows = await connection.QueryAsync<Job>($"""
            {Select}
            WHERE j.assigned_user_id = @userId AND j.scheduled_date = @date
            ORDER BY j.window_start, {PriorityOrder}, j.id
            """, new { userId, date });
        return rows.ToList();
    }

    public Task<int> InsertAsync(Job job, IDbTransaction tx) =>
        tx.Connection!.ExecuteScalarAsync<int>("""
            INSERT INTO jobs (title, description, site_id, scheduled_date, window_start, window_end, priority,
                              assigned_user_id, status, created_by)
            VALUES (@Title, @Description, @SiteId, @ScheduledDate, @WindowStart, @WindowEnd, @Priority,
                    @AssignedUserId, @Status, @CreatedBy);
            SELECT LAST_INSERT_ID();
            """, new
            {
                job.Title, job.Description, job.SiteId, job.ScheduledDate, job.WindowStart, job.WindowEnd,
                Priority = job.Priority.ToString(), job.AssignedUserId, Status = job.Status.ToString(), job.CreatedBy,
            }, tx);

    public async Task<bool> UpdateDetailsAsync(Job job, int expectedRowVersion, IDbTransaction tx) =>
        await tx.Connection!.ExecuteAsync("""
            UPDATE jobs
               SET title = @Title, description = @Description, site_id = @SiteId, scheduled_date = @ScheduledDate,
                   window_start = @WindowStart, window_end = @WindowEnd, priority = @Priority,
                   row_version = row_version + 1, updated_at = UTC_TIMESTAMP(3)
             WHERE id = @Id AND row_version = @expectedRowVersion
            """, new
            {
                job.Id, job.Title, job.Description, job.SiteId, job.ScheduledDate, job.WindowStart, job.WindowEnd,
                Priority = job.Priority.ToString(), expectedRowVersion,
            }, tx) == 1;

    public async Task<bool> UpdateStatusAsync(Job job, int expectedRowVersion, IDbTransaction tx) =>
        await tx.Connection!.ExecuteAsync("""
            UPDATE jobs
               SET status = @Status, assigned_user_id = @AssignedUserId, failure_reason = @FailureReason,
                   started_at = @StartedAt, completed_at = @CompletedAt,
                   row_version = row_version + 1, updated_at = UTC_TIMESTAMP(3)
             WHERE id = @Id AND row_version = @expectedRowVersion
            """, new
            {
                job.Id, Status = job.Status.ToString(), job.AssignedUserId, job.FailureReason,
                job.StartedAt, job.CompletedAt, expectedRowVersion,
            }, tx) == 1;

    public async Task<bool> DeleteAsync(int id, int expectedRowVersion, IDbTransaction tx) =>
        await tx.Connection!.ExecuteAsync(
            "DELETE FROM jobs WHERE id = @id AND row_version = @expectedRowVersion",
            new { id, expectedRowVersion }, tx) == 1;
}
