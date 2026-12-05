using FieldForce.Core.Interfaces;
using Microsoft.Extensions.Configuration;

namespace FieldForce.Infrastructure.Time;

/// <summary>
/// Company local time from Company:TimeZone (IANA id, e.g. "Asia/Karachi"; env Company__TimeZone).
/// Job dates and time windows are local times, so "today" and "overdue" must use this, not UTC.
/// </summary>
public sealed class CompanyClock : ICompanyClock
{
    private readonly TimeProvider _time;
    private readonly TimeZoneInfo _zone;

    public CompanyClock(TimeProvider time, IConfiguration configuration)
    {
        _time = time;
        var id = configuration["Company:TimeZone"];
        _zone = string.IsNullOrWhiteSpace(id) ? TimeZoneInfo.Utc : TimeZoneInfo.FindSystemTimeZoneById(id);
    }

    public DateTime UtcNow => _time.GetUtcNow().UtcDateTime;
    private DateTime LocalNow => TimeZoneInfo.ConvertTimeFromUtc(UtcNow, _zone);
    public DateOnly Today => DateOnly.FromDateTime(LocalNow);
    public TimeOnly NowTime => TimeOnly.FromDateTime(LocalNow);
    public DateTime TodayStartUtc => TimeZoneInfo.ConvertTimeToUtc(DateTime.SpecifyKind(Today.ToDateTime(TimeOnly.MinValue), DateTimeKind.Unspecified), _zone);
}
