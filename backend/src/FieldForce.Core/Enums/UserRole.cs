namespace FieldForce.Core.Enums;

/// <summary>Matches the MySQL ENUM in users.role. Names travel as strings in JSON and JWT claims.</summary>
public enum UserRole
{
    Admin,
    Planner,
    FieldStaff,
}
