using CaloriesTracker.Domain.Entities;

namespace CaloriesTracker.Application.Interfaces.Repositories;

public interface IApiKeyRepository
{
    Task<ApiKey?> GetByHashAsync(string keyHash, CancellationToken ct = default);
    Task<ApiKey?> GetByIdAsync(Guid userId, Guid id, CancellationToken ct = default);
    Task<IReadOnlyList<ApiKey>> ListAsync(Guid userId, CancellationToken ct = default);
    Task<int> CountActiveAsync(Guid userId, DateTime utcNow, CancellationToken ct = default);
    void Add(ApiKey key);
}
