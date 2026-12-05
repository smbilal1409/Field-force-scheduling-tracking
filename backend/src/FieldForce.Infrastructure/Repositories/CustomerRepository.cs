using Dapper;
using FieldForce.Core.Dtos;
using FieldForce.Core.Entities;
using FieldForce.Core.Interfaces;
using FieldForce.Infrastructure.Data;

namespace FieldForce.Infrastructure.Repositories;

public sealed class CustomerRepository(IDbConnectionFactory db) : ICustomerRepository
{
    // site_count is computed per row with a correlated sub-query (indexed by ix_sites_customer)
    private const string Select = """
        SELECT c.id, c.name, c.contact_name, c.contact_phone, c.contact_email, c.notes, c.is_active,
               c.created_at, c.updated_at,
               (SELECT COUNT(*) FROM sites s WHERE s.customer_id = c.id) AS site_count
          FROM customers c
        """;

    public async Task<Customer?> GetByIdAsync(int id)
    {
        using var connection = db.Create();
        return await connection.QuerySingleOrDefaultAsync<Customer>($"{Select} WHERE c.id = @id", new { id });
    }

    public async Task<PagedResult<Customer>> ListAsync(CustomerQuery query)
    {
        var where = new List<string>();
        var p = new DynamicParameters();
        if (query.Active is not null) { where.Add("c.is_active = @active"); p.Add("active", query.Active.Value); }
        if (query.Search is not null)
        {
            where.Add("(c.name LIKE @search OR c.contact_name LIKE @search OR c.contact_phone LIKE @search OR c.contact_email LIKE @search)");
            p.Add("search", SqlHelpers.LikeContains(query.Search));
        }
        var whereSql = where.Count > 0 ? "WHERE " + string.Join(" AND ", where) : "";
        p.Add("take", query.PageSize);
        p.Add("skip", (query.Page - 1) * query.PageSize);

        using var connection = db.Create();
        using var multi = await connection.QueryMultipleAsync($"""
            SELECT COUNT(*) FROM customers c {whereSql};
            {Select} {whereSql} ORDER BY c.is_active DESC, c.name LIMIT @take OFFSET @skip;
            """, p);
        var total = await multi.ReadSingleAsync<int>();
        var items = (await multi.ReadAsync<Customer>()).ToList();
        return new PagedResult<Customer>(items, total, query.Page, query.PageSize);
    }

    public async Task<int> InsertAsync(Customer c)
    {
        using var connection = db.Create();
        return await connection.ExecuteScalarAsync<int>("""
            INSERT INTO customers (name, contact_name, contact_phone, contact_email, notes, is_active)
            VALUES (@Name, @ContactName, @ContactPhone, @ContactEmail, @Notes, @IsActive);
            SELECT LAST_INSERT_ID();
            """, c);
    }

    public async Task UpdateAsync(Customer c)
    {
        using var connection = db.Create();
        await connection.ExecuteAsync("""
            UPDATE customers
               SET name = @Name, contact_name = @ContactName, contact_phone = @ContactPhone,
                   contact_email = @ContactEmail, notes = @Notes, updated_at = UTC_TIMESTAMP(3)
             WHERE id = @Id
            """, c);
    }

    public async Task SetActiveAsync(int id, bool isActive)
    {
        using var connection = db.Create();
        await connection.ExecuteAsync(
            "UPDATE customers SET is_active = @isActive, updated_at = UTC_TIMESTAMP(3) WHERE id = @id", new { id, isActive });
    }

    public async Task DeleteAsync(int id)
    {
        using var connection = db.Create();
        await connection.ExecuteAsync("DELETE FROM customers WHERE id = @id", new { id });
    }

    public async Task<int> CountSitesAsync(int customerId)
    {
        using var connection = db.Create();
        return await connection.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM sites WHERE customer_id = @customerId", new { customerId });
    }
}
