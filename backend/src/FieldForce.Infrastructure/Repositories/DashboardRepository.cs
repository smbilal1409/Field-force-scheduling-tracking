using Dapper;
using FieldForce.Core.Dtos;
using FieldForce.Core.Interfaces;
using FieldForce.Infrastructure.Data;

namespace FieldForce.Infrastructure.Repositories;

/// <summary>
/// Aggregates with SUM(CASE WHEN …) – conditional counting in a single pass over the rows, instead of
/// one query per number. "Overdue" uses the same definition as the job list (window ended, not finished).
/// </summary>
public sealed class DashboardRepository(IDbConnectionFactory db) : IDashboardRepository
{
    private const string OverdueCondition = """
        j.status IN ('Created', 'Assigned', 'Started')
        AND (j.scheduled_date < @today OR (j.scheduled_date = @today AND j.window_end < @nowTime))
        """;

    public async Task<DashboardData> GetAsync(DateOnly date, DateOnly today, TimeOnly nowTime)
    {
        var sql = $"""
            -- 1) headline numbers
            SELECT
                SUM(CASE WHEN j.scheduled_date = @date THEN 1 ELSE 0 END)                                AS total_today,
                SUM(CASE WHEN j.scheduled_date = @date AND j.status = 'Completed' THEN 1 ELSE 0 END)     AS completed_today,
                SUM(CASE WHEN j.scheduled_date = @date AND j.status = 'Failed' THEN 1 ELSE 0 END)        AS failed_today,
                SUM(CASE WHEN j.status = 'Started' THEN 1 ELSE 0 END)                                    AS in_progress,
                SUM(CASE WHEN {OverdueCondition} THEN 1 ELSE 0 END)                                      AS overdue,
                SUM(CASE WHEN j.status = 'Created' AND j.scheduled_date >= @today THEN 1 ELSE 0 END)     AS unassigned,
                (SELECT COUNT(*) FROM users WHERE is_on_duty = 1 AND is_active = 1)                      AS on_duty
              FROM jobs j;

            -- 2) progress per field worker for the day (LEFT JOIN keeps people with no jobs)
            SELECT u.id AS UserId, u.full_name AS FullName, u.is_on_duty AS IsOnDuty,
                   COUNT(j.id)                                               AS Total,
                   COALESCE(SUM(j.status = 'Completed'), 0)                  AS Completed,
                   COALESCE(SUM(j.status = 'Failed'), 0)                     AS Failed,
                   COALESCE(SUM(j.status = 'Started'), 0)                    AS InProgress
              FROM users u
              LEFT JOIN jobs j ON j.assigned_user_id = u.id AND j.scheduled_date = @date
             WHERE u.role = 'FieldStaff' AND u.is_active = 1
             GROUP BY u.id, u.full_name, u.is_on_duty
             ORDER BY Total DESC, u.full_name;

            -- 3) the overdue jobs themselves (oldest first)
            SELECT j.id AS Id, j.title AS Title, j.scheduled_date AS ScheduledDate, j.window_end AS WindowEnd,
                   j.status AS Status, u.full_name AS AssignedUserName, s.name AS SiteName
              FROM jobs j
              JOIN sites s ON s.id = j.site_id
              LEFT JOIN users u ON u.id = j.assigned_user_id
             WHERE {OverdueCondition}
             ORDER BY j.scheduled_date, j.window_end
             LIMIT 10;

            -- 4) jobs nobody is assigned to yet (today and later, soonest first) – same rule as the "unassigned" count
            SELECT j.id AS Id, j.title AS Title, j.scheduled_date AS ScheduledDate, j.window_start AS WindowStart,
                   s.name AS SiteName
              FROM jobs j
              JOIN sites s ON s.id = j.site_id
             WHERE j.status = 'Created' AND j.scheduled_date >= @today
             ORDER BY j.scheduled_date, j.window_start
             LIMIT 10;

            -- 5) active records (administrator's dashboard)
            SELECT (SELECT COUNT(*) FROM users WHERE role = 'FieldStaff' AND is_active = 1) AS FieldStaff,
                   (SELECT COUNT(*) FROM customers WHERE is_active = 1)                     AS Customers,
                   (SELECT COUNT(*) FROM sites WHERE is_active = 1)                         AS Sites;
            """;

        using var connection = db.Create();
        using var multi = await connection.QueryMultipleAsync(sql, new { date, today, nowTime });
        var counts = await multi.ReadSingleAsync<DashboardCounts>();
        var staff = (await multi.ReadAsync<StaffProgressDto>()).ToList();
        var overdue = (await multi.ReadAsync<OverdueJobDto>()).ToList();
        var unassigned = (await multi.ReadAsync<UnassignedJobDto>()).ToList();
        var records = await multi.ReadSingleAsync<RecordCountsDto>();
        return new DashboardData(counts, staff, overdue, unassigned, records);
    }
}
