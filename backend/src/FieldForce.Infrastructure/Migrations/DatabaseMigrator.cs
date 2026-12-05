using DbUp;
using FieldForce.Infrastructure.Data;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using MySqlConnector;

namespace FieldForce.Infrastructure.Migrations;

/// <summary>
/// Creates and upgrades the database on startup by running the embedded SQL scripts in
/// Migrations/Scripts in name order. DbUp records every script it ran in the "schemaversions"
/// table, so each script runs exactly once per database.
/// </summary>
public static class DatabaseMigrator
{
    public static void Migrate(IConfiguration configuration, ILogger logger)
    {
        var connectionString = ConnectionStrings.GetDefault(configuration);

        WaitForDatabase(connectionString, logger);

        var upgrader = DeployChanges.To
            .MySqlDatabase(connectionString)
            .WithScriptsEmbeddedInAssembly(typeof(DatabaseMigrator).Assembly,
                name => name.Contains(".Migrations.Scripts.", StringComparison.Ordinal))
            .WithTransactionPerScript()
            .WithVariablesDisabled()   // scripts contain '$' (BCrypt hashes); DbUp would read $x$ as a template variable
            .LogToConsole()
            .Build();

        var result = upgrader.PerformUpgrade();
        if (!result.Successful)
            throw new InvalidOperationException($"Database migration failed: {result.Error?.Message}", result.Error);

        logger.LogInformation("Database is up to date ({Count} new script(s) applied)", result.Scripts.Count());
    }

    /// <summary>MySQL can take a few seconds to accept connections after its container starts.</summary>
    private static void WaitForDatabase(string connectionString, ILogger logger)
    {
        const int maxAttempts = 30;
        for (var attempt = 1; ; attempt++)
        {
            try
            {
                using var connection = new MySqlConnection(connectionString);
                connection.Open();
                return;
            }
            catch (MySqlException ex) when (attempt < maxAttempts)
            {
                logger.LogWarning("Database not reachable yet (attempt {Attempt}/{Max}): {Message}", attempt, maxAttempts, ex.Message);
                Thread.Sleep(TimeSpan.FromSeconds(2));
            }
        }
    }
}
