using System.Security.Claims;
using System.Text;
using FieldForce.Core.Dtos;
using FieldForce.Core.Entities;
using FieldForce.Core.Interfaces;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace FieldForce.Api.Security;

/// <summary>
/// Issues a signed JWT. The token is not encrypted (anyone can read the claims), but it cannot be
/// changed without the server's key: editing "role" to Admin breaks the signature and the API rejects it.
/// </summary>
public sealed class JwtTokenService(IOptions<JwtOptions> options, TimeProvider clock) : ITokenService
{
    private readonly JwtOptions _options = options.Value;

    public IssuedToken CreateToken(User user)
    {
        var now = clock.GetUtcNow().UtcDateTime;
        var expires = now.AddHours(_options.ExpiryHours);

        var descriptor = new SecurityTokenDescriptor
        {
            Issuer = _options.Issuer,
            Audience = _options.Audience,
            IssuedAt = now,
            NotBefore = now,
            Expires = expires,
            Subject = new ClaimsIdentity(
            [
                new Claim(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
                new Claim(JwtRegisteredClaimNames.Email, user.Email),
                new Claim(JwtRegisteredClaimNames.Name, user.FullName),
                new Claim(AuthClaims.Role, user.Role.ToString()),
            ]),
            SigningCredentials = new SigningCredentials(SigningKey(_options.Key), SecurityAlgorithms.HmacSha256),
        };

        return new IssuedToken(new JsonWebTokenHandler().CreateToken(descriptor), expires);
    }

    public static SymmetricSecurityKey SigningKey(string key) => new(Encoding.UTF8.GetBytes(key));
}

/// <summary>Claim names we use. Short names because inbound claim mapping is turned off.</summary>
public static class AuthClaims
{
    public const string Role = "role";
    public const string Name = JwtRegisteredClaimNames.Name;
    public const string Subject = JwtRegisteredClaimNames.Sub;
}
