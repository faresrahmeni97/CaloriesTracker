using CaloriesTracker.Application.Interfaces.Repositories;
using CaloriesTracker.Domain.Entities;
using CaloriesTracker.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace CaloriesTracker.Infrastructure.Repositories;

public sealed class UserGoalsRepository(AppDbContext db) : IUserGoalsRepository
{
    public Task<UserGoals?> GetByUserIdAsync(Guid userId, CancellationToken ct = default) =>
        db.UserGoals.FirstOrDefaultAsync(g => g.UserId == userId, ct);

    public Task<bool> ExistsAsync(Guid userId, CancellationToken ct = default) =>
        db.UserGoals.AnyAsync(g => g.UserId == userId, ct);

    public void Add(UserGoals goals) => db.UserGoals.Add(goals);
}
