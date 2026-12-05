using FieldForce.Core.Entities;

namespace FieldForce.Core.Dtos;

public sealed record ReportPhotoDto(int Id, string Url, string ContentType, int SizeBytes);

public sealed record JobReportDto(int Id, int JobId, string? Notes, string? SignedByName, string SignatureUrl,
    int SubmittedBy, string SubmittedByName, DateTime SubmittedAt, IReadOnlyList<ReportPhotoDto> Photos)
{
    // Files are served by FilesController after an authorisation check – never as public static files.
    public static JobReportDto From(JobReport r) => new(
        r.Id, r.JobId, r.Notes, r.SignedByName, $"/api/files/signatures/{r.Id}", r.SubmittedBy, r.SubmittedByName, r.SubmittedAt,
        r.Photos.Select(p => new ReportPhotoDto(p.Id, $"/api/files/photos/{p.Id}", p.ContentType, p.SizeBytes)).ToList());
}

/// <summary>An uploaded file as the service sees it (no ASP.NET types in Core).</summary>
public sealed record UploadedFile(string FileName, string ContentType, long Length, Func<Stream> OpenReadStream);

/// <summary>Everything the field app sends for a report (multipart form in the API).</summary>
public sealed record SubmitReportCommand(
    string? Notes, string? SignedByName, Guid? ClientSubmissionId, bool CompleteJob,
    IReadOnlyList<UploadedFile> Photos, UploadedFile? Signature);

public sealed record SubmitReportResult(JobReportDto Report, JobDto Job);
