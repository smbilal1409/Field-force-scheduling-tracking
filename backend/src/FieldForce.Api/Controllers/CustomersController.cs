using FieldForce.Core.Dtos;
using FieldForce.Core.Security;
using FieldForce.Core.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace FieldForce.Api.Controllers;

[ApiController]
[Route("api/customers")]
[Tags("Customers")]
[Authorize(Roles = Roles.Office)]
public sealed class CustomersController(CustomerService customers, SiteService sites) : ControllerBase
{
    /// <summary>List customers (search name or contact, filter active, paged). Each includes its site count.</summary>
    [HttpGet]
    [ProducesResponseType<PagedResult<CustomerDto>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<CustomerDto>>> List([FromQuery] CustomerQuery query) => Ok(await customers.ListAsync(query));

    /// <summary>One customer.</summary>
    [HttpGet("{id:int}")]
    [ProducesResponseType<CustomerDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<CustomerDto>> Get(int id) => Ok(await customers.GetAsync(id));

    /// <summary>The customer's sites.</summary>
    [HttpGet("{id:int}/sites")]
    [ProducesResponseType<PagedResult<SiteDto>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<SiteDto>>> Sites(int id, [FromQuery] bool? active)
    {
        await customers.GetAsync(id); // 404 if the customer does not exist
        return Ok(await sites.ListAsync(new SiteQuery(CustomerId: id, Active: active, PageSize: 200)));
    }

    /// <summary>Create a customer.</summary>
    [HttpPost]
    [ProducesResponseType<CustomerDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<CustomerDto>> Create(SaveCustomerRequest request)
    {
        var created = await customers.CreateAsync(request);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }

    /// <summary>Update a customer's name and contact details.</summary>
    [HttpPut("{id:int}")]
    [ProducesResponseType<CustomerDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<CustomerDto>> Update(int id, SaveCustomerRequest request) => Ok(await customers.UpdateAsync(id, request));

    /// <summary>Activate or deactivate. Deactivated customers get no new sites or jobs; history is kept.</summary>
    [HttpPatch("{id:int}/active")]
    [ProducesResponseType<CustomerDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<CustomerDto>> SetActive(int id, SetActiveRequest request) => Ok(await customers.SetActiveAsync(id, request.IsActive));

    /// <summary>Delete a customer that has no sites. Otherwise 409 – deactivate instead.</summary>
    [HttpDelete("{id:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Delete(int id)
    {
        await customers.DeleteAsync(id);
        return NoContent();
    }
}
