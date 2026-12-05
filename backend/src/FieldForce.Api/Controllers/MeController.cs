using FieldForce.Core.Dtos;
using FieldForce.Core.Security;
using FieldForce.Core.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace FieldForce.Api.Controllers;

/// <summary>Endpoints about the logged-in field worker ("me").</summary>
[ApiController]
[Route("api/me")]
[Tags("Field app")]
[Authorize(Roles = Roles.FieldStaff)]
public sealed class MeController(JobService jobs) : ControllerBase
{
    /// <summary>My jobs for a day (default: today in company time), in the order they should be done.</summary>
    [HttpGet("jobs")]
    [ProducesResponseType<IReadOnlyList<JobDto>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<JobDto>>> MyJobs([FromQuery] DateOnly? date) => Ok(await jobs.ListMineAsync(date));
}
