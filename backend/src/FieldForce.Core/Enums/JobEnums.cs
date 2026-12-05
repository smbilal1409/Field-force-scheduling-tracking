namespace FieldForce.Core.Enums;

/// <summary>Matches the MySQL ENUM in jobs.status. See StateMachine/JobStateMachine.cs for the allowed moves.</summary>
public enum JobStatus
{
    Created,
    Assigned,
    Started,
    Completed,
    Failed,
}

public enum JobPriority
{
    Low,
    Normal,
    High,
    Urgent,
}

/// <summary>Things a user can do to a job's status. Each is checked against the state machine.</summary>
public enum JobAction
{
    Assign,
    Unassign,
    Start,
    Complete,
    Fail,
}
