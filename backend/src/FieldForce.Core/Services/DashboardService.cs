using FieldForce.Core.Dtos;
using FieldForce.Core.Interfaces;

namespace FieldForce.Core.Services;

/// <summary>
/// Office dashboard. The brief requires the figures to be "computed on the server rather than by
/// downloading everything and counting it in Angular": one SQL round trip returns only the numbers.
/// </summary>
public sealed class DashboardService(IDashboardRepository dashboard, ICompanyClock clock)
{
    public async Task<DashboardSummaryDto> GetSummaryAsync(DateOnly? date)
    {
        var day = date ?? clock.Today;
        var d = await dashboard.GetAsync(day, clock.Today, clock.NowTime);
        var c = d.Counts;
        return new DashboardSummaryDto(day, c.TotalToday, c.CompletedToday, c.FailedToday, c.InProgress, c.Overdue,
            c.Unassigned, c.OnDuty, d.Staff, d.Overdue, d.Unassigned, d.Records);
    }
}
