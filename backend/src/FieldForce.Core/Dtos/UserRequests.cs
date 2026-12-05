using FieldForce.Core.Enums;

namespace FieldForce.Core.Dtos;

/// <summary>Filters for GET /api/users. All optional.</summary>
public sealed record UserQuery(UserRole? Role = null, bool? Active = null, string? Search = null, int Page = 1, int PageSize = 20);

public sealed record CreateUserRequest(string? FullName, string? Email, string? Password, UserRole? Role, string? Phone);

/// <summary>Password is optional here: empty = keep the current password.</summary>
public sealed record UpdateUserRequest(string? FullName, string? Email, UserRole? Role, string? Phone, string? NewPassword);

public sealed record SetActiveRequest(bool IsActive);
