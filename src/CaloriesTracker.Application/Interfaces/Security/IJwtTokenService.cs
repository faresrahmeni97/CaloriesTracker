using CaloriesTracker.Domain.Entities;

namespace CaloriesTracker.Application.Interfaces.Security;

public interface IJwtTokenService
{
    (string Token, DateTime ExpiresAt) CreateAccessToken(User user);
    string GenerateRefreshToken();
    string HashToken(string token);
    TimeSpan RefreshTokenLifetime { get; }
}
