using Microsoft.Extensions.Configuration;

namespace FieldForce.Infrastructure.Data;

public static class ConnectionStrings
{
    /// <summary>
    /// Reads ConnectionStrings:Default and fails fast with a clear message when it is empty
    /// (an empty string would otherwise make MySqlConnector silently try localhost:3306).
    /// </summary>
    public static string GetDefault(IConfiguration configuration)
    {
        var value = configuration.GetConnectionString("Default");
        if (string.IsNullOrWhiteSpace(value))
            throw new InvalidOperationException(
                "Connection string 'Default' is not set. In Docker it comes from docker-compose.yml; " +
                "locally set ASPNETCORE_ENVIRONMENT=Development so appsettings.Development.json is used.");
        return value;
    }
}
