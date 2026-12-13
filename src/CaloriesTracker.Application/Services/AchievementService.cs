using System.Globalization;
using CaloriesTracker.Application.Dtos.Achievements;
using CaloriesTracker.Application.Interfaces.Repositories;
using CaloriesTracker.Application.Interfaces.Services;
using CaloriesTracker.Application.Localization;
using CaloriesTracker.Domain.Entities;

namespace CaloriesTracker.Application.Services;

/// <summary>
/// Trophées et records, recalculés sur tout l'historique à chaque appel : une ligne par jour,
/// quelques centaines de lignes au plus, rien à stocker ni à synchroniser.
/// « Journée parfaite » = les trois anneaux fermés : calories sous le plafond, protéines et fibres au minimum.
/// « Journée complète » = les cinq objectifs du jour : la journée parfaite, plus les calories actives et les pas.
/// Les défis de semaine portent sur 7 jours d'affilée (pas besoin d'attendre le lundi) et se regagnent
/// à chaque nouvelle tranche de 7 jours de la même série.
/// Certains trophées sont personnels : réservés à un seul compte (<see cref="WijdenEmail"/>), invisibles pour les autres.
/// Titres et descriptions dans la langue de la requête (<see cref="Lang"/>) ; les unités restent
/// des identifiants français (« jours », « pas »…) que les clients traduisent à l'affichage.
/// </summary>
public sealed class AchievementService(
    IDailyEntryRepository entries,
    IWeightLogRepository weights,
    IUserGoalsRepository goalsRepository,
    IUserRepository users,
    TimeProvider clock) : IAchievementService
{
    private static readonly DateOnly MinDate = new(2000, 1, 1);
    private static readonly DateOnly MaxDate = new(2100, 12, 31);

    private const string Activity = "activity";
    private const string Steps = "steps";
    private const string Challenge = "challenge";
    private const string Consistency = "consistency";
    private const string Nutrition = "nutrition";
    private const string Weight = "weight";

    private readonly record struct Point(DateOnly Date, double Value);

    /// <summary>Trophées personnels : l'e-mail (normalisé) du seul compte qui peut les gagner.</summary>
    private const string WijdenEmail = "wijden70@gmail.com";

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
        var goalText = stepsGoal.ToString("N0", CultureInfo.CurrentCulture);

        bool UnderMax(DailyEntry e) => goals is not null && e.CaloriesEaten > 0 && e.CaloriesEaten <= goals.DailyCaloriesMax;
        bool ProteinMet(DailyEntry e) => goals is not null && goals.ProteinMinG > 0 && e.ProteinG >= goals.ProteinMinG;
        bool FiberMet(DailyEntry e) => goals is not null && goals.FiberMinG > 0 && e.FiberG >= goals.FiberMinG;
        bool BurnMet(DailyEntry e) => activeGoal > 0 && e.CaloriesBurned >= activeGoal;
        Func<DailyEntry, bool>[] dailyGoals = [UnderMax, ProteinMet, FiberMet, BurnMet, StepsMet];
        int GoalsMet(DailyEntry e) => dailyGoals.Count(goal => goal(e));
        bool FullDay(DailyEntry e) => GoalsMet(e) == dailyGoals.Length;
        var fullDays = days.Where(FullDay).Select(e => e.Date).ToList();

        var badges = new List<AchievementDto>
        {
            // Activité : le feu
            Milestone("burn-first", Activity, Lang.T("Première flamme", "First flame"), Lang.T("Atteindre une première fois l'objectif de calories actives.", "Reach your active calories goal for the first time."), burnMet, 1, "jour"),
            Multiplier(days, 2, activeGoal),
            Multiplier(days, 3, activeGoal),
            Multiplier(days, 4, activeGoal),
            Repeatable("burn-1000", Activity, Lang.T("Brasier", "Blaze"), Lang.T("Brûler 1 000 kcal actives en une journée.", "Burn 1,000 active kcal in a single day."),
                days.Where(e => e.CaloriesBurned >= 1000).Select(e => e.Date).ToList(), bestBurn, 1000, "kcal"),
            Milestone("burn-goal-100", Activity, Lang.T("100 objectifs actifs", "100 active goals"), Lang.T("Atteindre 100 fois l'objectif de calories actives.", "Reach your active calories goal 100 times."), burnMet, 100, "jours"),
            Milestone("burn-total-10k", Activity, Lang.T("10 000 kcal brûlées", "10,000 kcal burned"), Lang.T("Cumuler 10 000 kcal actives.", "Burn 10,000 active kcal in total."), burnedTotal, 10_000, "kcal"),
            Milestone("burn-total-100k", Activity, Lang.T("100 000 kcal brûlées", "100,000 kcal burned"), Lang.T("Cumuler 100 000 kcal actives.", "Burn 100,000 active kcal in total."), burnedTotal, 100_000, "kcal"),

            // Pas
            Milestone("steps-first", Steps, Lang.T("Objectif de pas", "Steps goal"), Lang.T($"Faire {goalText} pas en une journée.", $"Walk {goalText} steps in a single day."), stepsMet, 1, "jour"),
            Milestone("steps-streak-30", Steps, Lang.T("Mois en marche", "Month on the move"), Lang.T($"Atteindre {goalText} pas 30 jours d'affilée.", $"Reach {goalText} steps 30 days in a row."), stepsRuns, 30, "jours"),
            Milestone("steps-goal-30", Steps, Lang.T("30 objectifs de pas", "30 steps goals"), Lang.T("Atteindre 30 fois l'objectif de pas.", "Reach your steps goal 30 times."), stepsMet, 30, "jours"),
            Milestone("steps-goal-100", Steps, Lang.T("100 objectifs de pas", "100 steps goals"), Lang.T("Atteindre 100 fois l'objectif de pas.", "Reach your steps goal 100 times."), stepsMet, 100, "jours"),
            StepsAverageWeek(days, 8_000, Lang.T("Semaine à 8 000 pas de moyenne", "8,000-step average week")),
            StepsAverageWeek(days, 10_000, Lang.T("Semaine à 10 000 pas de moyenne", "10,000-step average week")),
            StepsAverageWeek(days, 12_000, Lang.T("Semaine à 12 000 pas de moyenne", "12,000-step average week")),
            StepsAverageWeek(days, 15_000, Lang.T("Semaine à 15 000 pas de moyenne", "15,000-step average week")),
            StepsAverageWeek(days, 20_000, Lang.T("Semaine à 20 000 pas de moyenne", "20,000-step average week")),
            StepsInADay("steps-15k", Lang.T("Grand marcheur", "Great walker"), 15_000, days, bestSteps),
            StepsInADay("steps-20k", Lang.T("Randonneur", "Hiker"), 20_000, days, bestSteps),
            StepsInADay("steps-30k", Lang.T("Ultra-marcheur", "Ultra walker"), 30_000, days, bestSteps),
            Milestone("steps-total-100k", Steps, Lang.T("100 000 pas", "100,000 steps"), Lang.T("Cumuler 100 000 pas.", "Walk 100,000 steps in total."), stepsTotal, 100_000, "pas"),
            Milestone("steps-total-1m", Steps, Lang.T("Un million de pas", "A million steps"), Lang.T("Cumuler 1 000 000 de pas.", "Walk 1,000,000 steps in total."), stepsTotal, 1_000_000, "pas"),

            // Défis : les objectifs du jour tenus ensemble, ou toute une semaine
            Repeatable("full-day", Challenge, Lang.T("Journée complète", "Complete day"),
                Lang.T("Atteindre les cinq objectifs du jour : calories, protéines, fibres, calories actives et pas.", "Reach all five daily goals: calories, protein, fiber, active calories and steps."),
                fullDays, days.Count == 0 ? 0 : days.Max(GoalsMet), dailyGoals.Length, "objectifs"),
            Week("week-under-max", Lang.T("Semaine sous le plafond", "Week under the cap"), Lang.T($"Rester sous {goals?.DailyCaloriesMax ?? 0:N0} kcal 7 jours d'affilée.", $"Stay under {goals?.DailyCaloriesMax ?? 0:N0} kcal 7 days in a row."), days, UnderMax),
            Week("week-protein", Lang.T("Semaine protéinée", "Protein week"), Lang.T($"Atteindre {goals?.ProteinMinG ?? 0} g de protéines 7 jours d'affilée.", $"Reach {goals?.ProteinMinG ?? 0} g of protein 7 days in a row."), days, ProteinMet),
            Week("week-fiber", Lang.T("Semaine riche en fibres", "Fiber-rich week"), Lang.T($"Atteindre {goals?.FiberMinG ?? 0} g de fibres 7 jours d'affilée.", $"Reach {goals?.FiberMinG ?? 0} g of fiber 7 days in a row."), days, FiberMet),
            Week("week-burn", Lang.T("Semaine active", "Active week"), Lang.T($"Brûler {activeGoal:N0} kcal actives 7 jours d'affilée.", $"Burn {activeGoal:N0} active kcal 7 days in a row."), days, BurnMet),
            Week("week-steps", Lang.T("Semaine en marche", "Week on the move"), Lang.T($"Faire {goalText} pas 7 jours d'affilée.", $"Walk {goalText} steps 7 days in a row."), days, StepsMet),
            StepsFullWeek(days, 10_000),
            Week("perfect-week", Lang.T("Semaine parfaite", "Perfect week"), Lang.T("Fermer les trois anneaux 7 jours d'affilée.", "Close all three rings 7 days in a row."), days, Perfect),
            Week("full-week", Lang.T("Semaine complète", "Complete week"), Lang.T("Atteindre les cinq objectifs du jour 7 jours d'affilée.", "Reach all five daily goals 7 days in a row."), days, FullDay),

            // Régularité
            Milestone("first-day", Consistency, Lang.T("Premier pas", "First step"), Lang.T("Saisir une première journée.", "Log your first day."), logged, 1, "jour"),
            Milestone("streak-7", Consistency, Lang.T("Série de 7 jours", "7-day streak"), Lang.T("Saisir 7 jours d'affilée.", "Log 7 days in a row."), streaks, 7, "jours"),
            Milestone("streak-30", Consistency, Lang.T("Série de 30 jours", "30-day streak"), Lang.T("Saisir 30 jours d'affilée.", "Log 30 days in a row."), streaks, 30, "jours"),
            Milestone("streak-100", Consistency, Lang.T("Série de 100 jours", "100-day streak"), Lang.T("Saisir 100 jours d'affilée.", "Log 100 days in a row."), streaks, 100, "jours"),
            Milestone("days-50", Consistency, Lang.T("50 journées", "50 days"), Lang.T("Saisir 50 journées au total.", "Log 50 days in total."), logged, 50, "jours"),
            Milestone("days-365", Consistency, Lang.T("Une année de suivi", "A year of tracking"), Lang.T("Saisir 365 journées au total.", "Log 365 days in total."), logged, 365, "jours"),

            // Nutrition : les anneaux
            Repeatable("perfect-day", Nutrition, Lang.T("Journée parfaite", "Perfect day"), Lang.T("Fermer les trois anneaux : calories, protéines et fibres.", "Close all three rings: calories, protein and fiber."),
                perfectDays.Select(e => e.Date).ToList(), perfectDays.Count > 0 ? 1 : 0, 1, "jour"),
            Milestone("perfect-10", Nutrition, Lang.T("10 journées parfaites", "10 perfect days"), Lang.T("Fermer les trois anneaux 10 fois.", "Close all three rings 10 times."), perfectCount, 10, "jours"),
            Milestone("perfect-100", Nutrition, Lang.T("Anneaux fermés 100 fois", "Rings closed 100 times"), Lang.T("Fermer les trois anneaux 100 fois.", "Close all three rings 100 times."), perfectCount, 100, "jours"),
            Milestone("protein-30", Nutrition, Lang.T("Protéines au rendez-vous", "Protein on point"), Lang.T("Atteindre 30 fois l'objectif de protéines.", "Reach your protein goal 30 times."),
                Running(days, e => goals is not null && e.ProteinG >= goals.ProteinMinG), 30, "jours"),
            Milestone("fiber-30", Nutrition, Lang.T("Fibres au rendez-vous", "Fiber on point"), Lang.T("Atteindre 30 fois l'objectif de fibres.", "Reach your fiber goal 30 times."),
                Running(days, e => goals is not null && goals.FiberMinG > 0 && e.FiberG >= goals.FiberMinG), 30, "jours"),
        };

        // Poids : perte mesurée depuis le poids de départ
        if (goals is not null)
        {
            var lost = weighIns.Select(w => new Point(w.Date, (double)(goals.InitialWeightKg - w.WeightKg))).ToList();
            badges.Add(Milestone("weight-1", Weight, Lang.T("Premier kilo", "First kilo"), Lang.T("Perdre 1 kg depuis le début.", "Lose 1 kg since the start."), lost, 1, "kg"));
            badges.Add(Milestone("weight-5", Weight, "−5 kg", Lang.T("Perdre 5 kg depuis le début.", "Lose 5 kg since the start."), lost, 5, "kg"));
            badges.Add(Milestone("weight-10", Weight, "−10 kg", Lang.T("Perdre 10 kg depuis le début.", "Lose 10 kg since the start."), lost, 10, "kg"));
            if (goals.TargetWeightKg is { } target && target < goals.InitialWeightKg)
                badges.Add(Milestone("weight-target", Weight, Lang.T("Objectif de poids", "Weight goal"), Lang.T($"Atteindre {target:0.#} kg.", $"Reach {target:0.#} kg."),
                    lost, (double)(goals.InitialWeightKg - target), "kg"));
        }

        // Trophées personnels
        var owner = await users.GetByIdAsync(userId, ct);
        if (owner?.Email == WijdenEmail)
            badges.Add(Repeatable("wijden-17k", Steps, Lang.T("17K de Wijden", "Wijden's 17K"),
                Lang.T("Faire 17 000 pas en une journée. Un trophée rien que pour toi, Wijden.", "Walk 17,000 steps in a single day. A trophy just for you, Wijden."),
                days.Where(e => e.Steps >= 17_000).Select(e => e.Date).ToList(), bestSteps, 17_000, "pas"));

        var records = new List<PersonalRecordDto>
        {
            Best("max-burn", Lang.T("Calories actives en un jour", "Active calories in a day"), days.Select(e => new Point(e.Date, e.CaloriesBurned)), "kcal"),
            Best("best-week-burn", Lang.T("Semaine la plus active", "Most active week"),
                days.GroupBy(e => StartOfWeek(e.Date)).Select(g => new Point(g.Key, g.Sum(e => e.CaloriesBurned))), "kcal"),
            Best("max-steps", Lang.T("Pas en un jour", "Steps in a day"), days.Select(e => new Point(e.Date, e.Steps ?? 0)), "pas"),
            Best("best-week-steps", Lang.T("Semaine la plus marchée", "Most steps in a week"),
                days.GroupBy(e => StartOfWeek(e.Date)).Select(g => new Point(g.Key, g.Sum(e => e.Steps ?? 0))), "pas"),
            Best("longest-steps-streak", Lang.T("Série objectif de pas", "Steps goal streak"), stepsRuns, "jours"),
            Best("longest-streak", Lang.T("Plus longue série", "Longest streak"), streaks, "jours"),
            Best("longest-perfect", Lang.T("Série de journées parfaites", "Perfect days streak"), perfectRuns, "jours"),
            Lowest("lowest-weight", Lang.T("Poids le plus bas", "Lowest weight"), weighIns.Select(w => new Point(w.Date, (double)w.WeightKg)), "kg"),
        };
        if (goals?.MaintenanceCalories is { } maintenance)
            records.Add(Best("best-deficit", Lang.T("Plus gros déficit", "Biggest deficit"),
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

    private static readonly string[] Flames = ["", "", "Double flamme", "Triple flamme", "Quadruple flamme"];
    private static readonly string[] FlamesEn = ["", "", "Double flame", "Triple flame", "Quadruple flame"];

    private static AchievementDto Multiplier(IReadOnlyList<DailyEntry> days, int factor, int activeGoal)
    {
        var target = Math.Max(1, activeGoal * factor);
        var hits = activeGoal > 0 ? days.Where(e => e.CaloriesBurned >= target).Select(e => e.Date).ToList() : [];
        var best = days.Count == 0 ? 0 : days.Max(e => e.CaloriesBurned);
        return Repeatable($"burn-{factor * 100}", Activity, Lang.IsEnglish ? FlamesEn[factor] : Flames[factor],
            Lang.T($"Brûler {factor} fois l'objectif de calories actives en une journée ({factor * 100}\u00A0%).", $"Burn {factor} times your active calories goal in a single day ({factor * 100}%)."), hits, best, target, "kcal");
    }

    /// <summary>
    /// Semaine (lundi–dimanche) à <paramref name="target"/> pas par jour en moyenne, soit 7 × target pas cumulés :
    /// un jour sans pas saisis compte pour zéro. Gagné le jour où le cumul franchit le seuil, regagné chaque semaine.
    /// Identifiant : steps-avg-8k, steps-avg-10k…
    /// </summary>
    private static AchievementDto StepsAverageWeek(IReadOnlyList<DailyEntry> days, int target, string title)
    {
        var hits = new List<DateOnly>();
        var best = 0d;
        foreach (var week in days.GroupBy(e => StartOfWeek(e.Date)))
        {
            var total = 0;
            DateOnly? hit = null;
            foreach (var e in week.OrderBy(e => e.Date))
            {
                total += e.Steps ?? 0;
                if (hit is null && total >= target * 7) hit = e.Date;
            }
            if (hit is { } date) hits.Add(date);
            best = Math.Max(best, total / 7d);
        }
        var text = target.ToString("N0", CultureInfo.CurrentCulture);
        return Repeatable($"steps-avg-{target / 1000}k", Steps, title,
            Lang.T($"Faire en moyenne {text} pas par jour sur une semaine, du lundi au dimanche (un jour sans pas compte pour zéro).", $"Average {text} steps a day over a week, Monday to Sunday (a day without steps counts as zero)."),
            hits, Math.Round(best), target, "pas/j");
    }

    /// <summary>
    /// Semaine étoilée : <paramref name="target"/> pas chacun des sept jours d'une semaine, du lundi au dimanche.
    /// Gagnée le dimanche, regagnée chaque semaine où c'est le cas ; la progression montre le meilleur nombre
    /// de jours d'une même semaine. Identifiant : week-steps-10k.
    /// </summary>
    private static AchievementDto StepsFullWeek(IReadOnlyList<DailyEntry> days, int target)
    {
        var hits = new List<DateOnly>();
        var best = 0;
        foreach (var week in days.GroupBy(e => StartOfWeek(e.Date)))
        {
            var met = week.Where(e => e.Steps >= target).ToList();
            if (met.Count == 7) hits.Add(met.Max(e => e.Date));
            best = Math.Max(best, met.Count);
        }
        var text = target.ToString("N0", CultureInfo.CurrentCulture);
        return Repeatable($"week-steps-{target / 1000}k", Challenge, Lang.T("Semaine étoilée", "Starry week"),
            Lang.T($"Faire {text} pas chaque jour d'une semaine, du lundi au dimanche.", $"Walk {text} steps every day of a week, Monday to Sunday."),
            hits, best, 7, "jours");
    }

    private static AchievementDto StepsInADay(string id, string title, int target, IReadOnlyList<DailyEntry> days, int best) =>
        Repeatable(id, Steps, title, Lang.T($"Faire {target:N0} pas en une journée.", $"Walk {target:N0} steps in a single day."),
            days.Where(e => e.Steps >= target).Select(e => e.Date).ToList(), best, target, "pas");

    /// <summary>Défi de semaine : gagné le 7e jour d'affilée, puis le 14e, le 21e… de la même série.</summary>
    private static AchievementDto Week(string id, string title, string description,
        IReadOnlyList<DailyEntry> days, Func<DailyEntry, bool> predicate)
    {
        var runs = Runs(days, predicate);
        var hits = runs.Where(p => p.Value % 7 == 0).Select(p => p.Date).ToList();
        var best = runs.Count == 0 ? 0 : runs.Max(p => p.Value);
        return Repeatable(id, Challenge, title, description, hits, best, 7, "jours");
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
