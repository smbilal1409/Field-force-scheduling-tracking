using FieldForce.Core.Enums;
using FieldForce.Core.Interfaces;

namespace FieldForce.Api.Security;

/// <summary>Reads the caller's id and role from the JWT that the authentication middleware already validated.</summary>
public sealed class HttpCurrentUser(IHttpContextAccessor accessor) : ICurrentUser
{
    private System.Security.Claims.ClaimsPrincipal? Principal => accessor.HttpContext?.User;

    public bool IsAuthenticated => Principal?.Identity?.IsAuthenticated == true;

    public int Id => int.TryParse(Principal?.FindFirst(AuthClaims.Subject)?.Value, out var id)
        ? id
        : throw new InvalidOperationException("No authenticated user on this request.");

    public UserRole Role => Enum.TryParse<UserRole>(Principal?.FindFirst(AuthClaims.Role)?.Value, out var role)
        ? role
        : throw new InvalidOperationException("No role claim on this request.");
}
