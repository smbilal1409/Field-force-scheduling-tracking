using System.Data;
using FieldForce.Core.Entities;

namespace FieldForce.Core.Interfaces;

public interface IReportRepository
{
    Task<JobReport?> GetByJobAsync(int jobId);
    Task<JobReport?> GetByClientSubmissionAsync(Guid clientSubmissionId);
    Task<int> InsertAsync(JobReport report, IDbTransaction tx);
    Task<StoredFileInfo?> GetPhotoFileAsync(int photoId);
    Task<StoredFileInfo?> GetSignatureFileAsync(int reportId);
}

/// <summary>Where uploaded files live (local disk / Docker volume today; could be S3 or Azure Blob later).</summary>
public interface IFileStorage
{
    /// <summary>Saves the stream under a new random name and returns its relative path, e.g. "jobs/27/3f2a….jpg".</summary>
    Task<string> SaveAsync(Stream content, string folder, string extension, CancellationToken ct = default);
    Stream OpenRead(string relativePath);
    void Delete(string relativePath);
}
