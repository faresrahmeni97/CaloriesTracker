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
            .RequireAuthorization()
            .WithDescription(OwnerHelp.Text);

        group.MapGet("/", async (DateOnly from, DateOnly to, Guid? ownerId, IWeightService weights, ITrackingAccess access, CancellationToken ct) =>
                Results.Ok(await weights.GetRangeAsync(await access.ReadAsync(ownerId, ct), from, to, ct)))
            .WithName("GetWeights")
            .Produces<IReadOnlyList<WeightLogDto>>()
            .ProducesValidationProblem();

        group.MapPut("/{date}", async (DateOnly date, Guid? ownerId, UpsertWeightRequest request, IWeightService weights, ITrackingAccess access, CancellationToken ct) =>
            {
                var (log, created) = await weights.UpsertAsync(await access.WriteAsync(ownerId, ct), date, request, ct);
                return created ? Results.Created($"/api/weights/{date:yyyy-MM-dd}", log) : Results.Ok(log);
            })
            .WithValidation<UpsertWeightRequest>()
            .WithName("UpsertWeight")
            .Produces<WeightLogDto>()
            .Produces<WeightLogDto>(StatusCodes.Status201Created);

        group.MapDelete("/{date}", async (DateOnly date, Guid? ownerId, IWeightService weights, ITrackingAccess access, CancellationToken ct) =>
            {
                await weights.DeleteAsync(await access.WriteAsync(ownerId, ct), date, ct);
                return Results.NoContent();
            })
            .WithName("DeleteWeight")
            .Produces(StatusCodes.Status204NoContent)
            .ProducesProblem(StatusCodes.Status404NotFound);

        return app;
    }
}
