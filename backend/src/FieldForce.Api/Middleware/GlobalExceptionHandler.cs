using FieldForce.Core.Exceptions;
using Microsoft.AspNetCore.Diagnostics;

namespace FieldForce.Api.Middleware;

/// <summary>
/// Catches every unhandled exception so the API never crashes or returns an HTML error page.
/// Expected errors (DomainException) become 400/403/404/409; anything else is logged and becomes 500.
/// </summary>
public sealed class GlobalExceptionHandler(
    ILogger<GlobalExceptionHandler> logger,
    IHostEnvironment environment,
    IProblemDetailsService problemDetailsService) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext httpContext, Exception exception, CancellationToken cancellationToken)
    {
        if (exception is DomainException)
            logger.LogInformation("Request rejected: {Message}", exception.Message);
        else
            logger.LogError(exception, "Unhandled exception for {Method} {Path}", httpContext.Request.Method, httpContext.Request.Path);

        var problem = ProblemMapper.Map(exception, environment.IsDevelopment());
        httpContext.Response.StatusCode = problem.Status ?? StatusCodes.Status500InternalServerError;

        return await problemDetailsService.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = httpContext,
            ProblemDetails = problem,
            Exception = exception,
        });
    }
}
