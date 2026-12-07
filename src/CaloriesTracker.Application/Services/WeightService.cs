using CaloriesTracker.Application.Dtos.Weights;
using CaloriesTracker.Application.Exceptions;
using CaloriesTracker.Application.Interfaces.Repositories;
using CaloriesTracker.Application.Interfaces.Services;
using CaloriesTracker.Application.Localization;
using CaloriesTracker.Application.Mappings;
using CaloriesTracker.Domain.Entities;

namespace CaloriesTracker.Application.Services;

public sealed class WeightService(
    IWeightLogRepository weights,
    IUnitOfWork unitOfWork,
    TimeProvider clock) : IWeightService
{
    public async Task<IReadOnlyList<WeightLogDto>> GetRangeAsync(Guid userId, DateOnly from, DateOnly to, CancellationToken ct = default)
    {
        DailyEntryService.EnsureRange(from, to);
        var list = await weights.GetRangeAsync(userId, from, to, ct);
        return list.Select(w => w.ToDto()).ToList();
    }

    public async Task<(WeightLogDto Log, bool Created)> UpsertAsync(Guid userId, DateOnly date, UpsertWeightRequest request, CancellationToken ct = default)
    {
        var log = await weights.GetByDateAsync(userId, date, ct);
        var created = log is null;

        if (log is null)
        {
            log = new WeightLog { UserId = userId, Date = date };
            weights.Add(log);
        }
        else
        {
            log.UpdatedAt = clock.GetUtcNow().UtcDateTime;
        }

        log.WeightKg = request.WeightKg;
        await unitOfWork.SaveChangesAsync(ct);
        return (log.ToDto(), created);
    }

    public async Task DeleteAsync(Guid userId, DateOnly date, CancellationToken ct = default)
    {
        var log = await weights.GetByDateAsync(userId, date, ct)
                  ?? throw new NotFoundException(Lang.T($"Aucune pesée le {date:yyyy-MM-dd}.", $"No weigh-in on {date:yyyy-MM-dd}."));
        weights.Remove(log);
        await unitOfWork.SaveChangesAsync(ct);
    }
}
