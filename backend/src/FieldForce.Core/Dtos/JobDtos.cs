using FieldForce.Core.Entities;
using FieldForce.Core.Enums;
using FieldForce.Core.StateMachine;

namespace FieldForce.Core.Dtos;

public sealed record JobSiteDto(int Id, string Name, string Address, string City, decimal Latitude, decimal Longitude,
    string? AccessNotes, int CustomerId, string CustomerName, string? ContactName, string? ContactPhone);

public sealed record JobDto(
    int Id, string Title, string? Description, DateOnly ScheduledDate, TimeOnly WindowStart, TimeOnly WindowEnd,
    JobPriority Priority, JobStatus Status, int? AssignedUserId, string? AssignedUserName, string? FailureReason,
    DateTime? StartedAt, DateTime? CompletedAt, bool HasReport, bool IsOverdue, int RowVersion,
    IReadOnlyList<JobAction> AllowedActions, JobSiteDto Site)
{
    public static JobDto From(Job j, bool isOverdue) => new(
        j.Id, j.Title, j.Description, j.ScheduledDate, j.WindowStart, j.WindowEnd, j.Priority, j.Status,
        j.AssignedUserId, j.AssignedUserName, j.FailureReason, j.StartedAt, j.CompletedAt, j.HasReport, isOverdue,
        j.RowVersion, JobStateMachine.AllowedActions(j.Status),
        new JobSiteDto(j.SiteId, j.SiteName, j.SiteAddress, j.SiteCity, j.SiteLatitude, j.SiteLongitude, j.SiteAccessNotes,
            j.CustomerId, j.CustomerName, j.ContactName, j.ContactPhone));
}

public sealed record JobHistoryDto(int Id, JobStatus? OldStatus, JobStatus NewStatus, int ChangedBy, string ChangedByName,
    DateTime ChangedAt, string? Reason)
{
    public static JobHistoryDto From(JobStatusHistory h) =>
        new(h.Id, h.OldStatus, h.NewStatus, h.ChangedBy, h.ChangedByName, h.ChangedAt, h.Reason);
}

/// <summary>Planner query: date range, statuses, staff, unassigned only, overdue only, free-text search.</summary>
public sealed record JobQuery(
    DateOnly? From = null, DateOnly? To = null, JobStatus[]? Status = null, int? AssignedUserId = null,
    bool? Unassigned = null, bool? Overdue = null, int? SiteId = null, string? Search = null, int Page = 1, int PageSize = 100);

public sealed record CreateJobRequest(string? Title, string? Description, int? SiteId, DateOnly? ScheduledDate,
    TimeOnly? WindowStart, TimeOnly? WindowEnd, JobPriority? Priority, int? AssignedUserId);

/// <summary>Edit job details. RowVersion is the version the planner loaded (optimistic concurrency).</summary>
public sealed record UpdateJobRequest(string? Title, string? Description, int? SiteId, DateOnly? ScheduledDate,
    TimeOnly? WindowStart, TimeOnly? WindowEnd, JobPriority? Priority, int RowVersion);

public sealed record AssignJobRequest(int UserId, int RowVersion);

public sealed record UnassignJobRequest(int RowVersion);

/// <summary>Start / complete / fail from the field app. ClientRequestId makes offline retries safe (idempotent).</summary>
public sealed record JobStatusRequest(Guid? ClientRequestId, string? Reason);
