using FieldForce.Core.Interfaces;
using FieldForce.Infrastructure.Data;
using FieldForce.Infrastructure.Repositories;
using FieldForce.Infrastructure.Security;
using Microsoft.Extensions.DependencyInjection;

namespace FieldForce.Infrastructure;

/// <summary>Registers everything the Infrastructure layer provides. Program.cs calls AddInfrastructure().</summary>
public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services)
    {
        DapperConfig.Configure();

        services.AddSingleton<IDbConnectionFactory, MySqlConnectionFactory>();

        services.AddSingleton<IPasswordHasher, BCryptPasswordHasher>();

        // Repositories – added module by module
        services.AddScoped<IUserRepository, UserRepository>();
        services.AddScoped<ICustomerRepository, CustomerRepository>();
        services.AddScoped<ISiteRepository, SiteRepository>();

        return services;
    }
}
