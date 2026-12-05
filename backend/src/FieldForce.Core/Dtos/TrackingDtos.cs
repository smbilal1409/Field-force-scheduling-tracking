using FieldForce.Core.Enums;

namespace FieldForce.Core.Dtos;

/// <summary>Privacy settings for location tracking (config section "Tracking").</summary>
public sealed class TrackingOptions
{
    public const string SectionName = "Tracking";

    /// <summary>Raw location points older than this are deleted every night.</summary>
    public int RetentionDays { get; set; } = 30;
    /// <summary>Days on which staff may go on duty (company time). Sunday is off by default.</summary>
    public DayOfWeek[] WorkDays { get; set; } = [DayOfWeek.Monday, DayOfWeek.Tuesday, DayOfWeek.Wednesday, DayOfWeek.Thursday, DayOfWeek.Friday, DayOfWeek.Saturday];
    public TimeOnly WorkStart { get; set; } = new(7, 0);
    /// <summary>Everyone still on duty is taken off duty automatically at this time.</summary>
    public TimeOnly WorkEnd { get; set; } = new(20, 0);
    /// <summary>Office map greys out a marker when the last point is older than this.</summary>
    public int StaleAfterMinutes { get; set; } = 10;
}

public sealed record DutyStatusDto(bool IsOnDuty, DateTime? Since, bool CanGoOnDuty, string? Reason, TimeOnly WorkStart, TimeOnly WorkEnd);

public sealed record SetDutyRequest(bool OnDuty);

/// <summary>One GPS reading from the phone. RecordedAt is when the phone took it (it may be sent later from the offline queue).</summary>
public sealed record LocationPingRequest(decimal Latitude, decimal Longitude, decimal? AccuracyM, DateTime RecordedAt);

public sealed record PingBatchRequest(IReadOnlyList<LocationPingRequest> Pings);

public sealed record PingBatchResult(int Accepted, int Ignored);

/// <summary>Where an on-duty worker is now, for the office live map.</summary>
public sealed record CurrentPositionDto(
    int UserId, string FullName, decimal? Latitude, decimal? Longitude, decimal? AccuracyM, DateTime? RecordedAt,
    DateTime OnDutySince, int? JobId, string? JobTitle, JobStatus? JobStatus, string? SiteName, bool IsStale);

public sealed record TrailPointDto(decimal Latitude, decimal Longitude, DateTime RecordedAt);
