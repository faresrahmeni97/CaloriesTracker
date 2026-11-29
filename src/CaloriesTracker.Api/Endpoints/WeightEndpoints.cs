using CaloriesTracker.Api.Filters;
using CaloriesTracker.Application.Dtos.Weights;
using CaloriesTracker.Application.Interfaces.Security;
using CaloriesTracker.Application.Interfaces.Services;

namespace CaloriesTracker.Api.Endpoints;

public static class WeightEndpoints
{
    public static IEndpointRouteBuilder MapWeightEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/weights")
            .WithTags("Weights")
            .RequireAuthorization();

        group.MapGet("/", async (DateOnly from, DateOnly to, IWeightService weights, ICurrentUser user, CancellationToken ct) =>
                Results.Ok(await weights.GetRangeAsync(user.RequireId(), from, to, ct)))
            .WithName("GetWeights")
            .Produces<IReadOnlyList<WeightLogDto>>()
            .ProducesValidationProblem();

        group.MapPut("/{date}", async (DateOnly date, UpsertWeightRequest request, IWeightService weights, ICurrentUser user, CancellationToken ct) =>
            {
                var (log, created) = await weights.UpsertAsync(user.RequireId(), date, request, ct);
                return created ? Results.Created($"/api/weights/{date:yyyy-MM-dd}", log) : Results.Ok(log);
            })
            .WithValidation<UpsertWeightRequest>()
            .WithName("UpsertWeight")
            .Produces<WeightLogDto>()
            .Produces<WeightLogDto>(StatusCodes.Status201Created);

        group.MapDelete("/{date}", async (DateOnly date, IWeightService weights, ICurrentUser user, CancellationToken ct) =>
            {
                await weights.DeleteAsync(user.RequireId(), date, ct);
                return Results.NoContent();
            })
            .WithName("DeleteWeight")
            .Produces(StatusCodes.Status204NoContent)
            .ProducesProblem(StatusCodes.Status404NotFound);

        return app;
    }
}
