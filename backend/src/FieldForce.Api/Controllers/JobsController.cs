using FieldForce.Core.Dtos;
using FieldForce.Core.Security;
using FieldForce.Core.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace FieldForce.Api.Controllers;

/// <summary>
/// Planner/admin job endpoints: query, create, edit, assign, delete. Every status change is validated
/// against the job state machine (409 invalid_transition) and every change against the row version
/// (409 concurrency_conflict).
/// NOTE: [Authorize] attributes on a controller and its actions are combined with AND, so endpoints
/// for field staff cannot live here – they are in JobActionsController.
/// </summary>
[ApiController]
[Route("api/jobs")]
[Tags("Jobs")]
[Authorize(Roles = Roles.Office)]
public sealed class JobsController(JobService jobs) : ControllerBase
{
    /// <summary>Planner query: by date range, status (repeatable), staff member, unassigned, overdue or search text.</summary>
    /// <remarks>Example: <c>/api/jobs?from=2026-12-07&amp;to=2026-12-13&amp;status=Created&amp;status=Assigned</c></remarks>
    [HttpGet]
    [ProducesResponseType<PagedResult<JobDto>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<JobDto>>> List([FromQuery] JobQuery query) => Ok(await jobs.ListAsync(query));

    /// <summary>Create a job, optionally assigning it straight away (then it starts as Assigned).</summary>
    [HttpPost]
    [ProducesResponseType<JobDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<JobDto>> Create(CreateJobRequest request)
    {
        var created = await jobs.CreateAsync(request);
        return CreatedAtAction(nameof(JobActionsController.Get), "JobActions", new { id = created.Id }, created);
    }

    /// <summary>Edit details of a job that has not started. Send the rowVersion you loaded.</summary>
    [HttpPut("{id:int}")]
    [ProducesResponseType<JobDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<JobDto>> Update(int id, UpdateJobRequest request) => Ok(await jobs.UpdateAsync(id, request));

    /// <summary>Assign (or reassign) to a field staff member. Send the rowVersion you loaded.</summary>
    [HttpPost("{id:int}/assign")]
    [ProducesResponseType<JobDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<JobDto>> Assign(int id, AssignJobRequest request) => Ok(await jobs.AssignAsync(id, request));

    /// <summary>Take the job away from its staff member (back to Created).</summary>
    [HttpPost("{id:int}/unassign")]
    [ProducesResponseType<JobDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<JobDto>> Unassign(int id, UnassignJobRequest request) => Ok(await jobs.UnassignAsync(id, request));

    /// <summary>Delete a job that has not started (its history goes with it).</summary>
    [HttpDelete("{id:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Delete(int id, [FromQuery] int rowVersion)
    {
        await jobs.DeleteAsync(id, rowVersion);
        return NoContent();
    }

}
