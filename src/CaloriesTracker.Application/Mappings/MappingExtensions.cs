using CaloriesTracker.Application.Dtos.Auth;
using CaloriesTracker.Application.Dtos.Entries;
using CaloriesTracker.Application.Dtos.Goals;
using CaloriesTracker.Application.Dtos.Weights;
using CaloriesTracker.Domain.Entities;

namespace CaloriesTracker.Application.Mappings;

public static class MappingExtensions
{
    public static UserDto ToDto(this User user, bool onboardingCompleted) =>
        new(user.Id, user.Email, user.DisplayName, user.Role.ToString(), user.Language, onboardingCompleted, user.CreatedAt);

    public static GoalsDto ToDto(this UserGoals g) =>
        new(g.DailyCaloriesMax, g.ActiveCaloriesGoal, g.StepsGoal, g.MaintenanceCalories, g.ProteinMinG, g.FiberMinG,
            g.CarbsMaxG, g.FatMaxG, g.InitialWeightKg, g.TargetWeightKg, g.HeightCm, g.StartDate, g.UpdatedAt);

    public static DailyEntryDto ToDto(this DailyEntry e) =>
        new(e.Id, e.Date, e.CaloriesEaten, e.CaloriesBurned, e.ProteinG, e.CarbsG, e.FatG, e.FiberG,
            e.Steps, e.Description, e.CreatedAt, e.UpdatedAt);

    public static WeightLogDto ToDto(this WeightLog w) =>
        new(w.Id, w.Date, w.WeightKg, w.Bmi, w.BodyFatPct, w.SkeletalMuscleKg, w.VisceralFat, w.BasalMetabolismKcal,
            w.BodyWaterPct, w.BoneMassKg, w.ProteinPct, w.FatFreeMassKg, w.HeartRateBpm);

    /// <summary>Le poids est toujours réécrit ; une mesure de composition absente garde l'ancienne valeur.</summary>
    public static void Apply(this WeightLog w, UpsertWeightRequest r)
    {
        w.WeightKg = r.WeightKg;
        w.Bmi = r.Bmi ?? w.Bmi;
        w.BodyFatPct = r.BodyFatPct ?? w.BodyFatPct;
        w.SkeletalMuscleKg = r.SkeletalMuscleKg ?? w.SkeletalMuscleKg;
        w.VisceralFat = r.VisceralFat ?? w.VisceralFat;
        w.BasalMetabolismKcal = r.BasalMetabolismKcal ?? w.BasalMetabolismKcal;
        w.BodyWaterPct = r.BodyWaterPct ?? w.BodyWaterPct;
        w.BoneMassKg = r.BoneMassKg ?? w.BoneMassKg;
        w.ProteinPct = r.ProteinPct ?? w.ProteinPct;
        w.FatFreeMassKg = r.FatFreeMassKg ?? w.FatFreeMassKg;
        w.HeartRateBpm = r.HeartRateBpm ?? w.HeartRateBpm;
    }

    public static void Apply(this UserGoals g, UpsertGoalsRequest r, DateOnly defaultStart)
    {
        g.DailyCaloriesMax = r.DailyCaloriesMax;
        g.ActiveCaloriesGoal = r.ActiveCaloriesGoal;
        // Absent : on garde l'objectif en place (10 000 pas pour un nouveau compte).
        if (r.StepsGoal is { } stepsGoal) g.StepsGoal = stepsGoal;
        g.MaintenanceCalories = r.MaintenanceCalories;
        g.ProteinMinG = r.ProteinMinG;
        g.FiberMinG = r.FiberMinG;
        g.CarbsMaxG = r.CarbsMaxG;
        g.FatMaxG = r.FatMaxG;
        g.InitialWeightKg = r.InitialWeightKg;
        g.TargetWeightKg = r.TargetWeightKg;
        g.HeightCm = r.HeightCm;
        g.StartDate = r.StartDate ?? (g.StartDate == default ? defaultStart : g.StartDate);
    }

    public static void Apply(this DailyEntry e, UpsertDailyEntryRequest r)
    {
        e.CaloriesEaten = r.CaloriesEaten;
        e.CaloriesBurned = r.CaloriesBurned;
        e.ProteinG = r.ProteinG;
        e.CarbsG = r.CarbsG;
        e.FatG = r.FatG;
        e.FiberG = r.FiberG;
        e.Steps = r.Steps;
        e.Description = string.IsNullOrWhiteSpace(r.Description) ? null : r.Description.Trim();
    }
}
