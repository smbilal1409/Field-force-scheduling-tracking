using System.Data;
using Dapper;
using FieldForce.Core.Dtos;
using FieldForce.Core.Interfaces;
using FieldForce.Infrastructure.Data;

namespace FieldForce.Infrastructure.Repositories;

public sealed class TrackingRepository(IDbConnectionFactory db) : ITrackingRepository
{
    public async Task<DutySession?> GetOpenSessionAsync(int userId)
    {
        using var connection = db.Create();
        return await connection.QuerySingleOrDefaultAsync<DutySession>(
            "SELECT id, user_id, started_at, ended_at FROM duty_sessions WHERE user_id = @userId AND ended_at IS NULL ORDER BY started_at DESC LIMIT 1",
            new { userId });
    }

    public async Task StartDutyAsync(int userId, DateTime nowUtc, IDbTransaction tx)
    {
        await tx.Connection!.ExecuteAsync("INSERT INTO duty_sessions (user_id, started_at) VALUES (@userId, @nowUtc)", new { userId, nowUtc }, tx);
        await tx.Connection!.ExecuteAsync("UPDATE users SET is_on_duty = 1, duty_changed_at = @nowUtc WHERE id = @userId", new { userId, nowUtc }, tx);
    }

    public async Task EndDutyAsync(int userId, DateTime nowUtc, string reason, IDbTransaction tx)
    {
        await tx.Connection!.ExecuteAsync(
            "UPDATE duty_sessions SET ended_at = @nowUtc, ended_reason = @reason WHERE user_id = @userId AND ended_at IS NULL",
            new { userId, nowUtc, reason }, tx);
        await tx.Connection!.ExecuteAsync("UPDATE users SET is_on_duty = 0, duty_changed_at = @nowUtc WHERE id = @userId", new { userId, nowUtc }, tx);
    }

    public async Task<int> EndAllDutyAsync(DateTime nowUtc, string reason)
    {
        using var connection = db.Create();
        connection.Open();
        using var tx = connection.BeginTransaction();
        var ended = await connection.ExecuteAsync(
            "UPDATE duty_sessions SET ended_at = @nowUtc, ended_reason = @reason WHERE ended_at IS NULL", new { nowUtc, reason }, tx);
        await connection.ExecuteAsync("UPDATE users SET is_on_duty = 0, duty_changed_at = @nowUtc WHERE is_on_duty = 1", new { nowUtc }, tx);
        tx.Commit();
        return ended;
    }

    public async Task<bool> HasJobOnDateAsync(int userId, DateOnly date)
    {
        using var connection = db.Create();
        return await connection.ExecuteScalarAsync<bool>(
            "SELECT EXISTS(SELECT 1 FROM jobs WHERE assigned_user_id = @userId AND scheduled_date = @date AND status IN ('Assigned', 'Started'))",
            new { userId, date });
    }

    public async Task<int?> GetStartedJobIdAsync(int userId)
    {
        using var connection = db.Create();
        return await connection.ExecuteScalarAsync<int?>(
            "SELECT id FROM jobs WHERE assigned_user_id = @userId AND status = 'Started' ORDER BY started_at DESC LIMIT 1", new { userId });
    }

    public async Task<int> InsertPingsAsync(int userId, int? jobId, IReadOnlyList<LocationPingRequest> pings, DateTime receivedUtc)
    {
        using var connection = db.Create();
        // Dapper runs the statement once per item. INSERT IGNORE skips a duplicate (same user + recorded_at,
        // e.g. an offline batch sent twice) and reports 0 rows for it, so the sum = points really stored.
        // (ON DUPLICATE KEY UPDATE would count duplicates as 1: MySqlConnector reports rows FOUND by default.)
        // IGNORE would also hide other errors, which is acceptable here because TrackingService has
        // already validated every value.
        return await connection.ExecuteAsync("""
            INSERT IGNORE INTO location_pings (user_id, latitude, longitude, accuracy_m, recorded_at, received_at, job_id)
            VALUES (@userId, @Latitude, @Longitude, @AccuracyM, @RecordedAt, @receivedUtc, @jobId)
            """, pings.Select(p => new { userId, p.Latitude, p.Longitude, p.AccuracyM, p.RecordedAt, receivedUtc, jobId }));
    }

    public async Task<IReadOnlyList<PositionRow>> GetCurrentPositionsAsync(DateTime sinceUtc)
    {
        using var connection = db.Create();
        // Everyone with an open duty session, their most recent point since going on duty (uses the
        // (user_id, recorded_at) unique index), and the job they are working on right now.
        var rows = await connection.QueryAsync<PositionRow>("""
            SELECT u.id AS user_id, u.full_name, d.started_at AS on_duty_since,
                   p.latitude, p.longitude, p.accuracy_m, p.recorded_at,
                   j.id AS job_id, j.title AS job_title, j.status AS job_status, s.name AS site_name
              FROM users u
              JOIN duty_sessions d ON d.user_id = u.id AND d.ended_at IS NULL
              LEFT JOIN location_pings p ON p.id = (
                   SELECT p2.id FROM location_pings p2
                    WHERE p2.user_id = u.id AND p2.recorded_at >= GREATEST(d.started_at - INTERVAL 30 SECOND, @sinceUtc)  -- same 30 s grace as TrackingService
                    ORDER BY p2.recorded_at DESC LIMIT 1)
              LEFT JOIN jobs j ON j.id = (
                   SELECT j2.id FROM jobs j2 WHERE j2.assigned_user_id = u.id AND j2.status = 'Started'
                    ORDER BY j2.started_at DESC LIMIT 1)
              LEFT JOIN sites s ON s.id = j.site_id
             WHERE u.role = 'FieldStaff' AND u.is_active = 1
             ORDER BY u.full_name
            """, new { sinceUtc });
        return rows.ToList();
    }

    public async Task<IReadOnlyList<TrailPointDto>> GetTrailAsync(int userId, DateTime fromUtc, DateTime toUtc)
    {
        using var connection = db.Create();
        var rows = await connection.QueryAsync<TrailPointDto>("""
            SELECT latitude, longitude, recorded_at AS RecordedAt FROM location_pings
             WHERE user_id = @userId AND recorded_at BETWEEN @fromUtc AND @toUtc
             ORDER BY recorded_at
             LIMIT 2000
            """, new { userId, fromUtc, toUtc });
        return rows.ToList();
    }

    public async Task<int> PurgePingsAsync(DateTime cutoffUtc)
    {
        using var connection = db.Create();
        // Delete in small batches so a large purge never locks the table for long.
        var total = 0;
        int deleted;
        do
        {
            deleted = await connection.ExecuteAsync(
                "DELETE FROM location_pings WHERE recorded_at < @cutoffUtc ORDER BY recorded_at LIMIT 5000", new { cutoffUtc });
            total += deleted;
        } while (deleted == 5000);
        return total;
    }
}
