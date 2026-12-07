using CaloriesTracker.Application.Dtos.Goals;
using CaloriesTracker.Application.Exceptions;
using CaloriesTracker.Application.Interfaces.Repositories;
using CaloriesTracker.Application.Interfaces.Services;
using CaloriesTracker.Application.Localization;
using CaloriesTracker.Application.Mappings;
using CaloriesTracker.Domain.Entities;

namespace CaloriesTracker.Application.Services;

public sealed class GoalsService(
    IUserGoalsRepository goals,
    IWeightLogRepository weights,
    IUnitOfWork unitOfWork,
    TimeProvider clock) : IGoalsService
{
    public async Task<GoalsDto> GetAsync(Guid userId, CancellationToken ct = default)
    {
        var g = await goals.GetByUserIdAsync(userId, ct)
                ?? throw new NotFoundException(Lang.T("Aucun objectif défini : terminez l'onboarding.", "No goals set: finish onboarding."));
        return g.ToDto();
    }

    public async Task<GoalsDto> UpsertAsync(Guid userId, UpsertGoalsRequest request, CancellationToken ct = default)
    {
        var now = clock.GetUtcNow().UtcDateTime;
        var today = DateOnly.FromDateTime(now);
        var g = await goals.GetByUserIdAsync(userId, ct);

        if (g is null)
        {
            g = new UserGoals { UserId = userId };
            g.Apply(request, today);
            goals.Add(g);

            // Le poids initial devient le premier point de la courbe de poids.
            if (await weights.GetByDateAsync(userId, g.StartDate, ct) is null)
                weights.Add(new WeightLog { UserId = userId, Date = g.StartDate, WeightKg = g.InitialWeightKg });
        }
        else
        {
            g.Apply(request, today);
            g.UpdatedAt = now;
        }

        await unitOfWork.SaveChangesAsync(ct);
        return g.ToDto();
    }
}
