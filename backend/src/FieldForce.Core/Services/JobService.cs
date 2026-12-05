using FieldForce.Core.Dtos;
using FieldForce.Core.Entities;
using FieldForce.Core.Enums;
using FieldForce.Core.Exceptions;
using FieldForce.Core.Interfaces;
using FieldForce.Core.StateMachine;
using FieldForce.Core.Validators;
using FluentValidation;

namespace FieldForce.Core.Services;

/// <summary>
/// All job rules live here.
///
/// Every change runs in ONE transaction that
///   1. locks the job row (SELECT … FOR UPDATE),
///   2. checks the caller's rights, the row version (office edits) and the state machine,
///   3. updates the job (row_version + 1) and appends a job_status_history row,
///   4. commits – or rolls everything back if any step fails.
///
/// "Two planners, one job": office changes carry the rowVersion the planner loaded. If someone
/// else saved in between, the versions differ and we answer 409 concurrency_conflict with the
/// current job, instead of silently overwriting the other planner's change.
/// </summary>
public sealed class JobService(
    IJobRepository jobs,
    IJobHistoryRepository history,
    ISiteRepository sites,
    IUserRepository users,
    ITransactionRunner transactions,
    ICurrentUser currentUser,
    ICompanyClock clock,
    IValidator<CreateJobRequest> createValidator,
    IValidator<UpdateJobRequest> updateValidator)
{
    // ------------------------------------------------------------------ queries

    public async Task<PagedResult<JobDto>> ListAsync(JobQuery query)
    {
        var q = query with
        {
            Page = Math.Max(1, query.Page),
            PageSize = Math.Clamp(query.PageSize, 1, 500), // a week view can need a few hundred jobs
            Search = string.IsNullOrWhiteSpace(query.Search) ? null : query.Search.Trim(),
        };
        if (q.From is not null && q.To is not null && q.To < q.From)
            throw new DomainValidationException("to", "The end date must be on or after the start date.");

        var page = await jobs.ListAsync(q, clock.Today, clock.NowTime);
        return new PagedResult<JobDto>(page.Items.Select(ToDto).ToList(), page.Total, page.Page, page.PageSize);
    }

    /// <summary>Office users see any job; field staff only jobs assigned to them (others look like 404).</summary>
    public async Task<JobDto> GetAsync(int id) => ToDto(await LoadVisibleAsync(id));

    public async Task<IReadOnlyList<JobHistoryDto>> GetHistoryAsync(int id)
    {
        await LoadVisibleAsync(id);
        return (await history.ListAsync(id)).Select(JobHistoryDto.From).ToList();
    }

    /// <summary>The field app's list: my jobs for a day (default today), in the order to do them.</summary>
    public async Task<IReadOnlyList<JobDto>> ListMineAsync(DateOnly? date) =>
        (await jobs.ListForStaffAsync(currentUser.Id, date ?? clock.Today)).Select(ToDto).ToList();

    // ------------------------------------------------------------------ planner actions

    public async Task<JobDto> CreateAsync(CreateJobRequest request)
    {
        await createValidator.ValidateOrThrowAsync(request);
        await EnsureSiteUsableAsync(request.SiteId!.Value);
        if (request.AssignedUserId is not null) await EnsureAssignableAsync(request.AssignedUserId.Value);

        var id = await transactions.RunAsync(async tx =>
        {
            var job = new Job
            {
                Title = request.Title!.Trim(),
                Description = Clean(request.Description),
                SiteId = request.SiteId.Value,
                ScheduledDate = request.ScheduledDate!.Value,
                WindowStart = request.WindowStart!.Value,
                WindowEnd = request.WindowEnd!.Value,
                Priority = request.Priority!.Value,
                Status = JobStatus.Created,
                CreatedBy = currentUser.Id,
            };
            job.Id = await jobs.InsertAsync(job, tx);
            await AddHistory(job.Id, null, JobStatus.Created, null, null, tx);

            if (request.AssignedUserId is not null)
            {
                job.RowVersion = 1;
                await ApplyAsync(job, JobAction.Assign, tx, j => j.AssignedUserId = request.AssignedUserId);
            }
            return job.Id;
        });
        return await GetAsync(id);
    }

    public async Task<JobDto> UpdateAsync(int id, UpdateJobRequest request)
    {
        await updateValidator.ValidateOrThrowAsync(request);

        await transactions.RunAsync(async tx =>
        {
            var job = await LockAsync(id, tx);
            EnsureVersion(job, request.RowVersion);
            if (!JobStateMachine.IsEditable(job.Status))
                throw new ConflictException("invalid_transition", "Work on this job has already started or finished, so its details can no longer be changed.", ToDto(job));
            if (job.SiteId != request.SiteId) await EnsureSiteUsableAsync(request.SiteId!.Value);

            job.Title = request.Title!.Trim();
            job.Description = Clean(request.Description);
            job.SiteId = request.SiteId!.Value;
            job.ScheduledDate = request.ScheduledDate!.Value;
            job.WindowStart = request.WindowStart!.Value;
            job.WindowEnd = request.WindowEnd!.Value;
            job.Priority = request.Priority!.Value;

            if (!await jobs.UpdateDetailsAsync(job, job.RowVersion, tx)) throw Stale(job);
            return true;
        });
        return await GetAsync(id);
    }

    public async Task<JobDto> AssignAsync(int id, AssignJobRequest request)
    {
        await EnsureAssignableAsync(request.UserId);
        await transactions.RunAsync(async tx =>
        {
            var job = await LockAsync(id, tx);
            EnsureVersion(job, request.RowVersion);
            if (job.Status == JobStatus.Assigned && job.AssignedUserId == request.UserId)
                return true; // already assigned to this person – nothing to do
            await ApplyAsync(job, JobAction.Assign, tx, j => j.AssignedUserId = request.UserId);
            return true;
        });
        return await GetAsync(id);
    }

    public async Task<JobDto> UnassignAsync(int id, UnassignJobRequest request)
    {
        await transactions.RunAsync(async tx =>
        {
            var job = await LockAsync(id, tx);
            EnsureVersion(job, request.RowVersion);
            await ApplyAsync(job, JobAction.Unassign, tx, j => j.AssignedUserId = null);
            return true;
        });
        return await GetAsync(id);
    }

    public async Task DeleteAsync(int id, int rowVersion)
    {
        await transactions.RunAsync(async tx =>
        {
            var job = await LockAsync(id, tx);
            EnsureVersion(job, rowVersion);
            if (!JobStateMachine.IsEditable(job.Status))
                throw new ConflictException("invalid_transition", "Only jobs that have not started can be deleted. Started and finished jobs are kept as history.", ToDto(job));
            if (!await jobs.DeleteAsync(id, rowVersion, tx)) throw Stale(job);
            return true;
        });
    }

    // ------------------------------------------------------------------ field actions (assigned staff only)

    public Task<JobDto> StartAsync(int id, JobStatusRequest request) =>
        FieldActionAsync(id, JobAction.Start, request, (j, now) => j.StartedAt = now);

    public Task<JobDto> CompleteAsync(int id, JobStatusRequest request) =>
        FieldActionAsync(id, JobAction.Complete, request, (j, now) =>
        {
            if (!j.HasReport)
                throw new ConflictException("report_required", "Submit the job report (notes, photo and customer signature) before completing the job.", ToDto(j));
            j.CompletedAt = now;
        });

    public Task<JobDto> FailAsync(int id, JobStatusRequest request)
    {
        var reason = request.Reason?.Trim();
        if (string.IsNullOrEmpty(reason))
            throw new DomainValidationException("reason", "Please say why the job could not be done.");
        if (reason.Length > 500)
            throw new DomainValidationException("reason", "The reason must be 500 characters or fewer.");

        return FieldActionAsync(id, JobAction.Fail, request with { Reason = reason }, (j, now) =>
        {
            j.FailureReason = reason;
            j.CompletedAt = now;
        });
    }

    private async Task<JobDto> FieldActionAsync(int id, JobAction action, JobStatusRequest request, Action<Job, DateTime> change)
    {
        var requestId = request.ClientRequestId;

        // Offline retry: the phone may send the same action twice (e.g. the first reply was lost).
        // If we already applied this exact request, just return the job as it is now.
        if (requestId is not null && await history.FindByClientRequestAsync(requestId.Value) is { } done && done.JobId == id)
            return await GetAsync(id);

        try
        {
            await transactions.RunAsync(async tx =>
            {
                var job = await LockAsync(id, tx);
                if (job.AssignedUserId != currentUser.Id)
                    throw new ForbiddenException("This job is not assigned to you.");
                // A duplicate of this request may have committed while we waited for the row lock:
                // check again now that we hold the lock (READ COMMITTED sees the other commit).
                if (requestId is not null && await history.FindByClientRequestAsync(requestId.Value) is not null)
                    return true;
                await ApplyAsync(job, action, tx, j => change(j, clock.UtcNow), request.Reason, requestId);
                return true;
            });
        }
        catch (DuplicateClientRequestException)
        {
            // two copies of the same retry arrived together; the other one won – same result
        }
        return await GetAsync(id);
    }

    // ------------------------------------------------------------------ helpers

    /// <summary>State machine check → change → save (row_version + 1) → history row. Caller owns the transaction.</summary>
    private async Task ApplyAsync(Job job, JobAction action, System.Data.IDbTransaction tx, Action<Job> change,
        string? reason = null, Guid? clientRequestId = null)
    {
        var from = job.Status;
        var to = JobStateMachine.Next(from, action); // throws 409 invalid_transition
        change(job);
        job.Status = to;
        if (!await jobs.UpdateStatusAsync(job, job.RowVersion, tx)) throw Stale(job);
        job.RowVersion++;
        await AddHistory(job.Id, from, to, reason, clientRequestId, tx);
    }

    private Task AddHistory(int jobId, JobStatus? from, JobStatus to, string? reason, Guid? clientRequestId, System.Data.IDbTransaction tx) =>
        history.InsertAsync(new JobStatusHistory
        {
            JobId = jobId, OldStatus = from, NewStatus = to, ChangedBy = currentUser.Id,
            ChangedAt = clock.UtcNow, Reason = reason, ClientRequestId = clientRequestId,
        }, tx);

    private async Task<Job> LockAsync(int id, System.Data.IDbTransaction tx) =>
        await jobs.GetForUpdateAsync(id, tx) ?? throw new NotFoundException("Job", id);

    private void EnsureVersion(Job job, int expected)
    {
        if (job.RowVersion != expected) throw Stale(job);
    }

    private ConflictException Stale(Job current) => new("concurrency_conflict",
        current.AssignedUserName is null
            ? "Someone else changed this job while you were editing it. Reload it and try again."
            : $"Someone else changed this job while you were editing it (it is now {current.Status.ToString().ToLowerInvariant()}, assigned to {current.AssignedUserName}). Reload it and try again.",
        ToDto(current));

    private async Task<Job> LoadVisibleAsync(int id)
    {
        var job = await jobs.GetByIdAsync(id) ?? throw new NotFoundException("Job", id);
        if (currentUser.Role == UserRole.FieldStaff && job.AssignedUserId != currentUser.Id)
            throw new NotFoundException("Job", id);
        return job;
    }

    private async Task EnsureSiteUsableAsync(int siteId)
    {
        var site = await sites.GetByIdAsync(siteId);
        if (site is null) throw new DomainValidationException("siteId", "That site does not exist.");
        if (!site.IsActive) throw new DomainValidationException("siteId", "That site is deactivated. Choose another site or reactivate it.");
    }

    private async Task EnsureAssignableAsync(int userId)
    {
        var user = await users.GetByIdAsync(userId);
        if (user is null || user.Role != UserRole.FieldStaff)
            throw new DomainValidationException("userId", "Jobs can only be assigned to field staff.");
        if (!user.IsActive)
            throw new DomainValidationException("userId", $"{user.FullName} is deactivated and cannot be given jobs.");
    }

    private JobDto ToDto(Job j) => JobDto.From(j, IsOverdue(j));

    /// <summary>Not finished and its time window has already ended (company time).</summary>
    private bool IsOverdue(Job j) =>
        !JobStateMachine.IsFinished(j.Status) &&
        (j.ScheduledDate < clock.Today || (j.ScheduledDate == clock.Today && j.WindowEnd < clock.NowTime));

    private static string? Clean(string? v) => string.IsNullOrWhiteSpace(v) ? null : v.Trim();
}
