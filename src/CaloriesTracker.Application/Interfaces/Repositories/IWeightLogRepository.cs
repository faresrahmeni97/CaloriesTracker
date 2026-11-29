using CaloriesTracker.Domain.Entities;

namespace CaloriesTracker.Application.Interfaces.Repositories;

public interface IWeightLogRepository
{
    Task<WeightLog?> GetByDateAsync(Guid userId, DateOnly date, CancellationToken ct = default);
    Task<IReadOnlyList<WeightLog>> GetRangeAsync(Guid userId, DateOnly from, DateOnly to, CancellationToken ct = default);
    Task<WeightLog?> GetLatestOnOrBeforeAsync(Guid userId, DateOnly date, CancellationToken ct = default);
    void Add(WeightLog log);
    void Remove(WeightLog log);
}
