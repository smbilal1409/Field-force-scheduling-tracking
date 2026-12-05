namespace FieldForce.Core.Entities;

public sealed class JobReport
{
    public int Id { get; set; }
    public int JobId { get; set; }
    public string? Notes { get; set; }
    public string SignaturePath { get; set; } = "";
    public string? SignedByName { get; set; }
    public int SubmittedBy { get; set; }
    public DateTime SubmittedAt { get; set; }
    public Guid ClientSubmissionId { get; set; }
    public string SubmittedByName { get; set; } = ""; // joined
    public List<JobReportPhoto> Photos { get; set; } = [];
}

public sealed class JobReportPhoto
{
    public int Id { get; set; }
    public int ReportId { get; set; }
    public string FilePath { get; set; } = "";
    public string ContentType { get; set; } = "";
    public int SizeBytes { get; set; }
}

/// <summary>A stored file plus the job it belongs to – used to authorise downloads.</summary>
public sealed record StoredFileInfo(string FilePath, string ContentType, int JobId, int? AssignedUserId);
