namespace FieldForce.Infrastructure.Repositories;

internal static class SqlHelpers
{
    /// <summary>Makes % and _ in a search term match literally instead of acting as LIKE wildcards.</summary>
    public static string LikeContains(string value) =>
        "%" + value.Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_") + "%";
}
