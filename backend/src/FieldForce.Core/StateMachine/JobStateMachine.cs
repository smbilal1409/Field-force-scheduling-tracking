using FieldForce.Core.Enums;
using FieldForce.Core.Exceptions;

namespace FieldForce.Core.StateMachine;

/// <summary>
/// The job status flow from the brief, as one table:
///
///   Created ──assign──▶ Assigned ──start──▶ Started ──complete──▶ Completed
///      ▲                 │  ▲  │                │
///      └────unassign─────┘  └──┘ reassign       └──fail──▶ Failed
///                        └───────────fail────────────────▶ Failed
///
/// Completed and Failed are final. Every status change in the system goes through
/// <see cref="Next"/>, so a wrong request (e.g. "start" on a completed job) is refused with
/// 409 invalid_transition instead of corrupting the job.
/// </summary>
public static class JobStateMachine
{
    private static readonly Dictionary<(JobStatus From, JobAction Action), JobStatus> Transitions = new()
    {
        [(JobStatus.Created, JobAction.Assign)] = JobStatus.Assigned,
        [(JobStatus.Assigned, JobAction.Assign)] = JobStatus.Assigned,   // reassign to someone else
        [(JobStatus.Assigned, JobAction.Unassign)] = JobStatus.Created,
        [(JobStatus.Assigned, JobAction.Start)] = JobStatus.Started,
        [(JobStatus.Assigned, JobAction.Fail)] = JobStatus.Failed,       // e.g. could not get into the site
        [(JobStatus.Started, JobAction.Complete)] = JobStatus.Completed,
        [(JobStatus.Started, JobAction.Fail)] = JobStatus.Failed,
    };

    /// <summary>The status after <paramref name="action"/>, or a 409 ConflictException if the move is not allowed.</summary>
    public static JobStatus Next(JobStatus from, JobAction action) =>
        Transitions.TryGetValue((from, action), out var to)
            ? to
            : throw new ConflictException("invalid_transition", Explain(from, action));

    public static bool CanApply(JobStatus from, JobAction action) => Transitions.ContainsKey((from, action));

    /// <summary>What can be done next from this status – sent to the UI so it only shows valid buttons.</summary>
    public static IReadOnlyList<JobAction> AllowedActions(JobStatus from) =>
        Transitions.Keys.Where(k => k.From == from).Select(k => k.Action).ToList();

    /// <summary>Planners may edit or delete a job only before work has started.</summary>
    public static bool IsEditable(JobStatus status) => status is JobStatus.Created or JobStatus.Assigned;

    public static bool IsFinished(JobStatus status) => status is JobStatus.Completed or JobStatus.Failed;

    private static string Explain(JobStatus from, JobAction action) => (from, action) switch
    {
        (JobStatus.Completed, _) => $"This job is already completed, so it cannot be {Past(action)}.",
        (JobStatus.Failed, _) => $"This job was marked as failed, so it cannot be {Past(action)}.",
        (JobStatus.Created, JobAction.Start or JobAction.Fail) => "This job is not assigned to anyone yet.",
        (JobStatus.Created, JobAction.Unassign) => "This job is not assigned to anyone.",
        (_, JobAction.Complete) => "Only a started job can be completed. Start it first.",
        (JobStatus.Started, JobAction.Start) => "This job has already been started.",
        (JobStatus.Started, JobAction.Assign or JobAction.Unassign) => "Work on this job has already started, so it cannot be reassigned.",
        _ => $"A {from.ToString().ToLowerInvariant()} job cannot be {Past(action)}.",
    };

    private static string Past(JobAction a) => a switch
    {
        JobAction.Assign => "assigned",
        JobAction.Unassign => "unassigned",
        JobAction.Start => "started",
        JobAction.Complete => "completed",
        JobAction.Fail => "marked as failed",
        _ => a.ToString().ToLowerInvariant(),
    };
}
