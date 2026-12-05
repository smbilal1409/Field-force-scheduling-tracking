using FieldForce.Core.Enums;
using FieldForce.Core.Exceptions;
using FieldForce.Core.StateMachine;

namespace FieldForce.Tests;

public class JobStateMachineTests
{
    // Every allowed move in the brief's flow
    [Theory]
    [InlineData(JobStatus.Created, JobAction.Assign, JobStatus.Assigned)]
    [InlineData(JobStatus.Assigned, JobAction.Assign, JobStatus.Assigned)]
    [InlineData(JobStatus.Assigned, JobAction.Unassign, JobStatus.Created)]
    [InlineData(JobStatus.Assigned, JobAction.Start, JobStatus.Started)]
    [InlineData(JobStatus.Assigned, JobAction.Fail, JobStatus.Failed)]
    [InlineData(JobStatus.Started, JobAction.Complete, JobStatus.Completed)]
    [InlineData(JobStatus.Started, JobAction.Fail, JobStatus.Failed)]
    public void Next_AllowedTransition_ReturnsNewStatus(JobStatus from, JobAction action, JobStatus expected) =>
        Assert.Equal(expected, JobStateMachine.Next(from, action));

    // Everything else is refused – checked exhaustively over all status × action pairs
    public static TheoryData<JobStatus, JobAction> ForbiddenPairs()
    {
        var data = new TheoryData<JobStatus, JobAction>();
        foreach (var s in Enum.GetValues<JobStatus>())
        foreach (var a in Enum.GetValues<JobAction>())
            if (!JobStateMachine.CanApply(s, a)) data.Add(s, a);
        return data;
    }

    [Theory]
    [MemberData(nameof(ForbiddenPairs))]
    public void Next_ForbiddenTransition_Throws409InvalidTransition(JobStatus from, JobAction action)
    {
        var ex = Assert.Throws<ConflictException>(() => JobStateMachine.Next(from, action));
        Assert.Equal("invalid_transition", ex.Code);
    }

    [Fact]
    public void CompletedJob_CannotBeStarted_WithClearMessage()
    {
        var ex = Assert.Throws<ConflictException>(() => JobStateMachine.Next(JobStatus.Completed, JobAction.Start));
        Assert.Equal("This job is already completed, so it cannot be started.", ex.Message);
    }

    [Theory]
    [InlineData(JobStatus.Completed)]
    [InlineData(JobStatus.Failed)]
    public void FinishedStatuses_HaveNoNextActions(JobStatus status) => Assert.Empty(JobStateMachine.AllowedActions(status));

    [Fact]
    public void ExactlySevenTransitionsExist() =>
        Assert.Equal(7, Enum.GetValues<JobStatus>().Sum(s => JobStateMachine.AllowedActions(s).Count));
}
