using CaloriesTracker.Domain.Common;

namespace CaloriesTracker.Domain.Entities;

/// <summary>Clé d'accès personnelle (serveur MCP). Seul le hash du secret est conservé.</summary>
public class ApiKey : BaseEntity
{
    public Guid UserId { get; set; }
    public User? User { get; set; }
    public string Name { get; set; } = string.Empty;
    /// <summary>Début du secret, affiché pour reconnaître la clé dans la liste.</summary>
    public string Prefix { get; set; } = string.Empty;
    public string KeyHash { get; set; } = string.Empty;
    public DateTime? ExpiresAt { get; set; }
    public DateTime? LastUsedAt { get; set; }
    public DateTime? RevokedAt { get; set; }

    public bool IsActive(DateTime utcNow) => RevokedAt is null && (ExpiresAt is null || ExpiresAt > utcNow);
}
