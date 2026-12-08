namespace FieldForce.Core.Dtos;

/// <summary>Today's figures for the office dashboard – all counted by MySQL, not by downloading jobs into Angular.</summary>
public sealed record DashboardSummaryDto(
    DateOnly Date,
    int TotalToday,
    int CompletedToday,
    int FailedToday,
    int InProgress,
    int Overdue,
    int Unassigned,
    int OnDuty,
    IReadOnlyList<StaffProgressDto> Staff,
    IReadOnlyList<OverdueJobDto> OverdueJobs,
    IReadOnlyList<UnassignedJobDto> UnassignedJobs,
    RecordCountsDto Records);

// Classes (not positional records) because Dapper fills them by property: MySQL returns COUNT/SUM as
// BIGINT/DECIMAL, which Dapper converts for properties but not for constructor parameters.
public sealed class StaffProgressDto
{
    public int UserId { get; set; }
    public string FullName { get; set; } = "";
    public bool IsOnDuty { get; set; }
    public int Total { get; set; }
    public int Completed { get; set; }
    public int Failed { get; set; }
    public int InProgress { get; set; }
}

public sealed class OverdueJobDto
{
    public int Id { get; set; }
    public string Title { get; set; } = "";
    public DateOnly ScheduledDate { get; set; }
    public TimeOnly WindowEnd { get; set; }
    public string Status { get; set; } = "";
    public string? AssignedUserName { get; set; }
    public string SiteName { get; set; } = "";
}

/// <summary>A job that still has no field worker (status Created, today or later) – the "needs attention" list.</summary>
public sealed class UnassignedJobDto
{
    public int Id { get; set; }
    public string Title { get; set; } = "";
    public DateOnly ScheduledDate { get; set; }
    public TimeOnly WindowStart { get; set; }
    public string SiteName { get; set; } = "";
}

/// <summary>How many active records exist – shown on the administrator's dashboard.</summary>
public sealed class RecordCountsDto
{
    public int FieldStaff { get; set; }
    public int Customers { get; set; }
    public int Sites { get; set; }
}

public sealed class DashboardCounts
{
    public int TotalToday { get; set; }
    public int CompletedToday { get; set; }
    public int FailedToday { get; set; }
    public int InProgress { get; set; }
    public int Overdue { get; set; }
    public int Unassigned { get; set; }
    public int OnDuty { get; set; }
}
