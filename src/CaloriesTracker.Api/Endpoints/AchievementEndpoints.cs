using CaloriesTracker.Application.Dtos.Achievements;
using CaloriesTracker.Application.Interfaces.Security;
using CaloriesTracker.Application.Interfaces.Services;

namespace CaloriesTracker.Api.Endpoints;

public static class AchievementEndpoints
{
    public static IEndpointRouteBuilder MapAchievementEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGroup("/api/achievements")
            .WithTags("Achievements")
            .RequireAuthorization()
            .MapGet("/", async (DateOnly? today, Guid? ownerId, IAchievementService achievements, ITrackingAccess access, CancellationToken ct) =>
                Results.Ok(await achievements.GetAsync(await access.ReadAsync(ownerId, ct), today, ct)))
            .WithName("GetAchievements")
            .WithSummary("Trophées (gagnés ou en cours) et records personnels, sur tout l'historique. `today` = date locale du client.")
            .WithDescription(OwnerHelp.Text)
            .Produces<AchievementsDto>();

        return app;
    }
}
