namespace CaloriesTracker.Application.Dtos.Goals;

public sealed record GoalsDto(
    int DailyCaloriesMax,
    int ActiveCaloriesGoal,
    int StepsGoal,
    int? MaintenanceCalories,
    int ProteinMinG,
    int FiberMinG,
    int? CarbsMaxG,
    int? FatMaxG,
    decimal InitialWeightKg,
    decimal? TargetWeightKg,
    int? HeightCm,
    DateOnly StartDate,
    DateTime? UpdatedAt);

public sealed record UpsertGoalsRequest(
    int DailyCaloriesMax,
    int ActiveCaloriesGoal,
    int? MaintenanceCalories,
    int ProteinMinG,
    int FiberMinG,
    int? CarbsMaxG,
    int? FatMaxG,
    decimal InitialWeightKg,
    decimal? TargetWeightKg,
    int? HeightCm,
    DateOnly? StartDate,
    int? StepsGoal = null);
