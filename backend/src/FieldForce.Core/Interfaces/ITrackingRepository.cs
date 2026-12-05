using System.Data;
using FieldForce.Core.Dtos;
using FieldForce.Core.Entities;

namespace FieldForce.Core.Interfaces;

public sealed class DutySession
{
    public int Id { get; set; }
    public int UserId { get; set; }
    public DateTime StartedAt { get; set; }
    public DateTime? EndedAt { get; set; }
}

public sealed class PositionRow
{
    public int UserId { get; set; }
    public string FullName { get; set; } = "";
    public DateTime OnDutySince { get; set; }
    public decimal? Latitude { get; set; }
    public decimal? Longitude { get; set; }
    public decimal? AccuracyM { get; set; }
    public DateTime? RecordedAt { get; set; }
    public int? JobId { get; set; }
    public string? JobTitle { get; set; }
    public string? JobStatus { get; set; }
    public string? SiteName { get; set; }
}

public interface ITrackingRepository
{
    Task<DutySession?> GetOpenSessionAsync(int userId);
    Task StartDutyAsync(int userId, DateTime nowUtc, IDbTransaction tx);
    Task EndDutyAsync(int userId, DateTime nowUtc, string reason, IDbTransaction tx);
    /// <summary>Ends every open session (end of the working day). Returns how many people were taken off duty.</summary>
    Task<int> EndAllDutyAsync(DateTime nowUtc, string reason);
    Task<bool> HasJobOnDateAsync(int userId, DateOnly date);
    Task<int?> GetStartedJobIdAsync(int userId);
    /// <summary>Inserts points; duplicates (same user + recorded_at) are skipped. Returns rows inserted.</summary>
    Task<int> InsertPingsAsync(int userId, int? jobId, IReadOnlyList<LocationPingRequest> pings, DateTime receivedUtc);
    Task<IReadOnlyList<PositionRow>> GetCurrentPositionsAsync(DateTime sinceUtc);
    Task<IReadOnlyList<TrailPointDto>> GetTrailAsync(int userId, DateTime fromUtc, DateTime toUtc);
    /// <summary>Deletes points recorded before the cutoff, in batches. Returns rows deleted.</summary>
    Task<int> PurgePingsAsync(DateTime cutoffUtc);
}
