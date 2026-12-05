using FieldForce.Core.Dtos;
using FieldForce.Core.Entities;
using FieldForce.Core.Enums;
using FieldForce.Core.Exceptions;
using FieldForce.Core.Services;
using FieldForce.Core.Validators;
using FieldForce.Tests.Fakes;

namespace FieldForce.Tests;

public class JobServiceTests
{
    private static readonly DateOnly Today = new(2026, 12, 7);
    private readonly InMemoryJobRepository _jobs = new();
    private readonly InMemoryHistoryRepository _history = new();
    private readonly InMemorySiteRepository _sites = new();
    private readonly InMemoryUserRepository _users;
    private readonly SwitchableCurrentUser _me = new(2, UserRole.Planner);
    private readonly FakeClock _clock = new(Today, new TimeOnly(12, 0));
    private readonly JobService _service;

    public JobServiceTests()
    {
        _users = new InMemoryUserRepository(
            new User { Id = 2, FullName = "Planner", Role = UserRole.Planner, IsActive = true },
            new User { Id = 4, FullName = "Usman", Role = UserRole.FieldStaff, IsActive = true },
            new User { Id = 5, FullName = "Zainab", Role = UserRole.FieldStaff, IsActive = true },
            new User { Id = 9, FullName = "Kamran", Role = UserRole.FieldStaff, IsActive = false });
        _sites.Sites.Add(new Site { Id = 1, Name = "Tower A", IsActive = true });
        _sites.Sites.Add(new Site { Id = 2, Name = "Closed", IsActive = false });
        _service = new JobService(_jobs, _history, _sites, _users, new FakeTransactions(), _me, _clock,
            new CreateJobValidator(), new UpdateJobValidator());
    }

    private static CreateJobRequest NewJob(int? assignee = null, int site = 1, string start = "09:00", string end = "11:00") =>
        new("Lift inspection", null, site, Today, TimeOnly.Parse(start), TimeOnly.Parse(end), JobPriority.Normal, assignee);

    private void As(int id, UserRole role) { _me.Id = id; _me.Role = role; }

    // ---------- create & validation

    [Fact]
    public async Task Create_Unassigned_IsCreatedWithOneHistoryRow()
    {
        var job = await _service.CreateAsync(NewJob());

        Assert.Equal(JobStatus.Created, job.Status);
        Assert.Single(_history.Rows);
        Assert.Null(_history.Rows[0].OldStatus);
    }

    [Fact]
    public async Task Create_WithAssignee_IsAssignedWithTwoHistoryRows()
    {
        var job = await _service.CreateAsync(NewJob(assignee: 4));

        Assert.Equal(JobStatus.Assigned, job.Status);
        Assert.Equal([JobStatus.Created, JobStatus.Assigned], _history.Rows.Select(h => h.NewStatus));
    }

    [Fact]
    public async Task Create_EndBeforeStart_ReturnsWindowEndError()
    {
        var ex = await Assert.ThrowsAsync<DomainValidationException>(() => _service.CreateAsync(NewJob(start: "11:00", end: "10:00")));
        Assert.Contains("windowEnd", ex.Errors.Keys);
    }

    [Fact]
    public async Task Create_InactiveSite_ReturnsSiteError()
    {
        var ex = await Assert.ThrowsAsync<DomainValidationException>(() => _service.CreateAsync(NewJob(site: 2)));
        Assert.Contains("siteId", ex.Errors.Keys);
    }

    [Theory]
    [InlineData(2)] // a planner, not field staff
    [InlineData(9)] // deactivated
    [InlineData(99)] // does not exist
    public async Task Assign_ToSomeoneWhoCannotWork_ReturnsUserError(int userId)
    {
        var job = await _service.CreateAsync(NewJob());
        var ex = await Assert.ThrowsAsync<DomainValidationException>(() => _service.AssignAsync(job.Id, new AssignJobRequest(userId, job.RowVersion)));
        Assert.Contains("userId", ex.Errors.Keys);
    }

    // ---------- two planners, one job

    [Fact]
    public async Task Assign_WithStaleRowVersion_Is409ConcurrencyConflictWithCurrentJob()
    {
        var loaded = await _service.CreateAsync(NewJob());                  // both planners load version 1
        await _service.AssignAsync(loaded.Id, new AssignJobRequest(4, loaded.RowVersion)); // planner A saves first

        var ex = await Assert.ThrowsAsync<ConflictException>(() =>       // planner B still has version 1
            _service.AssignAsync(loaded.Id, new AssignJobRequest(5, loaded.RowVersion)));

        Assert.Equal("concurrency_conflict", ex.Code);
        var current = Assert.IsType<JobDto>(ex.Current);
        Assert.Equal(4, current.AssignedUserId);                          // A's change was NOT overwritten
    }

    [Fact]
    public async Task Update_WithStaleRowVersion_Is409()
    {
        var job = await _service.CreateAsync(NewJob());
        await _service.AssignAsync(job.Id, new AssignJobRequest(4, job.RowVersion));

        var ex = await Assert.ThrowsAsync<ConflictException>(() => _service.UpdateAsync(job.Id,
            new UpdateJobRequest("New title", null, 1, Today, new(9, 0), new(10, 0), JobPriority.High, job.RowVersion)));
        Assert.Equal("concurrency_conflict", ex.Code);
    }

