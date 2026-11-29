using CaloriesTracker.Domain.Entities;

namespace CaloriesTracker.Application.Interfaces.Repositories;

public interface ITrackingShareRepository
{
    /// <summary>Partage où l'utilisateur est propriétaire ou lecteur, avec les deux comptes chargés.</summary>
    Task<TrackingShare?> GetForUserAsync(Guid userId, Guid id, CancellationToken ct = default);
    Task<TrackingShare?> GetBetweenAsync(Guid ownerId, Guid viewerId, CancellationToken ct = default);
    Task<IReadOnlyList<TrackingShare>> ListForUserAsync(Guid userId, CancellationToken ct = default);
    void Add(TrackingShare share);
    void Remove(TrackingShare share);
}
