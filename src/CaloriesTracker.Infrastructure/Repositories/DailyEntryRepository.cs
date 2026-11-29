using CaloriesTracker.Application.Interfaces.Repositories;
using CaloriesTracker.Domain.Entities;
using CaloriesTracker.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace CaloriesTracker.Infrastructure.Repositories;

public sealed class DailyEntryRepository(AppDbContext db) : IDailyEntryRepository
{
    public Task<DailyEntry?> GetByDateAsync(Guid userId, DateOnly date, CancellationToken ct = default) =>
        db.DailyEntries.FirstOrDefaultAsync(e => e.UserId == userId && e.Date == date, ct);

    public async Task<IReadOnlyList<DailyEntry>> GetRangeAsync(Guid userId, DateOnly from, DateOnly to, CancellationToken ct = default) =>
        await db.DailyEntries.AsNoTracking()
            .Where(e => e.UserId == userId && e.Date >= from && e.Date <= to)
            .OrderBy(e => e.Date)
            .ToListAsync(ct);

    public async Task<IReadOnlyList<DateOnly>> GetLoggedDatesAsync(Guid userId, DateOnly from, DateOnly to, CancellationToken ct = default) =>
        await db.DailyEntries.AsNoTracking()
            .Where(e => e.UserId == userId && e.Date >= from && e.Date <= to)
            .Select(e => e.Date)
            .ToListAsync(ct);

    public void Add(DailyEntry entry) => db.DailyEntries.Add(entry);

    public void Remove(DailyEntry entry) => db.DailyEntries.Remove(entry);
}
