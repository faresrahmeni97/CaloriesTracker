using CaloriesTracker.Domain.Entities;

namespace CaloriesTracker.Application.Interfaces.Repositories;

public interface IDailyEntryRepository
{
    Task<DailyEntry?> GetByDateAsync(Guid userId, DateOnly date, CancellationToken ct = default);
    Task<IReadOnlyList<DailyEntry>> GetRangeAsync(Guid userId, DateOnly from, DateOnly to, CancellationToken ct = default);
    Task<IReadOnlyList<DateOnly>> GetLoggedDatesAsync(Guid userId, DateOnly from, DateOnly to, CancellationToken ct = default);
    void Add(DailyEntry entry);
    void Remove(DailyEntry entry);
}
