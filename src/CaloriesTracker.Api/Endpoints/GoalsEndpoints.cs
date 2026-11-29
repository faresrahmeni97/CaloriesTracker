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

        group.MapGet("/", async (IGoalsService goals, ICurrentUser user, CancellationToken ct) =>
                Results.Ok(await goals.GetAsync(user.RequireId(), ct)))
            .WithName("GetGoals")
            .Produces<GoalsDto>()
            .ProducesProblem(StatusCodes.Status404NotFound);

        group.MapPut("/", async (UpsertGoalsRequest request, IGoalsService goals, ICurrentUser user, CancellationToken ct) =>
                Results.Ok(await goals.UpsertAsync(user.RequireId(), request, ct)))
            .WithValidation<UpsertGoalsRequest>()
            .WithName("UpsertGoals")
            .WithSummary("Crée (onboarding) ou met à jour les objectifs.")
            .Produces<GoalsDto>();

        return app;
    }
}
