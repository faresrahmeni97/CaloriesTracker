using CaloriesTracker.Application.Interfaces.Repositories;
using CaloriesTracker.Domain.Entities;
using CaloriesTracker.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace CaloriesTracker.Infrastructure.Repositories;

public sealed class TrackingShareRepository(AppDbContext db) : ITrackingShareRepository
{
    public Task<TrackingShare?> GetForUserAsync(Guid userId, Guid id, CancellationToken ct = default) =>
        WithUsers().FirstOrDefaultAsync(s => s.Id == id && (s.OwnerId == userId || s.ViewerId == userId), ct);

    public Task<TrackingShare?> GetBetweenAsync(Guid ownerId, Guid viewerId, CancellationToken ct = default) =>
        db.TrackingShares.FirstOrDefaultAsync(s => s.OwnerId == ownerId && s.ViewerId == viewerId, ct);

    public async Task<IReadOnlyList<TrackingShare>> ListForUserAsync(Guid userId, CancellationToken ct = default) =>
        await WithUsers().AsNoTracking()
            .Where(s => s.OwnerId == userId || s.ViewerId == userId)
            .OrderByDescending(s => s.CreatedAt)
            .ToListAsync(ct);

    public void Add(TrackingShare share) => db.TrackingShares.Add(share);

    public void Remove(TrackingShare share) => db.TrackingShares.Remove(share);

    private IQueryable<TrackingShare> WithUsers() =>
        db.TrackingShares.Include(s => s.Owner).Include(s => s.Viewer);
}
