using CaloriesTracker.Application.Dtos.Stats;
using CaloriesTracker.Application.Interfaces.Repositories;
using CaloriesTracker.Application.Interfaces.Services;
using CaloriesTracker.Application.Mappings;
using CaloriesTracker.Domain.Entities;

namespace CaloriesTracker.Application.Services;

public sealed class StatsService(
    IDailyEntryRepository entries,
    IWeightLogRepository weights,
    IUserGoalsRepository goalsRepository,
    TimeProvider clock) : IStatsService
{
    /// <summary>Approximation classique : 1 kg de graisse ≈ 7 700 kcal.</summary>
    private const double KcalPerKgFat = 7700d;

    public async Task<StatsDto> GetAsync(Guid userId, StatsPeriod period, DateOnly? anchor, DateOnly? today, CancellationToken ct = default)
    {
        var todayDate = today ?? DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime);
        var anchorDate = anchor ?? todayDate;
        var (from, to, granularity) = Bounds(period, anchorDate);

        var goals = await goalsRepository.GetByUserIdAsync(userId, ct);
        var periodEntries = await entries.GetRangeAsync(userId, from, to, ct);
        var periodWeights = await weights.GetRangeAsync(userId, from, to, ct);

        var buckets = BuildBuckets(from, to, granularity)
            .Select(b => ToBucket(b.Start, b.End, periodEntries, periodWeights))
            .ToList();

        var summary = Summarize(from, to, todayDate, periodEntries, goals);
        var weight = goals is null ? null : await WeightSummaryAsync(userId, goals, periodWeights, todayDate, ct);
        var streak = await StreakAsync(userId, todayDate, ct);

        return new StatsDto(period, granularity, from, to, buckets, summary, weight, streak);
    }

    internal static (DateOnly From, DateOnly To, StatsGranularity Granularity) Bounds(StatsPeriod period, DateOnly anchor)
    {
        var monthStart = new DateOnly(anchor.Year, anchor.Month, 1);
        return period switch
        {
            StatsPeriod.Week => (StartOfWeek(anchor), StartOfWeek(anchor).AddDays(6), StatsGranularity.Day),
            StatsPeriod.Month => (monthStart, monthStart.AddMonths(1).AddDays(-1), StatsGranularity.Day),
            StatsPeriod.SixMonths => (monthStart.AddMonths(-5), monthStart.AddMonths(1).AddDays(-1), StatsGranularity.Week),
            StatsPeriod.Year => (new DateOnly(anchor.Year, 1, 1), new DateOnly(anchor.Year, 12, 31), StatsGranularity.Month),
            _ => throw new ArgumentOutOfRangeException(nameof(period))
        };
    }

    /// <summary>Semaine du lundi au dimanche.</summary>
    private static DateOnly StartOfWeek(DateOnly d) => d.AddDays(-(((int)d.DayOfWeek + 6) % 7));

    private static IEnumerable<(DateOnly Start, DateOnly End)> BuildBuckets(DateOnly from, DateOnly to, StatsGranularity granularity)
    {
        switch (granularity)
        {
            case StatsGranularity.Day:
                for (var d = from; d <= to; d = d.AddDays(1))
                    yield return (d, d);
                break;
            case StatsGranularity.Week:
                for (var s = StartOfWeek(from); s <= to; s = s.AddDays(7))
                    yield return (s < from ? from : s, s.AddDays(6) > to ? to : s.AddDays(6));
                break;
            case StatsGranularity.Month:
                for (var s = new DateOnly(from.Year, from.Month, 1); s <= to; s = s.AddMonths(1))
                    yield return (s, s.AddMonths(1).AddDays(-1));
                break;
        }
    }

    private static StatsBucketDto ToBucket(DateOnly start, DateOnly end, IReadOnlyList<DailyEntry> all, IReadOnlyList<WeightLog> allWeights)
    {
        var e = all.Where(x => x.Date >= start && x.Date <= end).ToList();
        var w = allWeights.Where(x => x.Date >= start && x.Date <= end).ToList();
        decimal? weight = w.Count == 0 ? null : Math.Round(w.Average(x => x.WeightKg), 1);

        if (e.Count == 0)
            return new StatsBucketDto(start, end, 0, 0, 0, 0, 0, 0, 0, 0, 0, weight);

        return new StatsBucketDto(
            start, end, e.Count,
            Round(e.Average(x => x.CaloriesEaten)),
            Round(e.Average(x => x.CaloriesBurned)),
            Round(e.Average(x => x.CaloriesEaten - x.CaloriesBurned)),
            Round(e.Average(x => (double)x.ProteinG)),
            Round(e.Average(x => (double)x.CarbsG)),
            Round(e.Average(x => (double)x.FatG)),
            Round(e.Average(x => (double)x.FiberG)),
            AvgSteps(e),
            weight);
    }

    private static StatsSummaryDto Summarize(DateOnly from, DateOnly to, DateOnly today, IReadOnlyList<DailyEntry> e, UserGoals? goals)
    {
        var lastCountedDay = to < today ? to : today;
        var daysInPeriod = Math.Max(0, lastCountedDay.DayNumber - from.DayNumber + 1);
        var n = e.Count;

        double Avg(Func<DailyEntry, double> f) => n == 0 ? 0 : Round(e.Average(f));

        long? deficit = goals?.MaintenanceCalories is int maintenance && n > 0
            ? e.Sum(x => (long)maintenance + x.CaloriesBurned - x.CaloriesEaten)
            : null;

        return new StatsSummaryDto(
            daysInPeriod,
            n,
            Avg(x => x.CaloriesEaten),
            Avg(x => x.CaloriesBurned),
            Avg(x => x.CaloriesEaten - x.CaloriesBurned),
            Avg(x => (double)x.ProteinG),
            Avg(x => (double)x.CarbsG),
            Avg(x => (double)x.FatG),
            Avg(x => (double)x.FiberG),
            AvgSteps(e),
            e.Sum(x => (long)(x.Steps ?? 0)),
            e.Count(x => x.Steps is not null),
            e.Sum(x => (long)x.CaloriesEaten),
            e.Sum(x => (long)x.CaloriesBurned),
            goals is null ? 0 : e.Count(x => x.CaloriesEaten <= goals.DailyCaloriesMax),
            goals is null ? 0 : e.Count(x => x.ProteinG >= goals.ProteinMinG),
            goals is null ? 0 : e.Count(x => x.FiberG >= goals.FiberMinG),
            goals is null ? 0 : e.Count(x => x.CaloriesBurned >= goals.ActiveCaloriesGoal),
            goals is null ? 0 : e.Count(x => x.Steps >= goals.StepsGoal),
            deficit,
            deficit is null ? null : Math.Round(deficit.Value / KcalPerKgFat, 2));
    }

    private async Task<WeightSummaryDto> WeightSummaryAsync(Guid userId, UserGoals goals, IReadOnlyList<WeightLog> periodWeights, DateOnly today, CancellationToken ct)
    {
        var current = await weights.GetLatestOnOrBeforeAsync(userId, today, ct);
        var previous = current is not null && HasComposition(current)
            ? await weights.GetLatestWithCompositionBeforeAsync(userId, current.Date, ct)
            : null;
        var ordered = periodWeights.OrderBy(w => w.Date).ToList();
        decimal? periodStart = ordered.FirstOrDefault()?.WeightKg;
        decimal? periodEnd = ordered.LastOrDefault()?.WeightKg;

        double? progress = null;
        if (current is not null && goals.TargetWeightKg is decimal target && target != goals.InitialWeightKg)
        {
            var pct = (double)((goals.InitialWeightKg - current.WeightKg) / (goals.InitialWeightKg - target)) * 100d;
            progress = Math.Round(Math.Clamp(pct, 0, 100), 1);
        }

        return new WeightSummaryDto(
            goals.InitialWeightKg,
            goals.TargetWeightKg,
            current?.WeightKg,
            current?.Date,
            current is null ? null : current.WeightKg - goals.InitialWeightKg,
            periodStart,
            periodEnd,
            periodStart is null || periodEnd is null ? null : periodEnd - periodStart,
            progress,
            current?.ToDto(),
            previous?.ToDto());
    }

    private static bool HasComposition(WeightLog w) =>
        w.Bmi is not null || w.BodyFatPct is not null || w.SkeletalMuscleKg is not null || w.VisceralFat is not null ||
        w.BasalMetabolismKcal is not null || w.BodyWaterPct is not null || w.BoneMassKg is not null ||
        w.ProteinPct is not null || w.FatFreeMassKg is not null || w.HeartRateBpm is not null;

    /// <summary>Jours consécutifs saisis jusqu'à aujourd'hui (ou hier si aujourd'hui n'est pas encore saisi).</summary>
    private async Task<int> StreakAsync(Guid userId, DateOnly today, CancellationToken ct)
    {
        var dates = (await entries.GetLoggedDatesAsync(userId, today.AddDays(-DailyEntryService.MaxRangeDays), today, ct)).ToHashSet();
        var day = dates.Contains(today) ? today : today.AddDays(-1);
        var streak = 0;
        while (dates.Contains(day))
        {
            streak++;
            day = day.AddDays(-1);
        }
        return streak;
    }

    private static double Round(double v) => Math.Round(v, 1);

    /// <summary>Moyenne des jours où les pas ont été saisis : un jour sans podomètre ne compte pas pour zéro.</summary>
    private static double AvgSteps(IReadOnlyList<DailyEntry> e)
    {
        var withSteps = e.Where(x => x.Steps is not null).ToList();
        return withSteps.Count == 0 ? 0 : Math.Round(withSteps.Average(x => (double)x.Steps!.Value));
    }
}
