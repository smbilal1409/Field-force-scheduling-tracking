using FieldForce.Core.Enums;

namespace FieldForce.Core.Entities;

/// <summary>Row of the jobs table plus display fields joined from sites, customers and users.</summary>
public sealed class Job
{
    public int Id { get; set; }
    public string Title { get; set; } = "";
    public string? Description { get; set; }
    public int SiteId { get; set; }
    public DateOnly ScheduledDate { get; set; }
    public TimeOnly WindowStart { get; set; }
    public TimeOnly WindowEnd { get; set; }
    public JobPriority Priority { get; set; }
    public int? AssignedUserId { get; set; }
    public JobStatus Status { get; set; }
    public string? FailureReason { get; set; }
    public DateTime? StartedAt { get; set; }
    public DateTime? CompletedAt { get; set; }
    public int CreatedBy { get; set; }
    public int RowVersion { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }

    // ---- joined, read-only ----
    public string SiteName { get; set; } = "";
    public string SiteAddress { get; set; } = "";
    public string SiteCity { get; set; } = "";
    public decimal SiteLatitude { get; set; }
    public decimal SiteLongitude { get; set; }
    public string? SiteAccessNotes { get; set; }
    public int CustomerId { get; set; }
    public string CustomerName { get; set; } = "";
    public string? ContactName { get; set; }
    public string? ContactPhone { get; set; }
    public string? AssignedUserName { get; set; }
    public bool HasReport { get; set; }
}

public sealed class JobStatusHistory
{
    public int Id { get; set; }
    public int JobId { get; set; }
    public JobStatus? OldStatus { get; set; }
    public JobStatus NewStatus { get; set; }
    public int ChangedBy { get; set; }
    public DateTime ChangedAt { get; set; }
    public string? Reason { get; set; }
    public Guid? ClientRequestId { get; set; }   // CHAR(36); MySqlConnector maps it to Guid
    public string ChangedByName { get; set; } = ""; // joined
}
