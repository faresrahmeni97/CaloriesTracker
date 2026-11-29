using CaloriesTracker.Domain.Entities;

namespace CaloriesTracker.Application.Interfaces.Repositories;

public interface IUserGoalsRepository
{
    Task<UserGoals?> GetByUserIdAsync(Guid userId, CancellationToken ct = default);
    Task<bool> ExistsAsync(Guid userId, CancellationToken ct = default);
    void Add(UserGoals goals);
}
