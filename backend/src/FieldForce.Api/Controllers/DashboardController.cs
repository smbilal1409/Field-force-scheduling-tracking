using FieldForce.Core.Dtos;
using FieldForce.Core.Security;
using FieldForce.Core.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace FieldForce.Api.Controllers;

[ApiController]
[Route("api/dashboard")]
[Tags("Dashboard")]
[Authorize(Roles = Roles.Office)]
public sealed class DashboardController(DashboardService dashboard) : ControllerBase
{
    /// <summary>Today's figures (or another date): completed, in progress, overdue, unassigned, per-staff progress.</summary>
    [HttpGet("summary")]
    [ProducesResponseType<DashboardSummaryDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<DashboardSummaryDto>> Summary([FromQuery] DateOnly? date) => Ok(await dashboard.GetSummaryAsync(date));
}
