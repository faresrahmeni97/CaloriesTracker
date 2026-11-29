using CaloriesTracker.Domain.Entities;

namespace CaloriesTracker.Application.Interfaces.Repositories;

public interface IRefreshTokenRepository
{
    Task<RefreshToken?> GetByHashAsync(string tokenHash, CancellationToken ct = default);
    Task RevokeAllForUserAsync(Guid userId, DateTime revokedAt, CancellationToken ct = default);
    void Add(RefreshToken token);
}
