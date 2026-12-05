using FieldForce.Core.Dtos;
using FieldForce.Core.Security;
using FieldForce.Core.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace FieldForce.Api.Controllers;

/// <summary>
/// Job endpoints for any logged-in user (reading a job and its history – the service lets field staff
/// see only their own jobs) and the field worker's status actions (start / complete / fail).
/// </summary>
[ApiController]
[Route("api/jobs")]
[Tags("Jobs")]
[Authorize]
public sealed class JobActionsController(JobService jobs) : ControllerBase
{
    /// <summary>One job. Field staff may read only jobs assigned to them.</summary>
    [HttpGet("{id:int}")]
    [ProducesResponseType<JobDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<JobDto>> Get(int id) => Ok(await jobs.GetAsync(id));

    /// <summary>The job's status trail, oldest first. It is append-only and never rewritten.</summary>
    [HttpGet("{id:int}/history")]
    [ProducesResponseType<IReadOnlyList<JobHistoryDto>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<JobHistoryDto>>> History(int id) => Ok(await jobs.GetHistoryAsync(id));

    /// <summary>Field staff: start work on my assigned job.</summary>
    [HttpPost("{id:int}/start")]
    [Authorize(Roles = Roles.FieldStaff)]
    [ProducesResponseType<JobDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<JobDto>> Start(int id, JobStatusRequest request) => Ok(await jobs.StartAsync(id, request));

    /// <summary>Field staff: complete my started job. The job report must have been submitted first.</summary>
    [HttpPost("{id:int}/complete")]
    [Authorize(Roles = Roles.FieldStaff)]
    [ProducesResponseType<JobDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<JobDto>> Complete(int id, JobStatusRequest request) => Ok(await jobs.CompleteAsync(id, request));

    /// <summary>Field staff: mark my assigned or started job as failed. A reason is required.</summary>
    [HttpPost("{id:int}/fail")]
    [Authorize(Roles = Roles.FieldStaff)]
    [ProducesResponseType<JobDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<JobDto>> Fail(int id, JobStatusRequest request) => Ok(await jobs.FailAsync(id, request));
}
