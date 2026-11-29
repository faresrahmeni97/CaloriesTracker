using System.Security.Claims;
using System.Text.Encodings.Web;
using CaloriesTracker.Application.Interfaces.Services;
using CaloriesTracker.Application.Services;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;

namespace CaloriesTracker.Api.Extensions;

/// <summary>
/// Authentifie une clé d'accès personnelle (`Authorization: Bearer ct_...`).
/// Limité à /mcp : une clé qui fuite ne peut ni créer d'autres clés ni changer le mot de passe.
/// </summary>
public sealed class ApiKeyAuthenticationHandler(
    IOptionsMonitor<AuthenticationSchemeOptions> options,
    ILoggerFactory logger,
    UrlEncoder encoder,
    IApiKeyService apiKeys) : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    public const string SchemeName = "ApiKey";
    private const string BearerPrefix = "Bearer ";

    public static bool AppliesTo(HttpRequest request) =>
        request.Path.StartsWithSegments(McpExtensions.Route) &&
        TryGetSecret(request, out _);

    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        if (!TryGetSecret(Request, out var secret))
            return AuthenticateResult.NoResult();

        var principal = await apiKeys.AuthenticateAsync(secret, Context.RequestAborted);
        if (principal is null)
            return AuthenticateResult.Fail("Clé d'accès invalide, expirée ou révoquée.");

        // Mêmes claims que le JWT (voir AuthExtensions : NameClaimType = sub, RoleClaimType = role).
        var identity = new ClaimsIdentity(
            [
                new Claim("sub", principal.UserId.ToString()),
                new Claim("email", principal.Email),
                new Claim("role", principal.Role)
            ],
            SchemeName, nameType: "sub", roleType: "role");

        return AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(identity), SchemeName));
    }

    private static bool TryGetSecret(HttpRequest request, out string secret)
    {
        secret = string.Empty;
        var header = request.Headers.Authorization.ToString();
        if (!header.StartsWith(BearerPrefix, StringComparison.OrdinalIgnoreCase)) return false;

        var candidate = header[BearerPrefix.Length..].Trim();
        if (!candidate.StartsWith(ApiKeyService.SecretPrefix, StringComparison.Ordinal)) return false;

        secret = candidate;
        return true;
    }
}
