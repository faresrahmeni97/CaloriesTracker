using System.ComponentModel;
using CaloriesTracker.Application.Dtos.Achievements;
using CaloriesTracker.Application.Dtos.Auth;
using CaloriesTracker.Application.Dtos.Entries;
using CaloriesTracker.Application.Dtos.Goals;
using CaloriesTracker.Application.Dtos.Stats;
using CaloriesTracker.Application.Dtos.Weights;
using CaloriesTracker.Application.Exceptions;
using CaloriesTracker.Application.Interfaces.Security;
using CaloriesTracker.Application.Interfaces.Services;
using CaloriesTracker.Application.Parsing;
using CaloriesTracker.Domain.Enums;
using FluentValidation;
using ModelContextProtocol;
using ModelContextProtocol.Server;
using AppValidationException = CaloriesTracker.Application.Exceptions.ValidationException;

namespace CaloriesTracker.Api.Mcp;

/// <summary>
/// Outils MCP : mêmes actions que l'application web, sur les données de l'utilisateur authentifié
/// ou d'un utilisateur qui lui a partagé son suivi (paramètre ownerId).
/// Chaque outil passe par les mêmes services et validateurs que l'API REST.
/// </summary>
[McpServerToolType]
public sealed class CaloriesTools(
    IAuthService auth,
    IGoalsService goals,
    IDailyEntryService entries,
    IWeightService weights,
    IStatsService stats,
    IAchievementService achievements,
    IShareService shares,
    ITrackingAccess access,
    ICurrentUser user,
    IServiceProvider services)
{
    private const string DateHelp = "Date au format yyyy-MM-dd.";
    private const string OwnerHelp =
        "Id d'un autre utilisateur dont vous consultez le suivi (voir list_shared_profiles). Absent : votre propre suivi.";

    // ── Profil et objectifs ────────────────────────────────────────────────

    [McpServerTool(Name = "get_profile", ReadOnly = true)]
    [Description("Profil de l'utilisateur connecté, avec ses objectifs (null tant que l'onboarding n'est pas fait).")]
    public Task<object> GetProfile(CancellationToken ct) =>
        Run<object>(async () =>
        {
            var me = await auth.GetMeAsync(user.RequireId(), ct);
            GoalsDto? currentGoals = me.OnboardingCompleted ? await goals.GetAsync(me.Id, ct) : null;
            return new { user = me, goals = currentGoals };
        });

    [McpServerTool(Name = "get_goals", ReadOnly = true)]
    [Description("Objectifs : calories max, calories actives, pas par jour, protéines min, fibres min, poids de départ et cible.")]
    public Task<GoalsDto> GetGoals([Description(OwnerHelp)] Guid? ownerId = null, CancellationToken ct = default) =>
        Run(async () => await goals.GetAsync(await access.ReadAsync(ownerId, ct), ct));

    [McpServerTool(Name = "set_goals", Idempotent = true)]
    [Description("Crée (onboarding) ou remplace les objectifs. Tous les champs sont réécrits : lisez d'abord get_goals pour modifier une valeur.")]
    public Task<GoalsDto> SetGoals(
        [Description("Calories max par jour (500-10000).")] int dailyCaloriesMax,
        [Description("Objectif de calories actives brûlées par jour (0-5000).")] int activeCaloriesGoal,
        [Description("Protéines minimum par jour, en g.")] int proteinMinG,
        [Description("Fibres minimum par jour, en g.")] int fiberMinG,
        [Description("Poids de départ en kg (25-400).")] decimal initialWeightKg,
        [Description("Calories de maintenance, si connues.")] int? maintenanceCalories = null,
        [Description("Glucides max par jour, en g.")] int? carbsMaxG = null,
        [Description("Lipides max par jour, en g.")] int? fatMaxG = null,
        [Description("Poids cible en kg.")] decimal? targetWeightKg = null,
        [Description("Taille en cm.")] int? heightCm = null,
        [Description("Date de début du suivi (yyyy-MM-dd) ; aujourd'hui par défaut à la création.")] DateOnly? startDate = null,
        [Description("Objectif de pas par jour (1000-100000). Absent : inchangé (10 000 à la création).")] int? stepsGoal = null,
        CancellationToken ct = default) =>
        Run(() => goals.UpsertAsync(user.RequireId(), Validated(new UpsertGoalsRequest(
            dailyCaloriesMax, activeCaloriesGoal, maintenanceCalories, proteinMinG, fiberMinG,
            carbsMaxG, fatMaxG, initialWeightKg, targetWeightKg, heightCm, startDate, stepsGoal)), ct));

    [McpServerTool(Name = "set_steps_goal", Idempotent = true)]
    [Description("Change seulement l'objectif de pas par jour (10 000 par défaut), sans toucher aux autres objectifs.")]
    public Task<GoalsDto> SetStepsGoal(
        [Description("Pas par jour (1000-100000).")] int stepsGoal,
        CancellationToken ct = default) =>
        Run(async () =>
        {
            var userId = user.RequireId();
            var g = await goals.GetAsync(userId, ct);
            return await goals.UpsertAsync(userId, Validated(new UpsertGoalsRequest(
                g.DailyCaloriesMax, g.ActiveCaloriesGoal, g.MaintenanceCalories, g.ProteinMinG, g.FiberMinG,
                g.CarbsMaxG, g.FatMaxG, g.InitialWeightKg, g.TargetWeightKg, g.HeightCm, g.StartDate, stepsGoal)), ct);
        });

    [McpServerTool(Name = "list_shared_profiles", ReadOnly = true)]
    [Description("Utilisateurs qui vous ont donné accès à leur suivi (ownerId à passer aux autres outils) et niveau : " +
                 "Read = consultation, ReadWrite = consultation et saisie. Les demandes se gèrent dans l'application web.")]
    public Task<object> ListSharedProfiles(CancellationToken ct) =>
        Run<object>(async () =>
        {
            var overview = await shares.GetOverviewAsync(user.RequireId(), ct);
            return overview.Outgoing
                .Where(s => s.Status == ShareStatus.Accepted)
                .Select(s => new { ownerId = s.Owner.Id, s.Owner.DisplayName, s.Owner.Email, s.Permission })
                .ToList();
        });

    // ── Journées ───────────────────────────────────────────────────────────

    [McpServerTool(Name = "get_day", ReadOnly = true)]
    [Description("Journée saisie à cette date (totaux et description), ou null s'il n'y a pas de saisie.")]
    public Task<DailyEntryDto?> GetDay([Description(DateHelp)] DateOnly date, [Description(OwnerHelp)] Guid? ownerId = null, CancellationToken ct = default) =>
        Run(async () => await entries.GetByDateAsync(await access.ReadAsync(ownerId, ct), date, ct));

    [McpServerTool(Name = "list_days", ReadOnly = true)]
    [Description("Journées saisies entre deux dates incluses (400 jours max). C'est le journal de l'application.")]
    public Task<IReadOnlyList<DailyEntryDto>> ListDays(
        [Description("Début, " + DateHelp)] DateOnly from,
        [Description("Fin incluse, " + DateHelp)] DateOnly to,
        [Description(OwnerHelp)] Guid? ownerId = null,
        CancellationToken ct = default) =>
        Run(async () => await entries.GetRangeAsync(await access.ReadAsync(ownerId, ct), from, to, ct));

    [McpServerTool(Name = "save_day", Idempotent = true)]
    [Description("Crée ou remplace la journée (une seule ligne par date). Tous les champs sont réécrits, sauf les pas " +
                 "qui restent inchangés s'ils sont absents. Pour enregistrer le tableau d'un repas tel que Claude le produit, " +
                 "préférez save_day_from_text ; pour les pas seuls, log_steps.")]
    public Task<object> SaveDay(
        [Description(DateHelp)] DateOnly date,
        [Description("Calories mangées.")] int caloriesEaten,
        [Description("Calories actives brûlées.")] int caloriesBurned,
        [Description("Protéines en g.")] decimal proteinG,
        [Description("Glucides en g.")] decimal carbsG,
        [Description("Lipides en g.")] decimal fatG,
        [Description("Fibres en g.")] decimal fiberG,
        [Description("Détail de la journée (tableau des repas, notes).")] string? description = null,
        [Description("Nombre de pas de la journée. Absent : celui déjà saisi est conservé.")] int? steps = null,
        [Description(OwnerHelp)] Guid? ownerId = null,
        CancellationToken ct = default) =>
        Run<object>(async () =>
        {
            var userId = await access.WriteAsync(ownerId, ct);
            steps ??= (await entries.GetByDateAsync(userId, date, ct))?.Steps;
            var request = Validated(new UpsertDailyEntryRequest(
                caloriesEaten, caloriesBurned, proteinG, carbsG, fatG, fiberG, description, steps));
            var (entry, created) = await entries.UpsertAsync(userId, date, request, ct);
            return new { created, entry };
        });

    [McpServerTool(Name = "log_steps", Idempotent = true)]
    [Description("Enregistre ou remplace le nombre de pas d'une date, sans toucher aux repas. " +
                 "Crée la journée si elle n'existe pas encore (les repas pourront être ajoutés ensuite).")]
    public Task<object> LogSteps(
        [Description(DateHelp)] DateOnly date,
        [Description("Nombre de pas (0-200000).")] int steps,
        [Description(OwnerHelp)] Guid? ownerId = null,
        CancellationToken ct = default) =>
        Run<object>(async () =>
        {
            var request = Validated(new UpdateStepsRequest(steps));
            var (entry, created) = await entries.SetStepsAsync(await access.WriteAsync(ownerId, ct), date, request.Steps, ct);
            return new { created, entry };
        });

    [McpServerTool(Name = "parse_meal_text", ReadOnly = true)]
    [Description("Lit un tableau de repas (| Aliment | kcal | Prot | Gluc | Lip |) et renvoie les totaux trouvés, " +
                 "sans rien enregistrer. Les champs absents du texte valent null.")]
    public ParsedMealTotals ParseMealText([Description("Tableau et notes tels que Claude les a produits.")] string text) =>
        MealTextParser.Extract(text);

    [McpServerTool(Name = "save_day_from_text", Idempotent = true)]
    [Description("Enregistre une journée à partir du tableau de repas : calories, protéines, glucides et lipides viennent " +
                 "de la ligne « Total journée », les fibres de « Fibres estimées ~9 / 30 g », les calories actives de " +
                 "« 900 kcal actives brûlées », les pas de « 12 345 pas ». Le texte complet est conservé comme description. " +
                 "Les valeurs non trouvées gardent celles de la journée existante (0 sinon) et sont listées dans notFound.")]
    public Task<object> SaveDayFromText(
        [Description(DateHelp)] DateOnly date,
        [Description("Tableau et notes de la journée.")] string text,
        [Description("Calories actives brûlées, si absentes du texte.")] int? caloriesBurned = null,
        [Description("Nombre de pas, s'il est absent du texte. Absent des deux : celui déjà saisi est conservé.")] int? steps = null,
        [Description(OwnerHelp)] Guid? ownerId = null,
        CancellationToken ct = default) =>
        Run<object>(async () =>
        {
            var userId = await access.WriteAsync(ownerId, ct);
            var parsed = MealTextParser.Extract(text);
            var existing = await entries.GetByDateAsync(userId, date, ct);

            var notFound = new List<string>();
            T Pick<T>(string field, T? found, T? current, T zero) where T : struct
            {
                if (found is { } value) return value;
                notFound.Add(field);
                return current ?? zero;
            }

            var request = Validated(new UpsertDailyEntryRequest(
                Pick("caloriesEaten", parsed.CaloriesEaten, existing?.CaloriesEaten, 0),
                caloriesBurned ?? Pick("caloriesBurned", parsed.CaloriesBurned, existing?.CaloriesBurned, 0),
                Pick("proteinG", parsed.ProteinG, existing?.ProteinG, 0m),
                Pick("carbsG", parsed.CarbsG, existing?.CarbsG, 0m),
                Pick("fatG", parsed.FatG, existing?.FatG, 0m),
                Pick("fiberG", parsed.FiberG, existing?.FiberG, 0m),
                text,
                steps ?? parsed.Steps ?? existing?.Steps));

            var (entry, created) = await entries.UpsertAsync(userId, date, request, ct);
            return new { created, notFound, entry };
        });

    [McpServerTool(Name = "delete_day", Destructive = true, Idempotent = true)]
    [Description("Supprime la journée saisie à cette date.")]
    public Task<string> DeleteDay([Description(DateHelp)] DateOnly date, [Description(OwnerHelp)] Guid? ownerId = null, CancellationToken ct = default) =>
        Run(async () =>
        {
            await entries.DeleteAsync(await access.WriteAsync(ownerId, ct), date, ct);
            return $"Journée du {date:yyyy-MM-dd} supprimée.";
        });

    // ── Poids ──────────────────────────────────────────────────────────────

    [McpServerTool(Name = "list_weights", ReadOnly = true)]
    [Description("Pesées entre deux dates incluses, avec leur composition corporelle éventuelle (IMC, masse grasse, muscle, etc.).")]
    public Task<IReadOnlyList<WeightLogDto>> ListWeights(
        [Description("Début, " + DateHelp)] DateOnly from,
        [Description("Fin incluse, " + DateHelp)] DateOnly to,
        [Description(OwnerHelp)] Guid? ownerId = null,
        CancellationToken ct = default) =>
        Run(async () => await weights.GetRangeAsync(await access.ReadAsync(ownerId, ct), from, to, ct));

    [McpServerTool(Name = "log_weight", Idempotent = true)]
    [Description("Enregistre ou remplace la pesée d'une date, avec si possible la composition corporelle d'une balance " +
                 "impédancemètre (Huawei Scale, Withings…). Si l'utilisateur envoie une capture d'écran de son relevé, lisez " +
                 "chaque mesure dans l'image et passez-la ici (date du relevé, pas celle d'aujourd'hui). Une mesure absente " +
                 "garde la valeur déjà enregistrée ce jour-là. Ignorez la section « Body composition » en kg (eau, protéines, " +
                 "graisse) : seules les mesures ci-dessous sont stockées.")]
    public Task<object> LogWeight(
        [Description(DateHelp)] DateOnly date,
        [Description("Poids en kg (25-400).")] decimal weightKg,
        [Description("IMC / BMI.")] decimal? bmi = null,
        [Description("Masse grasse en % (« Body fat percentage »).")] decimal? bodyFatPct = null,
        [Description("Muscle squelettique en kg (« Skeletal muscle »).")] decimal? skeletalMuscleKg = null,
        [Description("Graisse viscérale, niveau (« Visceral fat »).")] decimal? visceralFat = null,
        [Description("Métabolisme de base en kcal/jour (« Basal metabolism »).")] int? basalMetabolismKcal = null,
        [Description("Eau corporelle en % (« Body water »).")] decimal? bodyWaterPct = null,
        [Description("Masse osseuse / minéraux osseux en kg (« Bone mineral content »).")] decimal? boneMassKg = null,
        [Description("Protéines en % (« Protein »).")] decimal? proteinPct = null,
        [Description("Masse non grasse en kg (« Fat-free mass »).")] decimal? fatFreeMassKg = null,
        [Description("Fréquence cardiaque en bpm (« Heart rate »).")] int? heartRateBpm = null,
        [Description(OwnerHelp)] Guid? ownerId = null,
        CancellationToken ct = default) =>
        Run<object>(async () =>
        {
            var request = Validated(new UpsertWeightRequest(weightKg, bmi, bodyFatPct, skeletalMuscleKg, visceralFat,
                basalMetabolismKcal, bodyWaterPct, boneMassKg, proteinPct, fatFreeMassKg, heartRateBpm));
            var (log, created) = await weights.UpsertAsync(await access.WriteAsync(ownerId, ct), date, request, ct);
            return new { created, weight = log };
        });

    [McpServerTool(Name = "parse_weight_text", ReadOnly = true)]
    [Description("Lit un relevé de balance collé en texte (« BMI 30.2 », « Body fat percentage 42.2% », « Basal metabolism " +
                 "1,434 kcal/d »…, en français ou en anglais) et renvoie les mesures trouvées, sans rien enregistrer. " +
                 "Les mesures absentes valent null.")]
    public ParsedWeighIn ParseWeightText([Description("Texte du relevé.")] string text) =>
        WeighInTextParser.Extract(text);

    [McpServerTool(Name = "log_weight_from_text", Idempotent = true)]
    [Description("Enregistre la pesée d'une date à partir d'un relevé de balance en texte (voir parse_weight_text). " +
                 "Le poids est obligatoire : dans le texte ou en paramètre. Les mesures non trouvées gardent la valeur déjà " +
                 "enregistrée ce jour-là et sont listées dans notFound.")]
    public Task<object> LogWeightFromText(
        [Description(DateHelp)] DateOnly date,
        [Description("Texte du relevé.")] string text,
        [Description("Poids en kg, s'il est absent du texte.")] decimal? weightKg = null,
        [Description(OwnerHelp)] Guid? ownerId = null,
        CancellationToken ct = default) =>
        Run<object>(async () =>
        {
            var p = WeighInTextParser.Extract(text);
            var weight = p.WeightKg ?? weightKg
                         ?? throw new AppValidationException(nameof(weightKg), "Poids introuvable dans le texte : passez weightKg.");

            var notFound = new List<string>();
            T? Track<T>(string field, T? value) where T : struct
            {
                if (value is null) notFound.Add(field);
                return value;
            }

            var request = Validated(new UpsertWeightRequest(weight,
                Track("bmi", p.Bmi), Track("bodyFatPct", p.BodyFatPct), Track("skeletalMuscleKg", p.SkeletalMuscleKg),
                Track("visceralFat", p.VisceralFat), Track("basalMetabolismKcal", p.BasalMetabolismKcal),
                Track("bodyWaterPct", p.BodyWaterPct), Track("boneMassKg", p.BoneMassKg), Track("proteinPct", p.ProteinPct),
                Track("fatFreeMassKg", p.FatFreeMassKg), Track("heartRateBpm", p.HeartRateBpm)));
            var (log, created) = await weights.UpsertAsync(await access.WriteAsync(ownerId, ct), date, request, ct);
            return new { created, notFound, weight = log };
        });

    [McpServerTool(Name = "delete_weight", Destructive = true, Idempotent = true)]
    [Description("Supprime la pesée d'une date.")]
    public Task<string> DeleteWeight([Description(DateHelp)] DateOnly date, [Description(OwnerHelp)] Guid? ownerId = null, CancellationToken ct = default) =>
        Run(async () =>
        {
            await weights.DeleteAsync(await access.WriteAsync(ownerId, ct), date, ct);
            return $"Pesée du {date:yyyy-MM-dd} supprimée.";
        });

    // ── Statistiques ───────────────────────────────────────────────────────

    [McpServerTool(Name = "get_stats", ReadOnly = true)]
    [Description("KPIs, moyennes, déficit estimé, série de jours et points de graphique pour une période (écran Résumé et Tendances).")]
    public Task<StatsDto> GetStats(
        [Description("week, month, sixMonths ou year.")] string period,
        [Description("Une date dans la période voulue (yyyy-MM-dd) ; la période en cours par défaut.")] DateOnly? date = null,
        [Description("Date du jour côté utilisateur (yyyy-MM-dd), pour la série de jours consécutifs.")] DateOnly? today = null,
        [Description(OwnerHelp)] Guid? ownerId = null,
        CancellationToken ct = default) =>
        Run(async () =>
        {
            if (!Enum.TryParse<StatsPeriod>(period, ignoreCase: true, out var parsed) || !Enum.IsDefined(parsed))
                throw new AppValidationException(nameof(period), $"Valeurs possibles : {string.Join(", ", Enum.GetNames<StatsPeriod>())}.");
            return await stats.GetAsync(await access.ReadAsync(ownerId, ct), parsed, date, today, ct);
        });

    [McpServerTool(Name = "get_achievements", ReadOnly = true)]
    [Description("Trophées (gagnés, avec leur date et leur nombre, ou en cours avec current / target) et records personnels " +
                 "sur tout l'historique : de quoi féliciter ou motiver l'utilisateur.")]
    public Task<AchievementsDto> GetAchievements(
        [Description("Date du jour côté utilisateur (yyyy-MM-dd).")] DateOnly? today = null,
        [Description(OwnerHelp)] Guid? ownerId = null,
        CancellationToken ct = default) =>
        Run(async () => await achievements.GetAsync(await access.ReadAsync(ownerId, ct), today, ct));

    // ── Outils internes ────────────────────────────────────────────────────

    /// <summary>Applique les mêmes règles que le filtre de validation de l'API REST.</summary>
    private T Validated<T>(T request) where T : class
    {
        var result = ((IValidator<T>)services.GetService(typeof(IValidator<T>))!).Validate(request);
        if (!result.IsValid)
            throw new AppValidationException(result.ToDictionary());
        return request;
    }

    /// <summary>
    /// Les services lèvent des AppException (introuvable, validation…). Le SDK ne renvoie le message d'une
    /// exception au client que pour une McpException ; sinon il le masque derrière une erreur générique.
    /// </summary>
    private static async Task<T> Run<T>(Func<Task<T>> action)
    {
        try
        {
            return await action();
        }
        catch (AppValidationException e)
        {
            var details = e.Errors.SelectMany(kv => kv.Value.Select(msg => $"{kv.Key} : {msg}"));
            throw new McpException(string.Join(" ", details));
        }
        catch (AppException e)
        {
            throw new McpException(e.Message);
        }
    }
}
