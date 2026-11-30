using CaloriesTracker.Application.Interfaces.Security;
using CaloriesTracker.Application.Interfaces.Services;
using CaloriesTracker.Application.Services;
using FluentValidation;
using Microsoft.Extensions.DependencyInjection;

namespace CaloriesTracker.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        services.AddValidatorsFromAssembly(typeof(DependencyInjection).Assembly, includeInternalTypes: true);
        services.AddSingleton(TimeProvider.System);

        services.AddScoped<IAuthService, AuthService>();
        services.AddScoped<IApiKeyService, ApiKeyService>();
        services.AddScoped<IGoalsService, GoalsService>();
        services.AddScoped<IDailyEntryService, DailyEntryService>();
        services.AddScoped<IWeightService, WeightService>();
        services.AddScoped<IStatsService, StatsService>();
        services.AddScoped<IAchievementService, AchievementService>();
        services.AddScoped<IShareService, ShareService>();
        services.AddScoped<ITrackingAccess, TrackingAccess>();

        return services;
    }
}
