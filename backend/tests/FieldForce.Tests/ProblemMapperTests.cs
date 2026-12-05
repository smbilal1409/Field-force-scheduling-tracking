using FieldForce.Api.Middleware;
using FieldForce.Core.Exceptions;
using Microsoft.AspNetCore.Mvc;

namespace FieldForce.Tests;

public class ProblemMapperTests
{
    [Fact]
    public void Map_ValidationException_Returns400WithFieldErrors()
    {
        var problem = ProblemMapper.Map(new DomainValidationException("email", "Email is already used"), includeDetails: false);

        var validation = Assert.IsType<ValidationProblemDetails>(problem);
        Assert.Equal(400, validation.Status);
        Assert.Equal(["Email is already used"], validation.Errors["email"]);
    }

    [Fact]
    public void Map_NotFound_Returns404WithMessage()
    {
        var problem = ProblemMapper.Map(new NotFoundException("Job", 7), includeDetails: false);

        Assert.Equal(404, problem.Status);
        Assert.Equal("Job 7 was not found.", problem.Detail);
    }

    [Fact]
    public void Map_Conflict_Returns409WithCode()
    {
        var problem = ProblemMapper.Map(new ConflictException("invalid_transition", "A completed job cannot be started."), includeDetails: false);

        Assert.Equal(409, problem.Status);
        Assert.Equal("invalid_transition", problem.Extensions["code"]);
    }

    [Fact]
    public void Map_Forbidden_Returns403()
    {
        Assert.Equal(403, ProblemMapper.Map(new ForbiddenException(), includeDetails: false).Status);
    }

    [Fact]
    public void Map_UnexpectedException_HidesMessageOutsideDevelopment()
    {
        var problem = ProblemMapper.Map(new InvalidOperationException("secret internals"), includeDetails: false);

        Assert.Equal(500, problem.Status);
        Assert.Null(problem.Detail);
    }

    [Fact]
    public void Map_UnexpectedException_ShowsMessageInDevelopment()
    {
        var problem = ProblemMapper.Map(new InvalidOperationException("boom"), includeDetails: true);

        Assert.Equal("boom", problem.Detail);
    }
}
