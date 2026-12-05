using FieldForce.Core.Interfaces;
using Microsoft.AspNetCore.Authentication.JwtBearer;

namespace FieldForce.Api.Security;

/// <summary>
/// A JWT stays valid until it expires (10 h), even if an administrator deactivates the account or
/// changes its role in the meantime. After the signature check passes, we look the user up once
/// (a primary-key query) and reject the token if the account is inactive or the role no longer
/// matches – so deactivation and role changes take effect on the very next request.
/// </summary>
public static class TokenValidationEvents
{
    public static async Task CheckAccountStillValid(TokenValidatedContext context)
    {
        var subject = context.Principal?.FindFirst(AuthClaims.Subject)?.Value;
        if (!int.TryParse(subject, out var userId))
        {
            context.Fail("Token has no valid subject.");
            return;
        }

        var users = context.HttpContext.RequestServices.GetRequiredService<IUserRepository>();
        var user = await users.GetByIdAsync(userId);

        if (user is null || !user.IsActive)
            context.Fail("Account is deactivated.");
        else if (user.Role.ToString() != context.Principal!.FindFirst(AuthClaims.Role)?.Value)
            context.Fail("Role has changed; please log in again.");
    }
}
