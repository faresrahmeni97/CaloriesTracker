using CaloriesTracker.Api.Filters;
using CaloriesTracker.Application.Dtos.Goals;
using CaloriesTracker.Application.Interfaces.Security;
using CaloriesTracker.Application.Interfaces.Services;

namespace CaloriesTracker.Api.Endpoints;

public static class GoalsEndpoints
{
    public static IEndpointRouteBuilder MapGoalsEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/goals")
            .WithTags("Goals")
            .RequireAuthorization();

        group.MapGet("/", async (Guid? ownerId, IGoalsService goals, ITrackingAccess access, CancellationToken ct) =>
                Results.Ok(await goals.GetAsync(await access.ReadAsync(ownerId, ct), ct)))
            .WithDescription(OwnerHelp.Text)
            .WithName("GetGoals")
            .Produces<GoalsDto>()
            .ProducesProblem(StatusCodes.Status404NotFound);

        group.MapPut("/", async (UpsertGoalsRequest request, IGoalsService goals, ICurrentUser user, CancellationToken ct) =>
                Results.Ok(await goals.UpsertAsync(user.RequireId(), request, ct)))
            .WithValidation<UpsertGoalsRequest>()
            .WithName("UpsertGoals")
            .WithSummary("Crée (onboarding) ou met à jour ses propres objectifs (pas de ownerId).")
            .Produces<GoalsDto>();

        return app;
    }
}
