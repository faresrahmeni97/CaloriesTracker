using CaloriesTracker.Application.Dtos.Stats;
using CaloriesTracker.Application.Interfaces.Security;
using CaloriesTracker.Application.Interfaces.Services;

namespace CaloriesTracker.Api.Endpoints;

public static class StatsEndpoints
{
    public static IEndpointRouteBuilder MapStatsEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/stats")
            .WithTags("Stats")
            .RequireAuthorization()
            .WithDescription(OwnerHelp.Text);

        group.MapGet("/", async (string period, DateOnly? date, DateOnly? today, Guid? ownerId, IStatsService stats, ITrackingAccess access, CancellationToken ct) =>
                Enum.TryParse<StatsPeriod>(period, ignoreCase: true, out var parsed) && Enum.IsDefined(parsed)
                    ? Results.Ok(await stats.GetAsync(await access.ReadAsync(ownerId, ct), parsed, date, today, ct))
                    : Results.ValidationProblem(new Dictionary<string, string[]>
                    {
                        [nameof(period)] = [$"Valeurs possibles : {string.Join(", ", Enum.GetNames<StatsPeriod>())}."]
                    }))
            .WithName("GetStats")
            .WithSummary("KPIs et séries pour la période (week, month, sixMonths, year) contenant `date`. `today` = date locale du client (série de jours).")
            .Produces<StatsDto>()
            .ProducesValidationProblem();

        return app;
    }
}
