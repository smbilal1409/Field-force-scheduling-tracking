using System.Data;
using Dapper;
using FieldForce.Core.Entities;
using FieldForce.Core.Interfaces;
using FieldForce.Infrastructure.Data;

namespace FieldForce.Infrastructure.Repositories;

public sealed class ReportRepository(IDbConnectionFactory db) : IReportRepository
{
    private const string Select = """
        SELECT r.id, r.job_id, r.notes, r.signature_path, r.signed_by_name, r.submitted_by, r.submitted_at,
               r.client_submission_id, u.full_name AS submitted_by_name
          FROM job_reports r
          JOIN users u ON u.id = r.submitted_by
        """;

    public Task<JobReport?> GetByJobAsync(int jobId) => LoadAsync($"{Select} WHERE r.job_id = @value", jobId);

    public Task<JobReport?> GetByClientSubmissionAsync(Guid clientSubmissionId) =>
        LoadAsync($"{Select} WHERE r.client_submission_id = @value", clientSubmissionId);

    private async Task<JobReport?> LoadAsync(string sql, object value)
    {
        using var connection = db.Create();
        var report = await connection.QuerySingleOrDefaultAsync<JobReport>(sql, new { value });
        if (report is null) return null;
        report.Photos = (await connection.QueryAsync<JobReportPhoto>(
            "SELECT id, report_id, file_path, content_type, size_bytes FROM job_report_photos WHERE report_id = @id ORDER BY id",
            new { id = report.Id })).ToList();
        return report;
    }

    public async Task<int> InsertAsync(JobReport r, IDbTransaction tx)
    {
        var id = await tx.Connection!.ExecuteScalarAsync<int>("""
            INSERT INTO job_reports (job_id, notes, signature_path, signed_by_name, submitted_by, submitted_at, client_submission_id)
            VALUES (@JobId, @Notes, @SignaturePath, @SignedByName, @SubmittedBy, @SubmittedAt, @ClientSubmissionId);
            SELECT LAST_INSERT_ID();
            """, r, tx);
        foreach (var p in r.Photos)
        {
            await tx.Connection!.ExecuteAsync("""
                INSERT INTO job_report_photos (report_id, file_path, content_type, size_bytes)
                VALUES (@reportId, @FilePath, @ContentType, @SizeBytes)
                """, new { reportId = id, p.FilePath, p.ContentType, p.SizeBytes }, tx);
        }
        return id;
    }

    public async Task<StoredFileInfo?> GetPhotoFileAsync(int photoId)
    {
        using var connection = db.Create();
        return await connection.QuerySingleOrDefaultAsync<StoredFileInfo>("""
            SELECT p.file_path AS FilePath, p.content_type AS ContentType, j.id AS JobId, j.assigned_user_id AS AssignedUserId
              FROM job_report_photos p
              JOIN job_reports r ON r.id = p.report_id
              JOIN jobs j ON j.id = r.job_id
             WHERE p.id = @photoId
            """, new { photoId });
    }

    public async Task<StoredFileInfo?> GetSignatureFileAsync(int reportId)
    {
        using var connection = db.Create();
        return await connection.QuerySingleOrDefaultAsync<StoredFileInfo>("""
            SELECT r.signature_path AS FilePath, 'image/png' AS ContentType, j.id AS JobId, j.assigned_user_id AS AssignedUserId
              FROM job_reports r
              JOIN jobs j ON j.id = r.job_id
             WHERE r.id = @reportId
            """, new { reportId });
    }
}
