using FieldForce.Core.Dtos;
using FieldForce.Core.Security;
using FieldForce.Core.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace FieldForce.Api.Controllers;

/// <summary>Staff and user accounts. Administrators manage everyone; planners manage field staff only.</summary>
[ApiController]
[Route("api/users")]
[Tags("Users")]
[Authorize(Roles = Roles.Office)]
public sealed class UsersController(UserService users) : ControllerBase
{
    /// <summary>List users with optional filters and paging. Planners always get field staff only.</summary>
    [HttpGet]
    [ProducesResponseType<PagedResult<UserDto>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<PagedResult<UserDto>>> List([FromQuery] UserQuery query) => Ok(await users.ListAsync(query));

    /// <summary>One user.</summary>
    [HttpGet("{id:int}")]
    [ProducesResponseType<UserDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<UserDto>> Get(int id) => Ok(await users.GetAsync(id));

    /// <summary>Create an account. Planners may only create field staff.</summary>
    [HttpPost]
    [ProducesResponseType<UserDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<UserDto>> Create(CreateUserRequest request)
    {
        var created = await users.CreateAsync(request);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }

    /// <summary>Update name, email, role, phone and optionally set a new password.</summary>
    [HttpPut("{id:int}")]
    [ProducesResponseType<UserDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<UserDto>> Update(int id, UpdateUserRequest request) => Ok(await users.UpdateAsync(id, request));

    /// <summary>Activate or deactivate. Deactivated users cannot log in and are taken off duty at once.</summary>
    [HttpPatch("{id:int}/active")]
    [ProducesResponseType<UserDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<UserDto>> SetActive(int id, SetActiveRequest request) => Ok(await users.SetActiveAsync(id, request.IsActive));
}
