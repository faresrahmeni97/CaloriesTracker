using CaloriesTracker.Api.Extensions;
using CaloriesTracker.Api.Filters;
using CaloriesTracker.Application.Dtos.Auth;
using CaloriesTracker.Application.Interfaces.Security;
using CaloriesTracker.Application.Interfaces.Services;

namespace CaloriesTracker.Api.Endpoints;

public static class AuthEndpoints
{
    public static IEndpointRouteBuilder MapAuthEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/auth")
            .WithTags("Auth")
            .RequireRateLimiting(RateLimitingExtensions.AuthPolicy);

        group.MapPost("/register", async (RegisterRequest request, IAuthService auth, CancellationToken ct) =>
                Results.Ok(await auth.RegisterAsync(request, ct)))
            .WithValidation<RegisterRequest>()
            .WithName("Register")
            .Produces<AuthResponse>()
            .ProducesProblem(StatusCodes.Status409Conflict);

        group.MapPost("/login", async (LoginRequest request, IAuthService auth, CancellationToken ct) =>
                Results.Ok(await auth.LoginAsync(request, ct)))
            .WithValidation<LoginRequest>()
            .WithName("Login")
            .Produces<AuthResponse>()
            .ProducesProblem(StatusCodes.Status401Unauthorized);

        group.MapPost("/refresh", async (RefreshRequest request, IAuthService auth, CancellationToken ct) =>
                Results.Ok(await auth.RefreshAsync(request, ct)))
            .WithValidation<RefreshRequest>()
            .WithName("Refresh")
            .Produces<AuthResponse>()
            .ProducesProblem(StatusCodes.Status401Unauthorized);

        group.MapPost("/logout", async (LogoutRequest request, IAuthService auth, ICurrentUser user, CancellationToken ct) =>
            {
                await auth.LogoutAsync(user.RequireId(), request, ct);
                return Results.NoContent();
            })
            .RequireAuthorization()
            .WithValidation<LogoutRequest>()
            .WithName("Logout")
            .Produces(StatusCodes.Status204NoContent)
            .ProducesProblem(StatusCodes.Status401Unauthorized);

        group.MapGet("/me", async (IAuthService auth, ICurrentUser user, CancellationToken ct) =>
                Results.Ok(await auth.GetMeAsync(user.RequireId(), ct)))
            .RequireAuthorization()
            .WithName("Me")
            .Produces<UserDto>()
            .ProducesProblem(StatusCodes.Status401Unauthorized);

        group.MapPut("/me", async (UpdateProfileRequest request, IAuthService auth, ICurrentUser user, CancellationToken ct) =>
                Results.Ok(await auth.UpdateProfileAsync(user.RequireId(), request, ct)))
            .RequireAuthorization()
            .WithValidation<UpdateProfileRequest>()
            .WithName("UpdateProfile")
            .Produces<UserDto>()
            .ProducesProblem(StatusCodes.Status401Unauthorized);

        group.MapPost("/change-password", async (ChangePasswordRequest request, IAuthService auth, ICurrentUser user, CancellationToken ct) =>
            {
                await auth.ChangePasswordAsync(user.RequireId(), request, ct);
                return Results.NoContent();
            })
            .RequireAuthorization()
            .WithValidation<ChangePasswordRequest>()
            .WithName("ChangePassword")
            .Produces(StatusCodes.Status204NoContent)
            .ProducesProblem(StatusCodes.Status401Unauthorized);

        return app;
    }
}