    // ---------- field actions

    [Fact]
    public async Task Start_ByAssignedStaff_StartsAndRecordsWhoAndWhen()
    {
        var job = await _service.CreateAsync(NewJob(assignee: 4));
        As(4, UserRole.FieldStaff);

        var started = await _service.StartAsync(job.Id, new JobStatusRequest(Guid.NewGuid(), null));

        Assert.Equal(JobStatus.Started, started.Status);
        Assert.NotNull(started.StartedAt);
        Assert.Equal(4, _history.Rows.Last().ChangedBy);
    }

    [Fact]
    public async Task Start_BySomeoneElse_IsForbidden()
    {
        var job = await _service.CreateAsync(NewJob(assignee: 4));
        As(5, UserRole.FieldStaff);

        await Assert.ThrowsAsync<ForbiddenException>(() => _service.StartAsync(job.Id, new JobStatusRequest(null, null)));
    }

    [Fact]
    public async Task Start_SameClientRequestTwice_AppliesOnce()
    {
        var job = await _service.CreateAsync(NewJob(assignee: 4));
        As(4, UserRole.FieldStaff);
        var requestId = Guid.NewGuid();

        await _service.StartAsync(job.Id, new JobStatusRequest(requestId, null));
        var again = await _service.StartAsync(job.Id, new JobStatusRequest(requestId, null)); // offline retry

        Assert.Equal(JobStatus.Started, again.Status);
        Assert.Single(_history.Rows, h => h.NewStatus == JobStatus.Started);
    }

    [Fact]
    public async Task Complete_WithoutReport_Is409ReportRequired()
    {
        var job = await _service.CreateAsync(NewJob(assignee: 4));
        As(4, UserRole.FieldStaff);
        await _service.StartAsync(job.Id, new JobStatusRequest(null, null));

        var ex = await Assert.ThrowsAsync<ConflictException>(() => _service.CompleteAsync(job.Id, new JobStatusRequest(null, null)));
        Assert.Equal("report_required", ex.Code);
    }

    [Fact]
    public async Task Complete_WithReport_ThenStartAgain_Is409InvalidTransition()
    {
        var job = await _service.CreateAsync(NewJob(assignee: 4));
        As(4, UserRole.FieldStaff);
        await _service.StartAsync(job.Id, new JobStatusRequest(null, null));
        _jobs.Rows.Single().HasReport = true; // report submitted (M08)

        var done = await _service.CompleteAsync(job.Id, new JobStatusRequest(null, null));
        var ex = await Assert.ThrowsAsync<ConflictException>(() => _service.StartAsync(job.Id, new JobStatusRequest(null, null)));

        Assert.Equal(JobStatus.Completed, done.Status);
        Assert.Equal("invalid_transition", ex.Code);
    }

    [Fact]
    public async Task Fail_WithoutReason_ReturnsReasonError()
    {
        var job = await _service.CreateAsync(NewJob(assignee: 4));
        As(4, UserRole.FieldStaff);

        var ex = await Assert.ThrowsAsync<DomainValidationException>(() => _service.FailAsync(job.Id, new JobStatusRequest(null, "  ")));
        Assert.Contains("reason", ex.Errors.Keys);
    }

    [Fact]
    public async Task Fail_WithReason_StoresReasonOnJobAndHistory()
    {
        var job = await _service.CreateAsync(NewJob(assignee: 4));
        As(4, UserRole.FieldStaff);

        var failed = await _service.FailAsync(job.Id, new JobStatusRequest(null, "Site locked"));

        Assert.Equal(JobStatus.Failed, failed.Status);
        Assert.Equal("Site locked", failed.FailureReason);
        Assert.Equal("Site locked", _history.Rows.Last().Reason);
    }

    // ---------- visibility, editing, overdue

    [Fact]
    public async Task Get_FieldStaffAskingForSomeoneElsesJob_LooksLikeNotFound()
    {
        var job = await _service.CreateAsync(NewJob(assignee: 4));
        As(5, UserRole.FieldStaff);

        await Assert.ThrowsAsync<NotFoundException>(() => _service.GetAsync(job.Id));
    }

    [Fact]
    public async Task Delete_StartedJob_Is409()
    {
        var job = await _service.CreateAsync(NewJob(assignee: 4));
        As(4, UserRole.FieldStaff);
        var started = await _service.StartAsync(job.Id, new JobStatusRequest(null, null));
        As(2, UserRole.Planner);

        var ex = await Assert.ThrowsAsync<ConflictException>(() => _service.DeleteAsync(job.Id, started.RowVersion));
        Assert.Equal("invalid_transition", ex.Code);
    }

    [Fact]
    public async Task IsOverdue_WhenWindowEndedAndNotFinished()
    {
        var job = await _service.CreateAsync(NewJob(assignee: 4, start: "08:00", end: "10:00"));

        _clock.NowTime = new TimeOnly(9, 0);
        Assert.False((await _service.GetAsync(job.Id)).IsOverdue);
        _clock.NowTime = new TimeOnly(10, 30);
        Assert.True((await _service.GetAsync(job.Id)).IsOverdue);
    }
}
