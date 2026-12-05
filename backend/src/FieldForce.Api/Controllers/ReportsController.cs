using FieldForce.Core.Dtos;
using FieldForce.Core.Security;
using FieldForce.Core.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace FieldForce.Api.Controllers;

/// <summary>Multipart form the field app posts (photos and signature are files).</summary>
public sealed class SubmitReportForm
{
    /// <summary>What was done on site.</summary>
    public string? Notes { get; set; }
    /// <summary>Name of the person who signed.</summary>
    public string? SignedByName { get; set; }
    /// <summary>Random id chosen by the phone; resending the same report with it is safe.</summary>
    public Guid? ClientSubmissionId { get; set; }
    /// <summary>Also complete the job in the same request.</summary>
    public bool Complete { get; set; }
    /// <summary>1–5 JPEG/PNG/WebP photos, max 8 MB each.</summary>
    public List<IFormFile> Photos { get; set; } = [];
    /// <summary>The customer's signature as a PNG drawn on screen.</summary>
    public IFormFile? Signature { get; set; }
}

[ApiController]
[Route("api/jobs/{jobId:int}/report")]
[Tags("Reports")]
[Authorize]
public sealed class ReportsController(ReportService reports) : ControllerBase
{
    private const long MaxRequestBytes = 45 * 1024 * 1024; // 5 photos × 8 MB + signature + form fields

    /// <summary>The job's report (office, or the assigned worker). Photo and signature URLs need the same bearer token.</summary>
    [HttpGet]
    [ProducesResponseType<JobReportDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<JobReportDto>> Get(int jobId) => Ok(await reports.GetAsync(jobId));

    /// <summary>Field staff: submit the report for my started job, optionally completing the job as well.</summary>
    [HttpPost]
    [Authorize(Roles = Roles.FieldStaff)]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(MaxRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxRequestBytes)]
    [ProducesResponseType<SubmitReportResult>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<SubmitReportResult>> Submit(int jobId, [FromForm] SubmitReportForm form)
    {
        var command = new SubmitReportCommand(
            form.Notes, form.SignedByName, form.ClientSubmissionId, form.Complete,
            form.Photos.Select(ToUpload).ToList(),
            form.Signature is null ? null : ToUpload(form.Signature));
        return Ok(await reports.SubmitAsync(jobId, command));
    }

    // Core must not depend on ASP.NET's IFormFile, so translate it here.
    private static UploadedFile ToUpload(IFormFile f) => new(f.FileName, f.ContentType, f.Length, f.OpenReadStream);
}

/// <summary>Report photos and signatures. Served only after checking who is asking – never as public files.</summary>
[ApiController]
[Route("api/files")]
[Tags("Reports")]
[Authorize]
public sealed class FilesController(ReportService reports) : ControllerBase
{
    /// <summary>A report photo.</summary>
    [HttpGet("photos/{photoId:int}")]
    [ProducesResponseType(typeof(FileStreamResult), StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Photo(int photoId)
    {
        var (content, type) = await reports.OpenPhotoAsync(photoId);
        Response.Headers.CacheControl = "private, max-age=86400"; // files never change; only this user's browser may cache
        return File(content, type);
    }

    /// <summary>A report's signature image.</summary>
    [HttpGet("signatures/{reportId:int}")]
    [ProducesResponseType(typeof(FileStreamResult), StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Signature(int reportId)
    {
        var (content, type) = await reports.OpenSignatureAsync(reportId);
        Response.Headers.CacheControl = "private, max-age=86400";
        return File(content, type);
    }
}
