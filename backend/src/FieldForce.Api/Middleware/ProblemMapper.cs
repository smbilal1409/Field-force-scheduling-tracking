using FieldForce.Core.Exceptions;
using Microsoft.AspNetCore.Mvc;

namespace FieldForce.Api.Middleware;

/// <summary>
/// Turns an exception into an RFC 7807 ProblemDetails response body.
/// Kept as a pure function so it can be unit-tested without a web server.
/// </summary>
public static class ProblemMapper
{
    public static ProblemDetails Map(Exception exception, bool includeDetails)
    {
        ProblemDetails problem = exception switch
        {
            DomainValidationException v => new ValidationProblemDetails(v.Errors.ToDictionary(e => e.Key, e => e.Value))
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "One or more fields are invalid.",
            },
            AuthenticationFailedException => new ProblemDetails { Status = StatusCodes.Status401Unauthorized, Title = "Login failed" },
            NotFoundException => new ProblemDetails { Status = StatusCodes.Status404NotFound, Title = "Not found" },
            ForbiddenException => new ProblemDetails { Status = StatusCodes.Status403Forbidden, Title = "Forbidden" },
            ConflictException c => new ProblemDetails
            {
                Status = StatusCodes.Status409Conflict,
                Title = "Conflict",
                Extensions = { ["code"] = c.Code, ["current"] = c.Current },
            },
            _ => new ProblemDetails
            {
                Status = StatusCodes.Status500InternalServerError,
                Title = "Something went wrong on the server.",
            },
        };

        // Domain messages are written for users, so they are safe to show.
        // Unexpected errors only reveal their message in Development.
        if (exception is DomainException)
            problem.Detail = exception.Message;
        else if (includeDetails)
            problem.Detail = exception.Message;

        return problem;
    }
}
