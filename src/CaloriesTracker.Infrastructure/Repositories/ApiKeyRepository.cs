using CaloriesTracker.Application.Interfaces.Repositories;
using CaloriesTracker.Domain.Entities;
using CaloriesTracker.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace CaloriesTracker.Infrastructure.Repositories;

public sealed class ApiKeyRepository(AppDbContext db) : IApiKeyRepository
{
    public Task<ApiKey?> GetByHashAsync(string keyHash, CancellationToken ct = default) =>
        db.ApiKeys.Include(k => k.User).FirstOrDefaultAsync(k => k.KeyHash == keyHash, ct);

    public Task<ApiKey?> GetByIdAsync(Guid userId, Guid id, CancellationToken ct = default) =>
        db.ApiKeys.FirstOrDefaultAsync(k => k.UserId == userId && k.Id == id, ct);

    public async Task<IReadOnlyList<ApiKey>> ListAsync(Guid userId, CancellationToken ct = default) =>
        await db.ApiKeys.AsNoTracking().Where(k => k.UserId == userId).OrderByDescending(k => k.CreatedAt).ToListAsync(ct);

    public Task<int> CountActiveAsync(Guid userId, DateTime utcNow, CancellationToken ct = default) =>
        db.ApiKeys.CountAsync(k => k.UserId == userId && k.RevokedAt == null && (k.ExpiresAt == null || k.ExpiresAt > utcNow), ct);

    public void Add(ApiKey key) => db.ApiKeys.Add(key);
}
