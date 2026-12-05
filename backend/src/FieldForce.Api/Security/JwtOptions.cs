namespace FieldForce.Api.Security;

/// <summary>Settings from the "Jwt" config section (env vars Jwt__Key, Jwt__Issuer, ... in Docker).</summary>
public sealed class JwtOptions
{
    public const string SectionName = "Jwt";

    /// <summary>HMAC-SHA256 signing secret. At least 32 characters; never committed for real deployments.</summary>
    public string Key { get; init; } = "";
    public string Issuer { get; init; } = "fieldforce";
    public string Audience { get; init; } = "fieldforce-web";

    /// <summary>A working day plus margin; the user logs in again the next day.</summary>
    public int ExpiryHours { get; init; } = 10;
}
