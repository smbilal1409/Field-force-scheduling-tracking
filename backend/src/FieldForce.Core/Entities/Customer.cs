namespace FieldForce.Core.Entities;

public sealed class Customer
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public string? ContactName { get; set; }
    public string? ContactPhone { get; set; }
    public string? ContactEmail { get; set; }
    public string? Notes { get; set; }
    public bool IsActive { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }

    /// <summary>Not a column: filled by list queries (COUNT of the customer's sites).</summary>
    public int SiteCount { get; set; }
}
