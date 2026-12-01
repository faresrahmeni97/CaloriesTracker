using CaloriesTracker.Api.Filters;
using CaloriesTracker.Application.Dtos.Entries;
using CaloriesTracker.Application.Interfaces.Security;
using CaloriesTracker.Application.Interfaces.Services;

namespace CaloriesTracker.Api.Endpoints;

public static class DailyEntryEndpoints
{
    public static IEndpointRouteBuilder MapDailyEntryEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/entries")
            .WithTags("Entries")
            .RequireAuthorization()
            .WithDescription(OwnerHelp.Text);

        group.MapGet("/", async (DateOnly from, DateOnly to, Guid? ownerId, IDailyEntryService entries, ITrackingAccess access, CancellationToken ct) =>
                Results.Ok(await entries.GetRangeAsync(await access.ReadAsync(ownerId, ct), from, to, ct)))
            .WithName("GetEntries")
            .WithSummary("Journées saisies entre deux dates incluses (yyyy-MM-dd).")
            .Produces<IReadOnlyList<DailyEntryDto>>()
            .ProducesValidationProblem();

        group.MapGet("/{date}", async (DateOnly date, Guid? ownerId, IDailyEntryService entries, ITrackingAccess access, CancellationToken ct) =>
                await entries.GetByDateAsync(await access.ReadAsync(ownerId, ct), date, ct) is { } entry
                    ? Results.Ok(entry)
                    : Results.NoContent())
            .WithName("GetEntry")
            .WithSummary("Journée saisie à cette date, ou 204 sans contenu si aucune saisie.")
            .Produces<DailyEntryDto>()
            .Produces(StatusCodes.Status204NoContent);

        group.MapPut("/{date}", async (DateOnly date, Guid? ownerId, UpsertDailyEntryRequest request, IDailyEntryService entries, ITrackingAccess access, CancellationToken ct) =>
            {
                var (entry, created) = await entries.UpsertAsync(await access.WriteAsync(ownerId, ct), date, request, ct);
                return created ? Results.Created($"/api/entries/{date:yyyy-MM-dd}", entry) : Results.Ok(entry);
            })
            .WithValidation<UpsertDailyEntryRequest>()
            .WithName("UpsertEntry")
            .WithSummary("Crée ou remplace la journée (une ligne par date).")
            .Produces<DailyEntryDto>()
            .Produces<DailyEntryDto>(StatusCodes.Status201Created);

        group.MapPut("/{date}/steps", async (DateOnly date, Guid? ownerId, UpdateStepsRequest request, IDailyEntryService entries, ITrackingAccess access, CancellationToken ct) =>
            {
                var (entry, created) = await entries.SetStepsAsync(await access.WriteAsync(ownerId, ct), date, request.Steps, ct);
                return created ? Results.Created($"/api/entries/{date:yyyy-MM-dd}", entry) : Results.Ok(entry);
            })
            .WithValidation<UpdateStepsRequest>()
            .WithName("UpdateEntrySteps")
            .WithSummary("Enregistre le nombre de pas de la journée sans toucher au reste (crée la journée au besoin).")
            .Produces<DailyEntryDto>()
            .Produces<DailyEntryDto>(StatusCodes.Status201Created);

        group.MapDelete("/{date}", async (DateOnly date, Guid? ownerId, IDailyEntryService entries, ITrackingAccess access, CancellationToken ct) =>
            {
                await entries.DeleteAsync(await access.WriteAsync(ownerId, ct), date, ct);
                return Results.NoContent();
            })
            .WithName("DeleteEntry")
            .Produces(StatusCodes.Status204NoContent)
            .ProducesProblem(StatusCodes.Status404NotFound);

        return app;
    }
}
