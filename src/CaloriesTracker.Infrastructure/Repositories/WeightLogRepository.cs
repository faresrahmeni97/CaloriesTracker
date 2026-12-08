using CaloriesTracker.Application.Interfaces.Repositories;
using CaloriesTracker.Domain.Entities;
using CaloriesTracker.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace CaloriesTracker.Infrastructure.Repositories;

public sealed class WeightLogRepository(AppDbContext db) : IWeightLogRepository
{
    public Task<WeightLog?> GetByDateAsync(Guid userId, DateOnly date, CancellationToken ct = default) =>
        db.WeightLogs.FirstOrDefaultAsync(w => w.UserId == userId && w.Date == date, ct);

    public async Task<IReadOnlyList<WeightLog>> GetRangeAsync(Guid userId, DateOnly from, DateOnly to, CancellationToken ct = default) =>
        await db.WeightLogs.AsNoTracking()
            .Where(w => w.UserId == userId && w.Date >= from && w.Date <= to)
            .OrderBy(w => w.Date)
            .ToListAsync(ct);

    public Task<WeightLog?> GetLatestOnOrBeforeAsync(Guid userId, DateOnly date, CancellationToken ct = default) =>
        db.WeightLogs.AsNoTracking()
            .Where(w => w.UserId == userId && w.Date <= date)
            .OrderByDescending(w => w.Date)
            .FirstOrDefaultAsync(ct);

    public Task<WeightLog?> GetLatestWithCompositionBeforeAsync(Guid userId, DateOnly date, CancellationToken ct = default) =>
        db.WeightLogs.AsNoTracking()
            .Where(w => w.UserId == userId && w.Date < date)
            .Where(w => w.Bmi != null || w.BodyFatPct != null || w.SkeletalMuscleKg != null || w.VisceralFat != null ||
                        w.BasalMetabolismKcal != null || w.BodyWaterPct != null || w.BoneMassKg != null ||
                        w.ProteinPct != null || w.FatFreeMassKg != null || w.HeartRateBpm != null)
            .OrderByDescending(w => w.Date)
            .FirstOrDefaultAsync(ct);

    public void Add(WeightLog log) => db.WeightLogs.Add(log);

    public void Remove(WeightLog log) => db.WeightLogs.Remove(log);
}
