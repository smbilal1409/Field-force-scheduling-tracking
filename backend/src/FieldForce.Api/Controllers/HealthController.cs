using Dapper;
using FieldForce.Infrastructure.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace FieldForce.Api.Controllers;

/// <summary>Response of the health check.</summary>
/// <param name="Status">"Healthy" or "Unhealthy".</param>
/// <param name="Database">"Up" or "Down".</param>
/// <param name="Version">API version.</param>
/// <param name="ServerTimeUtc">Server clock, useful to spot time-zone problems.</param>
public sealed record HealthResponse(string Status, string Database, string Version, DateTime ServerTimeUtc);

[ApiController]
[Route("api/health")]
[AllowAnonymous]
[Tags("System")]
public sealed class HealthController(IDbConnectionFactory db, ILogger<HealthController> logger) : ControllerBase
{
    /// <summary>Checks that the API is running and can reach MySQL.</summary>
    /// <response code="200">API and database are up.</response>
    /// <response code="503">API is up but the database is not reachable.</response>
    [HttpGet]
    [ProducesResponseType<HealthResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<HealthResponse>(StatusCodes.Status503ServiceUnavailable)]
    public async Task<ActionResult<HealthResponse>> Get()
    {
        var version = typeof(HealthController).Assembly.GetName().Version?.ToString(3) ?? "1.0.0";
        try
        {
            using var connection = db.Create();
            await connection.ExecuteScalarAsync<int>("SELECT 1");
            return Ok(new HealthResponse("Healthy", "Up", version, DateTime.UtcNow));
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Health check: database unreachable");
            return StatusCode(StatusCodes.Status503ServiceUnavailable,
                new HealthResponse("Unhealthy", "Down", version, DateTime.UtcNow));
        }
    }
}
