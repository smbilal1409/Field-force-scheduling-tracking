using FieldForce.Core.Dtos;
using FieldForce.Core.Enums;
using FieldForce.Core.Exceptions;
using FieldForce.Core.Interfaces;

namespace FieldForce.Core.Services;

/// <summary>
/// Duty and location tracking – and the privacy rules that limit it. "A system that follows staff off
/// duty is a system with a problem", so the SERVER enforces these (the phone is never trusted):
///
///  1. Location is accepted only while the person is ON DUTY. Off duty → 403, and the phone stops.
///  2. Points recorded before the current duty session started are rejected (no back-filling).
///  3. Going on duty is allowed only on work days within work hours – or on a day the person actually
///     has a job (e.g. a scheduled Sunday job). No job and not a work day → no tracking at the weekend.
///  4. Everyone is taken off duty automatically at the end of the working day (DutyAutoCloseService).
///  5. Office users see only CURRENT positions of on-duty staff, and trails for today only.
///  6. Raw points are deleted after RetentionDays (PingRetentionService); duty sessions stay as an audit.
/// </summary>
public sealed class TrackingService(
    ITrackingRepository tracking,
    IUserRepository users,
    ITransactionRunner transactions,
    ICurrentUser currentUser,
    ICompanyClock clock,
    TrackingOptions options)
{
    public const int MaxBatch = 100;

    // ------------------------------------------------------------------ duty (field staff)

    public async Task<DutyStatusDto> GetDutyAsync()
    {
        var session = await tracking.GetOpenSessionAsync(currentUser.Id);
        var (allowed, reason) = await CanGoOnDutyAsync(currentUser.Id);
        return new DutyStatusDto(session is not null, session?.StartedAt, allowed, reason, options.WorkStart, options.WorkEnd);
    }

    public async Task<DutyStatusDto> SetDutyAsync(bool onDuty)
    {
        var open = await tracking.GetOpenSessionAsync(currentUser.Id);
        if (onDuty && open is null)
        {
            var (allowed, reason) = await CanGoOnDutyAsync(currentUser.Id);
            if (!allowed) throw new ConflictException("outside_work_hours", reason!);
            await transactions.RunAsync(async tx => { await tracking.StartDutyAsync(currentUser.Id, clock.UtcNow, tx); return true; });
        }
        else if (!onDuty && open is not null)
        {
            await transactions.RunAsync(async tx => { await tracking.EndDutyAsync(currentUser.Id, clock.UtcNow, "Manual", tx); return true; });
        }
        return await GetDutyAsync();
    }

    private async Task<(bool Allowed, string? Reason)> CanGoOnDutyAsync(int userId)
    {
        var now = clock.NowTime;
        var isWorkDay = options.WorkDays.Contains(clock.Today.DayOfWeek);
        var inHours = now >= options.WorkStart && now < options.WorkEnd;
        if (isWorkDay && inHours) return (true, null);
        // a job scheduled for today (e.g. a Sunday call-out) still allows duty – inside the time limits
        if (inHours && await tracking.HasJobOnDateAsync(userId, clock.Today)) return (true, null);
        return (false, !inHours
            ? $"You can go on duty between {options.WorkStart:HH\\:mm} and {options.WorkEnd:HH\\:mm}."
            : "Today is not a working day and you have no jobs today, so location sharing is off.");
    }

    // ------------------------------------------------------------------ location points (field staff)

    public async Task<PingBatchResult> RecordPingsAsync(PingBatchRequest request)
    {
        var pings = request.Pings ?? [];
        if (pings.Count == 0) return new PingBatchResult(0, 0);
        if (pings.Count > MaxBatch) throw new DomainValidationException("pings", $"Send at most {MaxBatch} points at once.");

        var session = await tracking.GetOpenSessionAsync(currentUser.Id)
            ?? throw new ForbiddenException("You are off duty, so your location is not recorded."); // the phone stops sending

        var now = clock.UtcNow;
        var valid = pings
            // times from the phone are UTC ("…Z"); a time without a zone is treated as UTC too – never as the server's local time
            .Select(p => p with { RecordedAt = p.RecordedAt.Kind == DateTimeKind.Local ? p.RecordedAt.ToUniversalTime() : DateTime.SpecifyKind(p.RecordedAt, DateTimeKind.Utc) })
            .Where(p => p.Latitude is >= -90 and <= 90 && p.Longitude is >= -180 and <= 180)
            .Where(p => p.AccuracyM is null or >= 0)
            .Where(p => p.RecordedAt >= session.StartedAt.AddSeconds(-30)) // nothing from before going on duty
            .Where(p => p.RecordedAt <= now.AddMinutes(2))                // nothing from the future (bad phone clock)
            .Select(p => p with
            {
                Latitude = Math.Round(p.Latitude, 6),
                Longitude = Math.Round(p.Longitude, 6),
                AccuracyM = p.AccuracyM is null ? null : Math.Round(Math.Min(p.AccuracyM.Value, 99999m), 1),
                RecordedAt = new DateTime(p.RecordedAt.Ticks - p.RecordedAt.Ticks % TimeSpan.TicksPerMillisecond, DateTimeKind.Utc),
            })
            .ToList();

        var jobId = await tracking.GetStartedJobIdAsync(currentUser.Id);
        var inserted = valid.Count == 0 ? 0 : await tracking.InsertPingsAsync(currentUser.Id, jobId, valid, now);
        return new PingBatchResult(inserted, pings.Count - inserted);
    }

    // ------------------------------------------------------------------ office views

    /// <summary>Latest known position of everyone on duty right now (and the job they are on).</summary>
    public async Task<IReadOnlyList<CurrentPositionDto>> GetCurrentPositionsAsync()
    {
        var rows = await tracking.GetCurrentPositionsAsync(clock.TodayStartUtc);
        var staleBefore = clock.UtcNow.AddMinutes(-options.StaleAfterMinutes);
        return rows.Select(r => new CurrentPositionDto(
            r.UserId, r.FullName, r.Latitude, r.Longitude, r.AccuracyM, r.RecordedAt, r.OnDutySince,
            r.JobId, r.JobTitle, r.JobStatus is null ? null : Enum.Parse<JobStatus>(r.JobStatus), r.SiteName,
            IsStale: r.RecordedAt is null || r.RecordedAt < staleBefore)).ToList();
    }

    /// <summary>Today's route of one worker. Office only, and today only – older history is not exposed.</summary>
    public async Task<IReadOnlyList<TrailPointDto>> GetTodayTrailAsync(int userId)
    {
        var user = await users.GetByIdAsync(userId);
        if (user is null || user.Role != UserRole.FieldStaff) throw new NotFoundException("Field staff member", userId);
        return await tracking.GetTrailAsync(userId, clock.TodayStartUtc, clock.UtcNow);
    }

    // ------------------------------------------------------------------ background jobs

    /// <summary>After working hours nobody stays on duty (and therefore nobody is tracked).</summary>
    public async Task<int> AutoEndDutyIfAfterHoursAsync()
    {
        var now = clock.NowTime;
        if (now >= options.WorkStart && now < options.WorkEnd) return 0;
        return await tracking.EndAllDutyAsync(clock.UtcNow, "AutoEndOfDay");
    }

    public Task<int> PurgeOldPingsAsync() => tracking.PurgePingsAsync(clock.UtcNow.AddDays(-options.RetentionDays));
}
