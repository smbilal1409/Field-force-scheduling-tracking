using FieldForce.Core.Enums;

namespace FieldForce.Core.Entities;

/// <summary>Row of the users table (Dapper maps snake_case columns to these properties).</summary>
public sealed class User
{
    public int Id { get; set; }
    public string FullName { get; set; } = "";
    public string Email { get; set; } = "";
    public string PasswordHash { get; set; } = "";
    public UserRole Role { get; set; }
    public string? Phone { get; set; }
    public bool IsActive { get; set; }
    public bool IsOnDuty { get; set; }
    public DateTime? DutyChangedAt { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
}
