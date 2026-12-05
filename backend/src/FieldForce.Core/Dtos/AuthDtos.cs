namespace FieldForce.Core.Dtos;

/// <summary>Credentials sent to POST /api/auth/login.</summary>
public sealed record LoginRequest(string? Email, string? Password);

/// <summary>Successful login: the bearer token to send on every request, when it expires, and who logged in.</summary>
public sealed record LoginResponse(string Token, DateTime ExpiresAtUtc, UserDto User);

/// <summary>A signed token plus its expiry time.</summary>
public sealed record IssuedToken(string Token, DateTime ExpiresAtUtc);
