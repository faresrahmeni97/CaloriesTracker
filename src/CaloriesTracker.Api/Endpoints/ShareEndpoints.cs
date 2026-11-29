using CaloriesTracker.Api.Extensions;
using CaloriesTracker.Api.Filters;
using CaloriesTracker.Application.Dtos.Shares;
using CaloriesTracker.Application.Interfaces.Security;
using CaloriesTracker.Application.Interfaces.Services;

namespace CaloriesTracker.Api.Endpoints;

internal static class OwnerHelp
{
    public const string Text =
        "Sans `ownerId` : votre propre suivi. Avec `ownerId` : le suivi d'un autre utilisateur qui vous a donné accès " +
        "(lecture pour GET, « lecture + saisie » pour PUT et DELETE), sinon 403.";
}

public static class ShareEndpoints
{
    public static IEndpointRouteBuilder MapShareEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/shares")
            .WithTags("Shares")
            .RequireAuthorization();

        group.MapGet("/", async (IShareService shares, ICurrentUser user, CancellationToken ct) =>
                Results.Ok(await shares.GetOverviewAsync(user.RequireId(), ct)))
            .WithName("GetShares")
            .WithSummary("incoming : qui voit (ou demande à voir) mon suivi. outgoing : les suivis que je vois (ou demande à voir).")
            .Produces<SharesOverviewDto>();

        group.MapPost("/requests", async (RequestShareRequest request, IShareService shares, ICurrentUser user, CancellationToken ct) =>
                Results.Created("/api/shares", await shares.RequestAsync(user.RequireId(), request, ct)))
            // Limité comme l'authentification : la route révèle si un email a un compte.
            .RequireRateLimiting(RateLimitingExtensions.AuthPolicy)
            .WithValidation<RequestShareRequest>()
            .WithName("RequestShare")
            .WithSummary("Demande l'accès au suivi du compte qui porte cet email. Il devra accepter.")
            .Produces<ShareDto>(StatusCodes.Status201Created)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);

        group.MapPost("/{id:guid}/accept", async (Guid id, SetSharePermissionRequest request, IShareService shares, ICurrentUser user, CancellationToken ct) =>
                Results.Ok(await shares.AcceptAsync(user.RequireId(), id, request, ct)))
            .WithValidation<SetSharePermissionRequest>()
            .WithName("AcceptShare")
            .WithSummary("Accepte une demande reçue, avec le niveau d'accès choisi (read ou readWrite).")
            .Produces<ShareDto>()
            .ProducesProblem(StatusCodes.Status404NotFound);

        group.MapPut("/{id:guid}", async (Guid id, SetSharePermissionRequest request, IShareService shares, ICurrentUser user, CancellationToken ct) =>
                Results.Ok(await shares.SetPermissionAsync(user.RequireId(), id, request, ct)))
            .WithValidation<SetSharePermissionRequest>()
            .WithName("SetSharePermission")
            .WithSummary("Change le niveau d'accès d'un partage accepté (propriétaire uniquement).")
            .Produces<ShareDto>()
            .ProducesProblem(StatusCodes.Status404NotFound);

        group.MapDelete("/{id:guid}", async (Guid id, IShareService shares, ICurrentUser user, CancellationToken ct) =>
            {
                await shares.DeleteAsync(user.RequireId(), id, ct);
                return Results.NoContent();
            })
            .WithName("DeleteShare")
            .WithSummary("Refuse ou retire un accès (propriétaire), annule une demande ou quitte un suivi (lecteur).")
            .Produces(StatusCodes.Status204NoContent)
            .ProducesProblem(StatusCodes.Status404NotFound);

        return app;
    }
}
