namespace FieldForce.Core.Security;

/// <summary>Role names for [Authorize(Roles = ...)] so controllers never repeat magic strings.</summary>
public static class Roles
{
    public const string Admin = "Admin";
    public const string Planner = "Planner";
    public const string FieldStaff = "FieldStaff";

    /// <summary>Office side: planners and administrators.</summary>
    public const string Office = Admin + "," + Planner;
}
