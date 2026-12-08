using FieldForce.Core.Dtos;

namespace FieldForce.Core.Interfaces;

public interface IDashboardRepository
{
    /// <summary>
    /// Headline numbers, per-staff progress, the most urgent overdue and unassigned jobs, and record counts
    /// for one day, in one round trip.
    /// </summary>
    Task<DashboardData> GetAsync(DateOnly date, DateOnly today, TimeOnly nowTime);
}

public sealed record DashboardData(
    DashboardCounts Counts,
    IReadOnlyList<StaffProgressDto> Staff,
    IReadOnlyList<OverdueJobDto> Overdue,
    IReadOnlyList<UnassignedJobDto> Unassigned,
    RecordCountsDto Records);
