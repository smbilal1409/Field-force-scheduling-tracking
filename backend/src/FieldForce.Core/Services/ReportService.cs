using FieldForce.Core.Dtos;
using FieldForce.Core.Entities;
using FieldForce.Core.Enums;
using FieldForce.Core.Exceptions;
using FieldForce.Core.Interfaces;

namespace FieldForce.Core.Services;

/// <summary>
/// Job reports: notes, 1–5 photos and the customer's signature, recorded on site by the assigned worker.
///
/// Safety rules for uploads (files come from phones, i.e. untrusted input):
///  - only JPEG/PNG/WebP photos and a PNG signature, checked by their first bytes ("magic numbers"),
///    not just by the Content-Type the client claims;
///  - size limits per file; random server-side file names (the client's file name is never used);
///  - files are served back only through an authorised endpoint, never as public static files.
///
/// Offline: the phone sends a ClientSubmissionId; sending the same report twice returns the first one.
/// </summary>
public sealed class ReportService(
    IReportRepository reports,
    IJobRepository jobs,
    ITransactionRunner transactions,
    IFileStorage storage,
    ICurrentUser currentUser,
    ICompanyClock clock,
    JobService jobService)
{
    public const int MaxPhotos = 5;
    public const long MaxPhotoBytes = 8 * 1024 * 1024;
    public const long MaxSignatureBytes = 1024 * 1024;
    public const int MaxNotesLength = 4000;

    public async Task<JobReportDto> GetAsync(int jobId)
    {
        await jobService.GetAsync(jobId); // 404 if the caller may not see this job
        var report = await reports.GetByJobAsync(jobId) ?? throw new NotFoundException("Report for job", jobId);
        return JobReportDto.From(report);
    }

    public async Task<SubmitReportResult> SubmitAsync(int jobId, SubmitReportCommand cmd)
    {
        Validate(cmd);

        // Offline retry of a report we already stored: same answer, nothing stored twice.
        if (await reports.GetByClientSubmissionAsync(cmd.ClientSubmissionId!.Value) is { } existing)
        {
            if (existing.JobId != jobId) throw new DomainValidationException("clientSubmissionId", "This submission id belongs to another job.");
            return await FinishAsync(jobId, existing, cmd);
        }

        var job = await jobs.GetByIdAsync(jobId) ?? throw new NotFoundException("Job", jobId);
        if (job.AssignedUserId != currentUser.Id) throw new ForbiddenException("This job is not assigned to you.");
        if (job.Status != JobStatus.Started) throw new ConflictException("invalid_transition", "Start the job before recording its report.");
        if (job.HasReport) throw new ConflictException("report_exists", "A report has already been submitted for this job.");

        // 1) write files (outside the DB transaction – disks are not transactional) ...
        var saved = new List<string>();
        try
        {
            var report = new JobReport
            {
                JobId = jobId,
                Notes = string.IsNullOrWhiteSpace(cmd.Notes) ? null : cmd.Notes.Trim(),
                SignedByName = string.IsNullOrWhiteSpace(cmd.SignedByName) ? null : cmd.SignedByName.Trim(),
                SubmittedBy = currentUser.Id,
                SubmittedAt = clock.UtcNow,
                ClientSubmissionId = cmd.ClientSubmissionId.Value,
            };
            var folder = $"jobs/{jobId}";
            foreach (var photo in cmd.Photos)
            {
                var (ext, type) = DetectImage(photo)!.Value;
                await using var s = photo.OpenReadStream();
                var path = await storage.SaveAsync(s, folder, ext);
                saved.Add(path);
                report.Photos.Add(new JobReportPhoto { FilePath = path, ContentType = type, SizeBytes = (int)photo.Length });
            }
            await using (var sig = cmd.Signature!.OpenReadStream())
            {
                report.SignaturePath = await storage.SaveAsync(sig, folder, ".png");
                saved.Add(report.SignaturePath);
            }

            // 2) ... then the rows, in one transaction, with the job row locked
            await transactions.RunAsync(async tx =>
            {
                var locked = await jobs.GetForUpdateAsync(jobId, tx) ?? throw new NotFoundException("Job", jobId);
                if (locked.AssignedUserId != currentUser.Id) throw new ForbiddenException("This job is not assigned to you.");
                if (locked.Status != JobStatus.Started) throw new ConflictException("invalid_transition", "This job is no longer in progress.");
                if (locked.HasReport) throw new ConflictException("report_exists", "A report has already been submitted for this job.");
                report.Id = await reports.InsertAsync(report, tx);
                return true;
            });
            saved.Clear(); // committed – keep the files
            return await FinishAsync(jobId, (await reports.GetByJobAsync(jobId))!, cmd);
        }
        finally
        {
            // anything still listed was not committed: remove the orphan files
            foreach (var path in saved) storage.Delete(path);
        }
    }

    /// <summary>Optionally completes the job in the same request (one step for the phone, one item in the offline queue).</summary>
    private async Task<SubmitReportResult> FinishAsync(int jobId, JobReport report, SubmitReportCommand cmd)
    {
        JobDto job;
        if (cmd.CompleteJob)
        {
            var current = await jobService.GetAsync(jobId);
            job = current.Status == JobStatus.Completed
                ? current // retry after a successful complete
                : await jobService.CompleteAsync(jobId, new JobStatusRequest(cmd.ClientSubmissionId, null));
        }
        else
        {
            job = await jobService.GetAsync(jobId);
        }
        return new SubmitReportResult(JobReportDto.From(report), job);
    }

    /// <summary>Who may download a report file: office users, or the worker the job is assigned to.</summary>
    public async Task<StoredFileInfo> AuthorizeFileAsync(StoredFileInfo? file)
    {
        if (file is null) throw new NotFoundException("File", "");
        if (currentUser.Role == UserRole.FieldStaff && file.AssignedUserId != currentUser.Id)
            throw new NotFoundException("File", "");
        return await Task.FromResult(file);
    }

    public async Task<(Stream Content, string ContentType)> OpenPhotoAsync(int photoId)
    {
        var f = await AuthorizeFileAsync(await reports.GetPhotoFileAsync(photoId));
        return (storage.OpenRead(f.FilePath), f.ContentType);
    }

    public async Task<(Stream Content, string ContentType)> OpenSignatureAsync(int reportId)
    {
        var f = await AuthorizeFileAsync(await reports.GetSignatureFileAsync(reportId));
        return (storage.OpenRead(f.FilePath), f.ContentType);
    }

    // ------------------------------------------------------------------ validation

    private static void Validate(SubmitReportCommand cmd)
    {
        var errors = new Dictionary<string, string[]>();
        if (cmd.ClientSubmissionId is null || cmd.ClientSubmissionId == Guid.Empty)
            errors["clientSubmissionId"] = ["A submission id is required."];
        if (cmd.Notes?.Length > MaxNotesLength)
            errors["notes"] = [$"Notes must be {MaxNotesLength} characters or fewer."];
        if (cmd.SignedByName?.Length > 120)
            errors["signedByName"] = ["The name must be 120 characters or fewer."];

        if (cmd.Photos.Count == 0) errors["photos"] = ["Add at least one photo of the work."];
        else if (cmd.Photos.Count > MaxPhotos) errors["photos"] = [$"Add at most {MaxPhotos} photos."];
        else if (cmd.Photos.Any(p => p.Length == 0 || p.Length > MaxPhotoBytes)) errors["photos"] = ["Each photo must be smaller than 8 MB."];
        else if (cmd.Photos.Any(p => DetectImage(p) is null)) errors["photos"] = ["Photos must be JPEG, PNG or WebP images."];

        if (cmd.Signature is null || cmd.Signature.Length == 0) errors["signature"] = ["The customer's signature is required."];
        else if (cmd.Signature.Length > MaxSignatureBytes) errors["signature"] = ["The signature image is too large."];
        else if (DetectImage(cmd.Signature) is not (".png", _)) errors["signature"] = ["The signature must be a PNG image."];

        if (errors.Count > 0) throw new DomainValidationException(errors);
    }

    /// <summary>Recognises the image type from the file's first bytes; null if it is not an allowed image.</summary>
    internal static (string Extension, string ContentType)? DetectImage(UploadedFile file)
    {
        Span<byte> head = stackalloc byte[12];
        using var s = file.OpenReadStream();
        var n = s.ReadAtLeast(head, head.Length, throwOnEndOfStream: false);
        if (n >= 3 && head[0] == 0xFF && head[1] == 0xD8 && head[2] == 0xFF) return (".jpg", "image/jpeg");
        if (n >= 8 && head[..8].SequenceEqual(new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A })) return (".png", "image/png");
        if (n >= 12 && head[..4].SequenceEqual("RIFF"u8) && head[8..12].SequenceEqual("WEBP"u8)) return (".webp", "image/webp");
        return null;
    }
}
