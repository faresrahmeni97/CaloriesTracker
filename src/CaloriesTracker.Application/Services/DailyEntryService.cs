using CaloriesTracker.Application.Dtos.Entries;
using CaloriesTracker.Application.Exceptions;
using CaloriesTracker.Application.Interfaces.Repositories;
using CaloriesTracker.Application.Interfaces.Services;
using CaloriesTracker.Application.Localization;
using CaloriesTracker.Application.Mappings;
using CaloriesTracker.Domain.Entities;

namespace CaloriesTracker.Application.Services;

public sealed class DailyEntryService(
    IDailyEntryRepository entries,
    IUnitOfWork unitOfWork,
    TimeProvider clock) : IDailyEntryService
{
    internal const int MaxRangeDays = 400;

    public async Task<IReadOnlyList<DailyEntryDto>> GetRangeAsync(Guid userId, DateOnly from, DateOnly to, CancellationToken ct = default)
    {
        EnsureRange(from, to);
        var list = await entries.GetRangeAsync(userId, from, to, ct);
        return list.Select(e => e.ToDto()).ToList();
    }

    public async Task<DailyEntryDto?> GetByDateAsync(Guid userId, DateOnly date, CancellationToken ct = default)
    {
        var entry = await entries.GetByDateAsync(userId, date, ct);
        return entry?.ToDto();
    }

    public async Task<(DailyEntryDto Entry, bool Created)> UpsertAsync(Guid userId, DateOnly date, UpsertDailyEntryRequest request, CancellationToken ct = default)
    {
        var entry = await entries.GetByDateAsync(userId, date, ct);
        var created = entry is null;

        if (entry is null)
        {
            entry = new DailyEntry { UserId = userId, Date = date };
            entries.Add(entry);
        }
        else
        {
            entry.UpdatedAt = clock.GetUtcNow().UtcDateTime;
        }

        entry.Apply(request);
        await unitOfWork.SaveChangesAsync(ct);
        return (entry.ToDto(), created);
    }

    public async Task<(DailyEntryDto Entry, bool Created)> SetStepsAsync(Guid userId, DateOnly date, int steps, CancellationToken ct = default)
    {
        var entry = await entries.GetByDateAsync(userId, date, ct);
        var created = entry is null;

        if (entry is null)
        {
            // Les repas viendront plus tard : la journée commence avec ses seuls pas.
            entry = new DailyEntry { UserId = userId, Date = date };
            entries.Add(entry);
        }
        else
        {
            entry.UpdatedAt = clock.GetUtcNow().UtcDateTime;
        }

        entry.Steps = steps;
        await unitOfWork.SaveChangesAsync(ct);
        return (entry.ToDto(), created);
    }

    public async Task DeleteAsync(Guid userId, DateOnly date, CancellationToken ct = default)
    {
        var entry = await entries.GetByDateAsync(userId, date, ct)
                    ?? throw new NotFoundException(Lang.T($"Aucune saisie pour le {date:yyyy-MM-dd}.", $"No entry for {date:yyyy-MM-dd}."));
        entries.Remove(entry);
        await unitOfWork.SaveChangesAsync(ct);
    }

    internal static void EnsureRange(DateOnly from, DateOnly to)
    {
        if (from > to)
            throw new ValidationException("from", Lang.T("La date de début doit précéder la date de fin.", "The start date must precede the end date."));
        if (to.DayNumber - from.DayNumber > MaxRangeDays)
            throw new ValidationException("to", Lang.T($"Intervalle limité à {MaxRangeDays} jours.", $"Range limited to {MaxRangeDays} days."));
    }
}
