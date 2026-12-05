using FieldForce.Core.Dtos;
using FieldForce.Core.Security;
using FieldForce.Core.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace FieldForce.Api.Controllers;

[ApiController]
[Route("api/sites")]
[Tags("Sites")]
[Authorize(Roles = Roles.Office)]
public sealed class SitesController(SiteService sites) : ControllerBase
{
    /// <summary>List sites with their customer name (filter by customer, search, active; paged up to 200).</summary>
    [HttpGet]
    [ProducesResponseType<PagedResult<SiteDto>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<SiteDto>>> List([FromQuery] SiteQuery query) => Ok(await sites.ListAsync(query));

    /// <summary>One site.</summary>
    [HttpGet("{id:int}")]
    [ProducesResponseType<SiteDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<SiteDto>> Get(int id) => Ok(await sites.GetAsync(id));

    /// <summary>Create a site for an active customer. Coordinates are picked on the map.</summary>
    [HttpPost]
    [ProducesResponseType<SiteDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<SiteDto>> Create(SaveSiteRequest request)
    {
        var created = await sites.CreateAsync(request);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }

    /// <summary>Update a site.</summary>
    [HttpPut("{id:int}")]
    [ProducesResponseType<SiteDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<SiteDto>> Update(int id, SaveSiteRequest request) => Ok(await sites.UpdateAsync(id, request));

    /// <summary>Activate or deactivate. Deactivated sites cannot get new jobs.</summary>
    [HttpPatch("{id:int}/active")]
    [ProducesResponseType<SiteDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<SiteDto>> SetActive(int id, SetActiveRequest request) => Ok(await sites.SetActiveAsync(id, request.IsActive));

    /// <summary>Delete a site that has no jobs. Otherwise 409 – deactivate instead.</summary>
    [HttpDelete("{id:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Delete(int id)
    {
        await sites.DeleteAsync(id);
        return NoContent();
    }
}
