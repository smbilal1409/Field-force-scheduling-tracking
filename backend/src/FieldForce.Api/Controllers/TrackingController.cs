using FieldForce.Core.Dtos;
using FieldForce.Core.Security;
using FieldForce.Core.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace FieldForce.Api.Controllers;

/// <summary>
/// Duty status and location sharing. Field staff send points only while on duty; the office sees
/// current positions and today's trail. See TrackingService for the privacy rules.
/// </summary>
[ApiController]
[Route("api")]
[Tags("Tracking")]
[Authorize] // roles are set per action (controller + action [Authorize] would combine with AND)
public sealed class TrackingController(TrackingService tracking) : ControllerBase
{
    /// <summary>Field staff: am I on duty, and may I go on duty now?</summary>
    [HttpGet("me/duty")]
    [Authorize(Roles = Roles.FieldStaff)]
    [ProducesResponseType<DutyStatusDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<DutyStatusDto>> GetDuty() => Ok(await tracking.GetDutyAsync());

    /// <summary>Field staff: go on duty (start sharing location) or off duty (stop).</summary>
    /// <response code="409">Outside working hours / not a working day without a job.</response>
    [HttpPost("me/duty")]
    [Authorize(Roles = Roles.FieldStaff)]
    [ProducesResponseType<DutyStatusDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<DutyStatusDto>> SetDuty(SetDutyRequest request) => Ok(await tracking.SetDutyAsync(request.OnDuty));

    /// <summary>Field staff: send up to 100 location points. Rejected with 403 when off duty.</summary>
    [HttpPost("locations/pings")]
    [Authorize(Roles = Roles.FieldStaff)]
    [ProducesResponseType<PingBatchResult>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<PingBatchResult>> Pings(PingBatchRequest request) => Ok(await tracking.RecordPingsAsync(request));

    /// <summary>Office: where everyone on duty is right now and which job they are on.</summary>
    [HttpGet("locations/current")]
    [Authorize(Roles = Roles.Office)]
    [ProducesResponseType<IReadOnlyList<CurrentPositionDto>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<CurrentPositionDto>>> Current() => Ok(await tracking.GetCurrentPositionsAsync());

    /// <summary>Office: one worker's route today (today only – older history is never exposed).</summary>
    [HttpGet("locations/{userId:int}/trail")]
    [Authorize(Roles = Roles.Office)]
    [ProducesResponseType<IReadOnlyList<TrailPointDto>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<TrailPointDto>>> Trail(int userId) => Ok(await tracking.GetTodayTrailAsync(userId));
}
