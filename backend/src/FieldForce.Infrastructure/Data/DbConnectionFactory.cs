using System.Data;
using Microsoft.Extensions.Configuration;
using MySqlConnector;

namespace FieldForce.Infrastructure.Data;

/// <summary>Creates MySQL connections. Repositories ask this for a connection instead of building one themselves.</summary>
public interface IDbConnectionFactory
{
    IDbConnection Create();
}

public sealed class MySqlConnectionFactory(IConfiguration configuration) : IDbConnectionFactory
{
    private readonly string _connectionString = ConnectionStrings.GetDefault(configuration);

    // Connections are cheap: MySqlConnector pools them, so we open one per operation and dispose it.
    public IDbConnection Create() => new MySqlConnection(_connectionString);
}
