using FieldForce.Infrastructure.Data;
using Microsoft.Extensions.DependencyInjection;

namespace FieldForce.Infrastructure;

/// <summary>Registers everything the Infrastructure layer provides. Program.cs calls AddInfrastructure().</summary>
public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services)
    {
        DapperConfig.Configure();

        services.AddSingleton<IDbConnectionFactory, MySqlConnectionFactory>();

        // Repositories are added here module by module, e.g.
        // services.AddScoped<IJobRepository, JobRepository>();

        return services;
    }
}
