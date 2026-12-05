using Dapper;
using FieldForce.Core.Entities;
using FieldForce.Core.Interfaces;
using FieldForce.Infrastructure.Data;

namespace FieldForce.Infrastructure.Repositories;

/// <summary>Dapper queries for the users table. Parameters (@id, @email) – never string concatenation.</summary>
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
}
