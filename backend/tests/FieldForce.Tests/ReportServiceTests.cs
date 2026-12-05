using FieldForce.Core.Dtos;
using FieldForce.Core.Entities;
using FieldForce.Core.Enums;
using FieldForce.Core.Exceptions;
using FieldForce.Core.Services;
using FieldForce.Core.Validators;
using FieldForce.Tests.Fakes;

namespace FieldForce.Tests;

public class ReportServiceTests
{
    private static readonly byte[] Jpeg = [0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3, 4, 5, 6, 7, 8];
    private static readonly byte[] Png = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 13];
    private static readonly byte[] NotAnImage = "MZ this is an exe"u8.ToArray();

    private readonly InMemoryJobRepository _jobs = new();
    private readonly InMemoryReportRepository _reports;
    private readonly InMemoryFileStorage _files = new();
    private readonly SwitchableCurrentUser _me = new(4, UserRole.FieldStaff);
    private readonly ReportService _service;

    public ReportServiceTests()
    {
        _reports = new InMemoryReportRepository(_jobs);
        var clock = new FakeClock(new DateOnly(2026, 12, 7), new TimeOnly(12, 0));
        var users = new InMemoryUserRepository(new User { Id = 4, Role = UserRole.FieldStaff, IsActive = true });
        var jobService = new JobService(_jobs, new InMemoryHistoryRepository(), new InMemorySiteRepository(), users,
            new FakeTransactions(), _me, clock, new CreateJobValidator(), new UpdateJobValidator());
        _service = new ReportService(_reports, _jobs, new FakeTransactions(), _files, _me, clock, jobService);
        _jobs.Rows.Add(new Job { Id = 1, Title = "Lift", AssignedUserId = 4, Status = JobStatus.Started, RowVersion = 3, ScheduledDate = clock.Today });
    }

    private static UploadedFile File(byte[] bytes, string name = "x.jpg") => new(name, "image/jpeg", bytes.Length, () => new MemoryStream(bytes));

    private static SubmitReportCommand Report(IReadOnlyList<UploadedFile>? photos = null, UploadedFile? signature = null, Guid? id = null, bool complete = false) =>
        new("Replaced the filter.", "Imran Shah", id ?? Guid.NewGuid(), complete, photos ?? [File(Jpeg)], signature ?? File(Png, "sig.png"));

    [Fact]
    public async Task Submit_Valid_StoresFilesAndReport()
    {
        var result = await _service.SubmitAsync(1, Report(photos: [File(Jpeg), File(Png, "b.png")]));

        Assert.Equal(2, result.Report.Photos.Count);
        Assert.Equal(3, _files.Files.Count); // 2 photos + signature
        Assert.True(result.Job.HasReport);
        Assert.Equal(JobStatus.Started, result.Job.Status);
    }

    [Fact]
    public async Task Submit_WithComplete_CompletesTheJob()
    {
        var result = await _service.SubmitAsync(1, Report(complete: true));
        Assert.Equal(JobStatus.Completed, result.Job.Status);
    }

    [Fact]
    public async Task Submit_SameSubmissionTwice_StoresOneReport()
    {
        var id = Guid.NewGuid();
        await _service.SubmitAsync(1, Report(id: id, complete: true));
        var again = await _service.SubmitAsync(1, Report(id: id, complete: true)); // offline retry

        Assert.Single(_reports.Rows);
        Assert.Equal(JobStatus.Completed, again.Job.Status);
    }

    [Fact]
    public async Task Submit_NoPhotos_ReturnsPhotosError()
    {
        var ex = await Assert.ThrowsAsync<DomainValidationException>(() => _service.SubmitAsync(1, Report(photos: [])));
        Assert.Contains("photos", ex.Errors.Keys);
    }

    [Fact]
    public async Task Submit_TooManyPhotos_ReturnsPhotosError()
    {
        var six = Enumerable.Range(0, 6).Select(_ => File(Jpeg)).ToList();
        var ex = await Assert.ThrowsAsync<DomainValidationException>(() => _service.SubmitAsync(1, Report(photos: six)));
        Assert.Contains("photos", ex.Errors.Keys);
    }

    [Fact]
    public async Task Submit_FileNamedJpgButNotAnImage_IsRejectedByContent()
    {
        var ex = await Assert.ThrowsAsync<DomainValidationException>(() => _service.SubmitAsync(1, Report(photos: [File(NotAnImage, "holiday.jpg")])));
        Assert.Contains("photos", ex.Errors.Keys);
        Assert.Empty(_files.Files);
    }

    [Fact]
    public async Task Submit_JpegSignature_IsRejected()
    {
        var ex = await Assert.ThrowsAsync<DomainValidationException>(() => _service.SubmitAsync(1, Report(signature: File(Jpeg))));
        Assert.Contains("signature", ex.Errors.Keys);
    }

    [Fact]
    public async Task Submit_SomeoneElsesJob_IsForbidden()
    {
        _me.Id = 5;
        await Assert.ThrowsAsync<ForbiddenException>(() => _service.SubmitAsync(1, Report()));
    }

    [Fact]
    public async Task Submit_JobNotStarted_Is409()
    {
        _jobs.Rows[0].Status = JobStatus.Assigned;
        var ex = await Assert.ThrowsAsync<ConflictException>(() => _service.SubmitAsync(1, Report()));
        Assert.Equal("invalid_transition", ex.Code);
    }

    [Fact]
    public async Task Submit_SecondDifferentReport_Is409ReportExists()
    {
        await _service.SubmitAsync(1, Report());
        var ex = await Assert.ThrowsAsync<ConflictException>(() => _service.SubmitAsync(1, Report()));
        Assert.Equal("report_exists", ex.Code);
    }

    [Fact]
    public async Task Submit_DatabaseFails_RemovesSavedFiles()
    {
        _reports.FailNextInsert = true;
        await Assert.ThrowsAsync<InvalidOperationException>(() => _service.SubmitAsync(1, Report()));
        Assert.Empty(_files.Files); // no orphan files left on disk
    }
}
