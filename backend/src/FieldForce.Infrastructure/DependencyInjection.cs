using FieldForce.Core.Interfaces;
using FieldForce.Infrastructure.Data;
using FieldForce.Infrastructure.Repositories;
using FieldForce.Infrastructure.Security;
using FieldForce.Infrastructure.Storage;
using FieldForce.Infrastructure.Time;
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
        services.AddSingleton<ICompanyClock, CompanyClock>();
        services.AddScoped<ITransactionRunner, TransactionRunner>();
        services.AddSingleton<IFileStorage, LocalFileStorage>();

        // Repositories – added module by module
        services.AddScoped<IUserRepository, UserRepository>();
        services.AddScoped<ICustomerRepository, CustomerRepository>();
        services.AddScoped<ISiteRepository, SiteRepository>();
        services.AddScoped<IJobRepository, JobRepository>();
        services.AddScoped<IJobHistoryRepository, JobHistoryRepository>();
        services.AddScoped<IReportRepository, ReportRepository>();
        services.AddScoped<ITrackingRepository, TrackingRepository>();
        services.AddScoped<IDashboardRepository, DashboardRepository>();

        return services;
    }
}
