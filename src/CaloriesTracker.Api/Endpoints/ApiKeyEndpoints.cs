using CaloriesTracker.Api.Filters;
using CaloriesTracker.Application.Dtos.ApiKeys;
using CaloriesTracker.Application.Interfaces.Security;
using CaloriesTracker.Application.Interfaces.Services;

namespace CaloriesTracker.Api.Endpoints;

public static class ApiKeyEndpoints
{
    public static IEndpointRouteBuilder MapApiKeyEndpoints(this IEndpointRouteBuilder app)
    {
        // Authentification par JWT uniquement : une clé d'accès ne peut pas gérer les clés.
        var group = app.MapGroup("/api/api-keys")
            .WithTags("ApiKeys")
            .RequireAuthorization();

        group.MapGet("/", async (IApiKeyService keys, ICurrentUser user, CancellationToken ct) =>
                Results.Ok(await keys.ListAsync(user.RequireId(), ct)))
            .WithName("ListApiKeys")
            .WithSummary("Clés d'accès du serveur MCP (le secret n'est jamais réaffiché).")
            .Produces<IReadOnlyList<ApiKeyDto>>();

        group.MapPost("/", async (CreateApiKeyRequest request, IApiKeyService keys, ICurrentUser user, CancellationToken ct) =>
                Results.Created("/api/api-keys", await keys.CreateAsync(user.RequireId(), request, ct)))
            .WithValidation<CreateApiKeyRequest>()
            .WithName("CreateApiKey")
            .WithSummary("Crée une clé d'accès. Le secret (`ct_...`) n'est renvoyé qu'une seule fois.")
            .Produces<CreatedApiKeyDto>(StatusCodes.Status201Created)
            .ProducesProblem(StatusCodes.Status409Conflict);

        group.MapDelete("/{id:guid}", async (Guid id, IApiKeyService keys, ICurrentUser user, CancellationToken ct) =>
            {
                await keys.RevokeAsync(user.RequireId(), id, ct);
                return Results.NoContent();
            })
            .WithName("RevokeApiKey")
            .Produces(StatusCodes.Status204NoContent)
            .ProducesProblem(StatusCodes.Status404NotFound);

        return app;
    }
}
