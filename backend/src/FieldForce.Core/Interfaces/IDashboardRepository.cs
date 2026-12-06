using FieldForce.Core.Dtos;

namespace FieldForce.Core.Interfaces;

public interface IDashboardRepository
{
    /// <summary>Headline numbers, per-staff progress and the most urgent overdue jobs for one day, in one round trip.</summary>
    Task<(DashboardCounts Counts, IReadOnlyList<StaffProgressDto> Staff, IReadOnlyList<OverdueJobDto> Overdue)> GetAsync(
        DateOnly date, DateOnly today, TimeOnly nowTime);
}
