using FieldForce.Core.Dtos;
using FieldForce.Core.Interfaces;
using FieldForce.Core.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace FieldForce.Api.Controllers;

[ApiController]
[Route("api/auth")]
[Tags("Authentication")]
public sealed class AuthController(AuthService auth, ICurrentUser currentUser) : ControllerBase
{
    /// <summary>Log in with email and password. Returns a bearer token for the Authorization header.</summary>
    /// <remarks>Demo accounts: admin@ / planner@ / staff1@fieldforce.local, password Demo@123.</remarks>
    /// <response code="200">Logged in.</response>
    /// <response code="400">Email or password missing.</response>
    /// <response code="401">Email or password is incorrect.</response>
    /// <response code="403">Correct password, but the account is deactivated.</response>
    /// <response code="429">Too many attempts – wait a minute.</response>
    [HttpPost("login")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitPolicies.Login)]
    [ProducesResponseType<LoginResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<ActionResult<LoginResponse>> Login(LoginRequest request) => Ok(await auth.LoginAsync(request));

    /// <summary>The user the token belongs to. The app calls this on start-up to check the stored token.</summary>
    [HttpGet("me")]
    [ProducesResponseType<UserDto>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<UserDto>> Me() => Ok(await auth.GetCurrentAsync(currentUser.Id));
}

public static class RateLimitPolicies
{
    public const string Login = "login";
}
