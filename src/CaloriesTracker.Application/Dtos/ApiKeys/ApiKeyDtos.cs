namespace CaloriesTracker.Application.Dtos.ApiKeys;

public sealed record CreateApiKeyRequest(string Name, int? ExpiresInDays);

public sealed record ApiKeyDto(
    Guid Id,
    string Name,
    string Prefix,
    DateTime CreatedAt,
    DateTime? ExpiresAt,
    DateTime? LastUsedAt,
    DateTime? RevokedAt);

/// <summary>Réponse à la création : le secret n'est renvoyé qu'une seule fois.</summary>
public sealed record CreatedApiKeyDto(ApiKeyDto Key, string Secret);

/// <summary>Identité d'un appelant authentifié par clé.</summary>
public sealed record ApiKeyPrincipal(Guid UserId, string Email, string Role);
