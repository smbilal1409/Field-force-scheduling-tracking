using System.Data;
using FieldForce.Core.Entities;
using FieldForce.Core.Interfaces;

namespace FieldForce.Tests.Fakes;

public sealed class InMemoryReportRepository(InMemoryJobRepository jobs) : IReportRepository
{
    public List<JobReport> Rows { get; } = [];
    public bool FailNextInsert { get; set; }

    public Task<JobReport?> GetByJobAsync(int jobId) => Task.FromResult(Rows.FirstOrDefault(r => r.JobId == jobId));
    public Task<JobReport?> GetByClientSubmissionAsync(Guid id) => Task.FromResult(Rows.FirstOrDefault(r => r.ClientSubmissionId == id));

    public Task<int> InsertAsync(JobReport report, IDbTransaction tx)
    {
        if (FailNextInsert) throw new InvalidOperationException("database down");
        report.Id = Rows.Count + 1;
        Rows.Add(report);
        jobs.Rows.Single(j => j.Id == report.JobId).HasReport = true; // like the EXISTS(...) column
        return Task.FromResult(report.Id);
    }

    public Task<StoredFileInfo?> GetPhotoFileAsync(int photoId) => Task.FromResult<StoredFileInfo?>(null);
    public Task<StoredFileInfo?> GetSignatureFileAsync(int reportId) => Task.FromResult<StoredFileInfo?>(null);
}

public sealed class InMemoryFileStorage : IFileStorage
{
    public Dictionary<string, byte[]> Files { get; } = [];

    public async Task<string> SaveAsync(Stream content, string folder, string extension, CancellationToken ct = default)
    {
        using var ms = new MemoryStream();
        await content.CopyToAsync(ms, ct);
        var path = $"{folder}/{Guid.NewGuid():N}{extension}";
        Files[path] = ms.ToArray();
        return path;
    }

    public Stream OpenRead(string relativePath) => new MemoryStream(Files[relativePath]);
    public void Delete(string relativePath) => Files.Remove(relativePath);
}
