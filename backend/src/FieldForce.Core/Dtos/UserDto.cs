using FieldForce.Core.Entities;
using FieldForce.Core.Enums;

namespace FieldForce.Core.Dtos;

/// <summary>A user as the API returns it. Never contains the password hash.</summary>
public sealed record UserDto(int Id, string FullName, string Email, UserRole Role, string? Phone, bool IsActive, bool IsOnDuty)
{
    public static UserDto From(User u) => new(u.Id, u.FullName, u.Email, u.Role, u.Phone, u.IsActive, u.IsOnDuty);
}
