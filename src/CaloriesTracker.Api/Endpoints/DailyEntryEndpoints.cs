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
            .RequireAuthorization();

        group.MapGet("/", async (DateOnly from, DateOnly to, IDailyEntryService entries, ICurrentUser user, CancellationToken ct) =>
                Results.Ok(await entries.GetRangeAsync(user.RequireId(), from, to, ct)))
            .WithName("GetEntries")
            .WithSummary("Journées saisies entre deux dates incluses (yyyy-MM-dd).")
            .Produces<IReadOnlyList<DailyEntryDto>>()
            .ProducesValidationProblem();

        group.MapGet("/{date}", async (DateOnly date, IDailyEntryService entries, ICurrentUser user, CancellationToken ct) =>
                await entries.GetByDateAsync(user.RequireId(), date, ct) is { } entry
                    ? Results.Ok(entry)
                    : Results.NoContent())
            .WithName("GetEntry")
            .WithSummary("Journée saisie à cette date, ou 204 sans contenu si aucune saisie.")
            .Produces<DailyEntryDto>()
            .Produces(StatusCodes.Status204NoContent);

        group.MapPut("/{date}", async (DateOnly date, UpsertDailyEntryRequest request, IDailyEntryService entries, ICurrentUser user, CancellationToken ct) =>
            {
                var (entry, created) = await entries.UpsertAsync(user.RequireId(), date, request, ct);
                return created ? Results.Created($"/api/entries/{date:yyyy-MM-dd}", entry) : Results.Ok(entry);
            })
            .WithValidation<UpsertDailyEntryRequest>()
            .WithName("UpsertEntry")
            .WithSummary("Crée ou remplace la journée (une ligne par date).")
            .Produces<DailyEntryDto>()
            .Produces<DailyEntryDto>(StatusCodes.Status201Created);

        group.MapDelete("/{date}", async (DateOnly date, IDailyEntryService entries, ICurrentUser user, CancellationToken ct) =>
            {
                await entries.DeleteAsync(user.RequireId(), date, ct);
                return Results.NoContent();
            })
            .WithName("DeleteEntry")
            .Produces(StatusCodes.Status204NoContent)
            .ProducesProblem(StatusCodes.Status404NotFound);

        return app;
    }
}
