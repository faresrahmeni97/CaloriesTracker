namespace CaloriesTracker.Application.Interfaces.Security;

/// <summary>
/// Détermine à quel suivi s'applique une requête : celui de l'appelant par défaut,
/// ou celui d'ownerId si l'appelant y a accès (partage accepté).
/// </summary>
public interface ITrackingAccess
{
    /// <summary>Id du propriétaire à lire, sinon ForbiddenException.</summary>
    Task<Guid> ReadAsync(Guid? ownerId, CancellationToken ct = default);
    /// <summary>Id du propriétaire à modifier (partage en lecture + saisie), sinon ForbiddenException.</summary>
    Task<Guid> WriteAsync(Guid? ownerId, CancellationToken ct = default);
}
