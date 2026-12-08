using CaloriesTracker.Application.Dtos.Weights;

namespace CaloriesTracker.Application.Dtos.Stats;

public enum StatsPeriod
{
    Week,
    Month,
    SixMonths,
    Year
}

public enum StatsGranularity
{
    Day,
    Week,
    Month
}

/// <summary>
/// Un point du graphique. Valeurs nutritionnelles = moyenne par jour saisi dans l'intervalle ;
/// pas = moyenne des seuls jours où ils ont été saisis.
/// </summary>
public sealed record StatsBucketDto(
    DateOnly Start,
    DateOnly End,
    int DaysLogged,
    double CaloriesEaten,
    double CaloriesBurned,
    double NetCalories,
    double ProteinG,
    double CarbsG,
    double FatG,
    double FiberG,
    double Steps,
    decimal? WeightKg);

public sealed record StatsSummaryDto(
    int DaysInPeriod,
    int DaysLogged,
    double AvgCaloriesEaten,
    double AvgCaloriesBurned,
    double AvgNetCalories,
    double AvgProteinG,
    double AvgCarbsG,
    double AvgFatG,
    double AvgFiberG,
    double AvgSteps,
    long TotalSteps,
    int DaysWithSteps,
    long TotalCaloriesEaten,
    long TotalCaloriesBurned,
    int DaysUnderCalorieMax,
    int DaysProteinGoalMet,
    int DaysFiberGoalMet,
    int DaysBurnGoalMet,
    int DaysStepsGoalMet,
    long? EstimatedDeficitKcal,
    double? EstimatedFatLossKg);

public sealed record WeightSummaryDto(
    decimal InitialKg,
    decimal? TargetKg,
    decimal? CurrentKg,
    DateOnly? CurrentDate,
    decimal? ChangeSinceStartKg,
    decimal? PeriodStartKg,
    decimal? PeriodEndKg,
    decimal? PeriodChangeKg,
    double? ProgressToTargetPct,
    // Dernière pesée, avec sa composition corporelle éventuelle.
    WeightLogDto? Latest = null,
    // Pesée précédente avec composition corporelle (null si la dernière n'en a pas) : de quoi afficher l'évolution entre deux relevés.
    WeightLogDto? Previous = null);

public sealed record StatsDto(
    StatsPeriod Period,
    StatsGranularity Granularity,
    DateOnly From,
    DateOnly To,
    IReadOnlyList<StatsBucketDto> Buckets,
    StatsSummaryDto Summary,
    WeightSummaryDto? Weight,
    int CurrentStreakDays);
