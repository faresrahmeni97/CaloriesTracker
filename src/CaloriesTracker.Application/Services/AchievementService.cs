using System.Globalization;
using CaloriesTracker.Application.Dtos.Achievements;
using CaloriesTracker.Application.Interfaces.Repositories;
using CaloriesTracker.Application.Interfaces.Services;
using CaloriesTracker.Domain.Entities;

namespace CaloriesTracker.Application.Services;

/// <summary>
/// Trophées et records, recalculés sur tout l'historique à chaque appel : une ligne par jour,
/// quelques centaines de lignes au plus, rien à stocker ni à synchroniser.
/// « Journée parfaite » = les trois anneaux fermés : calories sous le plafond, protéines et fibres au minimum.
/// </summary>
public sealed class AchievementService(
    IDailyEntryRepository entries,
    IWeightLogRepository weights,
    IUserGoalsRepository goalsRepository,
    TimeProvider clock) : IAchievementService
{
    private static readonly DateOnly MinDate = new(2000, 1, 1);
    private static readonly DateOnly MaxDate = new(2100, 12, 31);

    private static readonly CultureInfo French = CultureInfo.GetCultureInfo("fr-FR");

    private const string Activity = "activity";
    private const string Steps = "steps";
    private const string Consistency = "consistency";
    private const string Nutrition = "nutrition";
    private const string Weight = "weight";

    private readonly record struct Point(DateOnly Date, double Value);

    public async Task<AchievementsDto> GetAsync(Guid userId, DateOnly? today, CancellationToken ct = default)
    {
        var todayDate = today ?? DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime);
        var goals = await goalsRepository.GetByUserIdAsync(userId, ct);
        var days = (await entries.GetRangeAsync(userId, MinDate, MaxDate, ct))
            .Where(e => e.Date <= todayDate).OrderBy(e => e.Date).ToList();
        var weighIns = (await weights.GetRangeAsync(userId, MinDate, MaxDate, ct))
            .Where(w => w.Date <= todayDate).OrderBy(w => w.Date).ToList();

        bool Perfect(DailyEntry e) => goals is not null && e.CaloriesEaten > 0 && e.CaloriesEaten <= goals.DailyCaloriesMax
                                      && e.ProteinG >= goals.ProteinMinG && e.FiberG >= goals.FiberMinG;
        var activeGoal = goals?.ActiveCaloriesGoal ?? 0;

        var logged = Running(days, _ => true);
        var streaks = Runs(days, _ => true);
        var perfectDays = days.Where(Perfect).ToList();
        var perfectCount = Running(days, Perfect);
        var perfectRuns = Runs(days, Perfect);
        var burnMet = Running(days, e => activeGoal > 0 && e.CaloriesBurned >= activeGoal);
        var burnedTotal = Cumulative(days, e => e.CaloriesBurned);
        var bestBurn = days.Count == 0 ? 0 : days.Max(e => e.CaloriesBurned);

        var stepsGoal = goals?.StepsGoal ?? UserGoals.DefaultStepsGoal;
        bool StepsMet(DailyEntry e) => e.Steps >= stepsGoal;
        var stepsMet = Running(days, StepsMet);
        var stepsRuns = Runs(days, StepsMet);
        var stepsTotal = Cumulative(days, e => e.Steps ?? 0);
        var bestSteps = days.Count == 0 ? 0 : days.Max(e => e.Steps ?? 0);
        var goalText = stepsGoal.ToString("N0", French);

        var badges = new List<AchievementDto>
        {
            // Activité : le feu
            Milestone("burn-first", Activity, "Première flamme", "Atteindre une première fois l'objectif de calories actives.", burnMet, 1, "jour"),
            Multiplier(days, 2, activeGoal),
            Multiplier(days, 3, activeGoal),
            Multiplier(days, 4, activeGoal),
            Repeatable("burn-1000", Activity, "Brasier", "Brûler 1 000 kcal actives en une journée.",
                days.Where(e => e.CaloriesBurned >= 1000).Select(e => e.Date).ToList(), bestBurn, 1000, "kcal"),
            Milestone("burn-goal-100", Activity, "100 objectifs actifs", "Atteindre 100 fois l'objectif de calories actives.", burnMet, 100, "jours"),
            Milestone("burn-total-10k", Activity, "10 000 kcal brûlées", "Cumuler 10 000 kcal actives.", burnedTotal, 10_000, "kcal"),
            Milestone("burn-total-100k", Activity, "100 000 kcal brûlées", "Cumuler 100 000 kcal actives.", burnedTotal, 100_000, "kcal"),

            // Pas
            Milestone("steps-first", Steps, "Objectif de pas", $"Faire {goalText} pas en une journée.", stepsMet, 1, "jour"),
            Milestone("steps-streak-7", Steps, "Semaine en marche", $"Atteindre {goalText} pas 7 jours d'affilée.", stepsRuns, 7, "jours"),
            Milestone("steps-streak-30", Steps, "Mois en marche", $"Atteindre {goalText} pas 30 jours d'affilée.", stepsRuns, 30, "jours"),
            Milestone("steps-goal-30", Steps, "30 objectifs de pas", "Atteindre 30 fois l'objectif de pas.", stepsMet, 30, "jours"),
            Milestone("steps-goal-100", Steps, "100 objectifs de pas", "Atteindre 100 fois l'objectif de pas.", stepsMet, 100, "jours"),
            StepsInADay("steps-15k", "Grand marcheur", 15_000, days, bestSteps),
            StepsInADay("steps-20k", "Randonneur", 20_000, days, bestSteps),
            StepsInADay("steps-30k", "Ultra-marcheur", 30_000, days, bestSteps),
            Milestone("steps-total-100k", Steps, "100 000 pas", "Cumuler 100 000 pas.", stepsTotal, 100_000, "pas"),
            Milestone("steps-total-1m", Steps, "Un million de pas", "Cumuler 1 000 000 de pas.", stepsTotal, 1_000_000, "pas"),

            // Régularité
            Milestone("first-day", Consistency, "Premier pas", "Saisir une première journée.", logged, 1, "jour"),
            Milestone("streak-7", Consistency, "Série de 7 jours", "Saisir 7 jours d'affilée.", streaks, 7, "jours"),
            Milestone("streak-30", Consistency, "Série de 30 jours", "Saisir 30 jours d'affilée.", streaks, 30, "jours"),
            Milestone("streak-100", Consistency, "Série de 100 jours", "Saisir 100 jours d'affilée.", streaks, 100, "jours"),
            Milestone("days-50", Consistency, "50 journées", "Saisir 50 journées au total.", logged, 50, "jours"),
            Milestone("days-365", Consistency, "Une année de suivi", "Saisir 365 journées au total.", logged, 365, "jours"),

            // Nutrition : les anneaux
            Repeatable("perfect-day", Nutrition, "Journée parfaite", "Fermer les trois anneaux : calories, protéines et fibres.",
                perfectDays.Select(e => e.Date).ToList(), perfectDays.Count > 0 ? 1 : 0, 1, "jour"),
            PerfectWeek(perfectDays.Select(e => e.Date).ToHashSet(), days, todayDate),
            Milestone("perfect-10", Nutrition, "10 journées parfaites", "Fermer les trois anneaux 10 fois.", perfectCount, 10, "jours"),
            Milestone("perfect-100", Nutrition, "Anneaux fermés 100 fois", "Fermer les trois anneaux 100 fois.", perfectCount, 100, "jours"),
            Milestone("protein-30", Nutrition, "Protéines au rendez-vous", "Atteindre 30 fois l'objectif de protéines.",
                Running(days, e => goals is not null && e.ProteinG >= goals.ProteinMinG), 30, "jours"),
            Milestone("fiber-30", Nutrition, "Fibres au rendez-vous", "Atteindre 30 fois l'objectif de fibres.",
                Running(days, e => goals is not null && goals.FiberMinG > 0 && e.FiberG >= goals.FiberMinG), 30, "jours"),
        };

        // Poids : perte mesurée depuis le poids de départ
        if (goals is not null)
        {
            var lost = weighIns.Select(w => new Point(w.Date, (double)(goals.InitialWeightKg - w.WeightKg))).ToList();
            badges.Add(Milestone("weight-1", Weight, "Premier kilo", "Perdre 1 kg depuis le début.", lost, 1, "kg"));
            badges.Add(Milestone("weight-5", Weight, "−5 kg", "Perdre 5 kg depuis le début.", lost, 5, "kg"));
            badges.Add(Milestone("weight-10", Weight, "−10 kg", "Perdre 10 kg depuis le début.", lost, 10, "kg"));
            if (goals.TargetWeightKg is { } target && target < goals.InitialWeightKg)
                badges.Add(Milestone("weight-target", Weight, "Objectif de poids", $"Atteindre {target:0.#} kg.",
                    lost, (double)(goals.InitialWeightKg - target), "kg"));
        }

        var records = new List<PersonalRecordDto>
        {
            Best("max-burn", "Calories actives en un jour", days.Select(e => new Point(e.Date, e.CaloriesBurned)), "kcal"),
            Best("best-week-burn", "Semaine la plus active",
                days.GroupBy(e => StartOfWeek(e.Date)).Select(g => new Point(g.Key, g.Sum(e => e.CaloriesBurned))), "kcal"),
            Best("max-steps", "Pas en un jour", days.Select(e => new Point(e.Date, e.Steps ?? 0)), "pas"),
            Best("best-week-steps", "Semaine la plus marchée",
                days.GroupBy(e => StartOfWeek(e.Date)).Select(g => new Point(g.Key, g.Sum(e => e.Steps ?? 0))), "pas"),
            Best("longest-steps-streak", "Série objectif de pas", stepsRuns, "jours"),
            Best("longest-streak", "Plus longue série", streaks, "jours"),
            Best("longest-perfect", "Série de journées parfaites", perfectRuns, "jours"),
            Lowest("lowest-weight", "Poids le plus bas", weighIns.Select(w => new Point(w.Date, (double)w.WeightKg)), "kg"),
        };
        if (goals?.MaintenanceCalories is { } maintenance)
            records.Add(Best("best-deficit", "Plus gros déficit",
                days.Where(e => e.CaloriesEaten > 0).Select(e => new Point(e.Date, maintenance + e.CaloriesBurned - e.CaloriesEaten)), "kcal"));

        return new AchievementsDto(
            records,
            badges,
            badges.Count(b => b.Earned),
            badges.Count,
            CurrentStreak(days, todayDate),
            perfectDays.Count);
    }

    // ── Trophées ───────────────────────────────────────────────────────────

    /// <summary>Gagné le premier jour où la série atteint la cible.</summary>
    private static AchievementDto Milestone(string id, string category, string title, string description,
        IReadOnlyList<Point> series, double target, string unit)
    {
        var hit = series.Where(p => p.Value >= target).Select(p => (DateOnly?)p.Date).FirstOrDefault();
        var best = series.Count == 0 ? 0 : series.Max(p => p.Value);
        return new AchievementDto(id, category, title, description, hit is not null, hit, hit is null ? 0 : 1,
            Math.Round(Math.Clamp(best, 0, target), 1), target, unit);
    }

    /// <summary>Gagné à chaque occurrence ; la progression montre la meilleure valeur atteinte.</summary>
    private static AchievementDto Repeatable(string id, string category, string title, string description,
        IReadOnlyList<DateOnly> occurrences, double best, double target, string unit) =>
        new(id, category, title, description, occurrences.Count > 0, occurrences.Count > 0 ? occurrences[0] : null,
            occurrences.Count, Math.Round(Math.Clamp(best, 0, target), 1), target, unit);

    private static AchievementDto Multiplier(IReadOnlyList<DailyEntry> days, int factor, int activeGoal)
    {
        var target = Math.Max(1, activeGoal * factor);
        var hits = activeGoal > 0 ? days.Where(e => e.CaloriesBurned >= target).Select(e => e.Date).ToList() : [];
        var best = days.Count == 0 ? 0 : days.Max(e => e.CaloriesBurned);
        return Repeatable($"burn-{factor * 100}", Activity, $"Objectif actif {factor * 100}\u00A0%",
            $"Brûler {factor} fois l'objectif de calories actives en une journée.", hits, best, target, "kcal");
    }

    private static AchievementDto StepsInADay(string id, string title, int target, IReadOnlyList<DailyEntry> days, int best) =>
        Repeatable(id, Steps, title, $"Faire {target.ToString("N0", French)} pas en une journée.",
            days.Where(e => e.Steps >= target).Select(e => e.Date).ToList(), best, target, "pas");

    /// <summary>Semaine du lundi au dimanche dont les sept jours sont parfaits.</summary>
    private static AchievementDto PerfectWeek(HashSet<DateOnly> perfect, IReadOnlyList<DailyEntry> days, DateOnly today)
    {
        var weeks = new List<DateOnly>();
        var best = 0;
        if (days.Count > 0)
        {
            for (var monday = StartOfWeek(days[0].Date); monday <= today; monday = monday.AddDays(7))
            {
                var count = Enumerable.Range(0, 7).Count(i => perfect.Contains(monday.AddDays(i)));
                best = Math.Max(best, count);
                if (count == 7 && monday.AddDays(6) <= today) weeks.Add(monday.AddDays(6));
            }
        }
        return Repeatable("perfect-week", Nutrition, "Semaine parfaite",
            "Fermer les trois anneaux sept jours de suite, du lundi au dimanche.", weeks, best, 7, "jours");
    }

    // ── Records ────────────────────────────────────────────────────────────

    private static PersonalRecordDto Best(string id, string title, IEnumerable<Point> points, string unit)
    {
        var best = points.Where(p => p.Value > 0).OrderByDescending(p => p.Value).ThenBy(p => p.Date).FirstOrDefault();
        return best.Value > 0 ? new(id, title, best.Value, unit, best.Date) : new(id, title, null, unit, null);
    }

    private static PersonalRecordDto Lowest(string id, string title, IEnumerable<Point> points, string unit)
    {
        var list = points.ToList();
        if (list.Count == 0) return new(id, title, null, unit, null);
        var low = list.OrderBy(p => p.Value).ThenBy(p => p.Date).First();
        return new(id, title, low.Value, unit, low.Date);
    }

    // ── Séries ─────────────────────────────────────────────────────────────

    /// <summary>Nombre cumulé de jours qui vérifient la condition, jour après jour.</summary>
    private static List<Point> Running(IReadOnlyList<DailyEntry> days, Func<DailyEntry, bool> predicate)
    {
        var count = 0;
        var result = new List<Point>();
        foreach (var e in days)
            if (predicate(e)) result.Add(new Point(e.Date, ++count));
        return result;
    }

    private static List<Point> Cumulative(IReadOnlyList<DailyEntry> days, Func<DailyEntry, double> value)
    {
        var total = 0d;
        return days.Select(e => new Point(e.Date, total += value(e))).ToList();
    }

    /// <summary>Longueur de la série de jours consécutifs qui vérifient la condition, à chaque jour.</summary>
    private static List<Point> Runs(IReadOnlyList<DailyEntry> days, Func<DailyEntry, bool> predicate)
    {
        var result = new List<Point>();
        DateOnly? previous = null;
        var run = 0;
        foreach (var e in days.Where(predicate))
        {
            run = previous is { } p && p.AddDays(1) == e.Date ? run + 1 : 1;
            previous = e.Date;
            result.Add(new Point(e.Date, run));
        }
        return result;
    }

    /// <summary>Jours saisis d'affilée jusqu'à aujourd'hui (ou hier, si aujourd'hui n'est pas encore saisi).</summary>
    private static int CurrentStreak(IReadOnlyList<DailyEntry> days, DateOnly today)
    {
        var dates = days.Select(e => e.Date).ToHashSet();
        var day = dates.Contains(today) ? today : today.AddDays(-1);
        var streak = 0;
        while (dates.Contains(day))
        {
            streak++;
            day = day.AddDays(-1);
        }
        return streak;
    }

    private static DateOnly StartOfWeek(DateOnly d) => d.AddDays(-(((int)d.DayOfWeek + 6) % 7));
}
