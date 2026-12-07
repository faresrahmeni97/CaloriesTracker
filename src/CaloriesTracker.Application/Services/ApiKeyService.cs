using CaloriesTracker.Application.Dtos.ApiKeys;
using CaloriesTracker.Application.Exceptions;
using CaloriesTracker.Application.Interfaces.Repositories;
using CaloriesTracker.Application.Interfaces.Security;
using CaloriesTracker.Application.Interfaces.Services;
using CaloriesTracker.Application.Localization;
using CaloriesTracker.Domain.Entities;

namespace CaloriesTracker.Application.Services;

public sealed class ApiKeyService(
    IApiKeyRepository keys,
    IUnitOfWork unitOfWork,
    IJwtTokenService tokens,
    TimeProvider clock) : IApiKeyService
{
    public const string SecretPrefix = "ct_";
    internal const int MaxActiveKeys = 10;
    private const int PrefixLength = 8;
    private static readonly TimeSpan LastUsedGranularity = TimeSpan.FromMinutes(10);

    public async Task<IReadOnlyList<ApiKeyDto>> ListAsync(Guid userId, CancellationToken ct = default) =>
        (await keys.ListAsync(userId, ct)).Select(ToDto).ToList();

    public async Task<CreatedApiKeyDto> CreateAsync(Guid userId, CreateApiKeyRequest request, CancellationToken ct = default)
    {
        var now = clock.GetUtcNow().UtcDateTime;
        if (await keys.CountActiveAsync(userId, now, ct) >= MaxActiveKeys)
            throw new ConflictException(Lang.T($"Limite de {MaxActiveKeys} clés actives atteinte : révoquez-en une.", $"Limit of {MaxActiveKeys} active keys reached: revoke one."));

        var secret = SecretPrefix + tokens.GenerateRefreshToken();
        var key = new ApiKey
        {
            UserId = userId,
            Name = request.Name.Trim(),
            Prefix = secret[..PrefixLength],
            KeyHash = tokens.HashToken(secret),
            ExpiresAt = request.ExpiresInDays is { } days ? now.AddDays(days) : null
        };
        keys.Add(key);
        await unitOfWork.SaveChangesAsync(ct);
        return new CreatedApiKeyDto(ToDto(key), secret);
    }

    public async Task RevokeAsync(Guid userId, Guid id, CancellationToken ct = default)
    {
        var key = await keys.GetByIdAsync(userId, id, ct) ?? throw new NotFoundException(Lang.T("Clé introuvable.", "Key not found."));
        if (key.RevokedAt is not null) return;

        var now = clock.GetUtcNow().UtcDateTime;
        key.RevokedAt = now;
        key.UpdatedAt = now;
        await unitOfWork.SaveChangesAsync(ct);
    }

    public async Task<ApiKeyPrincipal?> AuthenticateAsync(string secret, CancellationToken ct = default)
    {
        if (!secret.StartsWith(SecretPrefix, StringComparison.Ordinal)) return null;

        var key = await keys.GetByHashAsync(tokens.HashToken(secret), ct);
        var now = clock.GetUtcNow().UtcDateTime;
        if (key?.User is null || !key.IsActive(now)) return null;

        // Évite une écriture en base à chaque appel d'outil.
        if (key.LastUsedAt is null || now - key.LastUsedAt > LastUsedGranularity)
        {
            key.LastUsedAt = now;
            await unitOfWork.SaveChangesAsync(ct);
        }

        return new ApiKeyPrincipal(key.UserId, key.User.Email, key.User.Role.ToString());
    }

    private static ApiKeyDto ToDto(ApiKey k) =>
        new(k.Id, k.Name, k.Prefix, k.CreatedAt, k.ExpiresAt, k.LastUsedAt, k.RevokedAt);
}
