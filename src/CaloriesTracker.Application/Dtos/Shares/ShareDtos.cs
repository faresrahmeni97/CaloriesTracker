using CaloriesTracker.Domain.Enums;

namespace CaloriesTracker.Application.Dtos.Shares;

public sealed record ShareUserDto(Guid Id, string DisplayName, string Email);

public sealed record ShareDto(
    Guid Id,
    ShareUserDto Owner,
    ShareUserDto Viewer,
    ShareStatus Status,
    SharePermission Permission,
    DateTime CreatedAt,
    DateTime? RespondedAt);

/// <summary>Incoming : qui voit (ou demande à voir) mon suivi. Outgoing : les suivis que je vois (ou demande à voir).</summary>
public sealed record SharesOverviewDto(IReadOnlyList<ShareDto> Incoming, IReadOnlyList<ShareDto> Outgoing);

/// <summary>Demande d'accès au suivi du compte qui porte cet email. Permission = niveau souhaité, l'autre décide.</summary>
public sealed record RequestShareRequest(string Email, SharePermission Permission = SharePermission.Read);

/// <summary>Niveau accordé, à l'acceptation ou lors d'une modification.</summary>
public sealed record SetSharePermissionRequest(SharePermission Permission);
