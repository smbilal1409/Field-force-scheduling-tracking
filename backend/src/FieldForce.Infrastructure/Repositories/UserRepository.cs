using Dapper;
using FieldForce.Core.Dtos;
using FieldForce.Core.Entities;
using FieldForce.Core.Interfaces;
using FieldForce.Infrastructure.Data;
using MySqlConnector;

namespace FieldForce.Infrastructure.Repositories;

/// <summary>Dapper queries for the users table. Parameters (@id, @email) – never string concatenation of input.</summary>
public sealed class UserRepository(IDbConnectionFactory db) : IUserRepository
{
    private const string Columns =
        "id, full_name, email, password_hash, role, phone, is_active, is_on_duty, duty_changed_at, created_at, updated_at";

    public async Task<User?> GetByIdAsync(int id)
    {
        using var connection = db.Create();
        return await connection.QuerySingleOrDefaultAsync<User>(
            $"SELECT {Columns} FROM users WHERE id = @id", new { id });
    }

    public async Task<User?> GetByEmailAsync(string email)
    {
        using var connection = db.Create();
        // The column collation is case-insensitive, so "Planner@..." finds "planner@...".
        return await connection.QuerySingleOrDefaultAsync<User>(
            $"SELECT {Columns} FROM users WHERE email = @email", new { email });
    }

    public async Task<PagedResult<User>> ListAsync(UserQuery query)
    {
        // Fixed SQL fragments are appended for each filter that is present; the VALUES always go
        // in as parameters, so user input never becomes part of the SQL text.
        var where = new List<string>();
        var p = new DynamicParameters();
        if (query.Role is not null) { where.Add("role = @role"); p.Add("role", query.Role.ToString()); }
        if (query.Active is not null) { where.Add("is_active = @active"); p.Add("active", query.Active.Value); }
        if (query.Search is not null)
        {
            where.Add("(full_name LIKE @search OR email LIKE @search OR phone LIKE @search)");
            p.Add("search", SqlHelpers.LikeContains(query.Search));
        }
        var whereSql = where.Count > 0 ? "WHERE " + string.Join(" AND ", where) : "";
        p.Add("take", query.PageSize);
        p.Add("skip", (query.Page - 1) * query.PageSize);

        var sql = $"""
            SELECT COUNT(*) FROM users {whereSql};
            SELECT {Columns} FROM users {whereSql}
            ORDER BY is_active DESC, full_name
            LIMIT @take OFFSET @skip;
            """;

        using var connection = db.Create();
        using var multi = await connection.QueryMultipleAsync(sql, p);
        var total = await multi.ReadSingleAsync<int>();
        var items = (await multi.ReadAsync<User>()).ToList();
        return new PagedResult<User>(items, total, query.Page, query.PageSize);
    }

    public async Task<bool> EmailExistsAsync(string email, int? exceptUserId = null)
    {
        using var connection = db.Create();
        return await connection.ExecuteScalarAsync<bool>(
            "SELECT EXISTS(SELECT 1 FROM users WHERE email = @email AND (@exceptUserId IS NULL OR id <> @exceptUserId))",
            new { email, exceptUserId });
    }

    public async Task<int> InsertAsync(User user)
    {
        const string sql = """
            INSERT INTO users (full_name, email, password_hash, role, phone, is_active)
            VALUES (@FullName, @Email, @PasswordHash, @Role, @Phone, @IsActive);
            SELECT LAST_INSERT_ID();
            """;
        using var connection = db.Create();
        return await connection.ExecuteScalarAsync<int>(sql, new
        {
            user.FullName, user.Email, user.PasswordHash, Role = user.Role.ToString(), user.Phone, user.IsActive,
        });
    }

    public async Task UpdateAsync(User user)
    {
        const string sql = """
            UPDATE users
               SET full_name = @FullName, email = @Email, password_hash = @PasswordHash,
                   role = @Role, phone = @Phone, updated_at = UTC_TIMESTAMP(3)
             WHERE id = @Id
            """;
        using var connection = db.Create();
        await connection.ExecuteAsync(sql, new
        {
            user.Id, user.FullName, user.Email, user.PasswordHash, Role = user.Role.ToString(), user.Phone,
        });
    }

    public async Task SetActiveAsync(int id, bool isActive)
    {
        using var connection = db.Create();
        connection.Open();
        using var tx = connection.BeginTransaction();

        if (!isActive)
        {
            // Privacy: a deactivated account must stop being tracked immediately.
            await connection.ExecuteAsync("""
                UPDATE duty_sessions SET ended_at = UTC_TIMESTAMP(3), ended_reason = 'Deactivated'
                 WHERE user_id = @id AND ended_at IS NULL
                """, new { id }, tx);
        }

        await connection.ExecuteAsync("""
            UPDATE users
               -- MySQL applies SET assignments left to right, so duty_changed_at must read
               -- is_on_duty BEFORE it is set to 0.
               SET duty_changed_at = IF(@isActive OR is_on_duty = 0, duty_changed_at, UTC_TIMESTAMP(3)),
                   is_on_duty = IF(@isActive, is_on_duty, 0),
                   is_active = @isActive,
                   updated_at = UTC_TIMESTAMP(3)
             WHERE id = @id
            """, new { id, isActive }, tx);

        tx.Commit();
    }

    public async Task<int> CountReferencesAsync(int id)
    {
        using var connection = db.Create();
        return await connection.ExecuteScalarAsync<int>("""
            SELECT (SELECT COUNT(*) FROM jobs               WHERE assigned_user_id = @id OR created_by = @id)
                 + (SELECT COUNT(*) FROM job_status_history WHERE changed_by = @id)
                 + (SELECT COUNT(*) FROM job_reports        WHERE submitted_by = @id)
                 + (SELECT COUNT(*) FROM duty_sessions      WHERE user_id = @id)
                 + (SELECT COUNT(*) FROM location_pings     WHERE user_id = @id)
            """, new { id });
    }

    public async Task<bool> DeleteAsync(int id)
    {
        using var connection = db.Create();
        try
        {
            await connection.ExecuteAsync("DELETE FROM users WHERE id = @id", new { id });
            return true;
        }
        catch (MySqlException ex) when (ex.ErrorCode == MySqlErrorCode.RowIsReferenced2)
        {
            // Someone assigned a job to this user between the service's check and this delete:
            // the foreign keys (ON DELETE RESTRICT) refuse, and the service answers 409.
            return false;
        }
    }
}
