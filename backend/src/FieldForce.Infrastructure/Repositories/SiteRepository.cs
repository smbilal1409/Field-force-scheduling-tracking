using Dapper;
using FieldForce.Core.Dtos;
using FieldForce.Core.Entities;
using FieldForce.Core.Interfaces;
using FieldForce.Infrastructure.Data;

namespace FieldForce.Infrastructure.Repositories;

public sealed class SiteRepository(IDbConnectionFactory db) : ISiteRepository
{
    private const string Select = """
        SELECT s.id, s.customer_id, s.name, s.address_line, s.city, s.latitude, s.longitude, s.access_notes,
               s.is_active, s.created_at, s.updated_at, c.name AS customer_name
          FROM sites s
          JOIN customers c ON c.id = s.customer_id
        """;

    public async Task<Site?> GetByIdAsync(int id)
    {
        using var connection = db.Create();
        return await connection.QuerySingleOrDefaultAsync<Site>($"{Select} WHERE s.id = @id", new { id });
    }

    public async Task<PagedResult<Site>> ListAsync(SiteQuery query)
    {
        var where = new List<string>();
        var p = new DynamicParameters();
        if (query.CustomerId is not null) { where.Add("s.customer_id = @customerId"); p.Add("customerId", query.CustomerId.Value); }
        if (query.Active is not null) { where.Add("s.is_active = @active"); p.Add("active", query.Active.Value); }
        if (query.Search is not null)
        {
            where.Add("(s.name LIKE @search OR s.address_line LIKE @search OR s.city LIKE @search OR c.name LIKE @search)");
            p.Add("search", SqlHelpers.LikeContains(query.Search));
        }
        var whereSql = where.Count > 0 ? "WHERE " + string.Join(" AND ", where) : "";
        p.Add("take", query.PageSize);
        p.Add("skip", (query.Page - 1) * query.PageSize);

        using var connection = db.Create();
        using var multi = await connection.QueryMultipleAsync($"""
            SELECT COUNT(*) FROM sites s JOIN customers c ON c.id = s.customer_id {whereSql};
            {Select} {whereSql} ORDER BY s.is_active DESC, c.name, s.name LIMIT @take OFFSET @skip;
            """, p);
        var total = await multi.ReadSingleAsync<int>();
        var items = (await multi.ReadAsync<Site>()).ToList();
        return new PagedResult<Site>(items, total, query.Page, query.PageSize);
    }

    public async Task<int> InsertAsync(Site s)
    {
        using var connection = db.Create();
        return await connection.ExecuteScalarAsync<int>("""
            INSERT INTO sites (customer_id, name, address_line, city, latitude, longitude, access_notes, is_active)
            VALUES (@CustomerId, @Name, @AddressLine, @City, @Latitude, @Longitude, @AccessNotes, @IsActive);
            SELECT LAST_INSERT_ID();
            """, s);
    }

    public async Task UpdateAsync(Site s)
    {
        using var connection = db.Create();
        await connection.ExecuteAsync("""
            UPDATE sites
               SET customer_id = @CustomerId, name = @Name, address_line = @AddressLine, city = @City,
                   latitude = @Latitude, longitude = @Longitude, access_notes = @AccessNotes,
                   updated_at = UTC_TIMESTAMP(3)
             WHERE id = @Id
            """, s);
    }

    public async Task SetActiveAsync(int id, bool isActive)
    {
        using var connection = db.Create();
        await connection.ExecuteAsync(
            "UPDATE sites SET is_active = @isActive, updated_at = UTC_TIMESTAMP(3) WHERE id = @id", new { id, isActive });
    }

    public async Task DeleteAsync(int id)
    {
        using var connection = db.Create();
        await connection.ExecuteAsync("DELETE FROM sites WHERE id = @id", new { id });
    }

    public async Task<int> CountJobsAsync(int siteId)
    {
        using var connection = db.Create();
        return await connection.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM jobs WHERE site_id = @siteId", new { siteId });
    }
}
