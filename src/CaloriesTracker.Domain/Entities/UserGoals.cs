using CaloriesTracker.Domain.Common;

namespace CaloriesTracker.Domain.Entities;

/// <summary>Objectifs définis à l'onboarding (une ligne par utilisateur).</summary>
public class UserGoals : BaseEntity
{
    public const int DefaultStepsGoal = 10_000;

    public Guid UserId { get; set; }
    public User? User { get; set; }

    /// <summary>Plafond de calories mangées par jour.</summary>
    public int DailyCaloriesMax { get; set; }
    /// <summary>Objectif de calories actives brûlées par jour.</summary>
    public int ActiveCaloriesGoal { get; set; }
    /// <summary>Objectif de pas par jour.</summary>
    public int StepsGoal { get; set; } = DefaultStepsGoal;
    /// <summary>Métabolisme de base + dépense hors sport (optionnel, sert à estimer le déficit).</summary>
    public int? MaintenanceCalories { get; set; }

    public int ProteinMinG { get; set; }
    public int FiberMinG { get; set; }
    public int? CarbsMaxG { get; set; }
    public int? FatMaxG { get; set; }

    public decimal InitialWeightKg { get; set; }
    public decimal? TargetWeightKg { get; set; }
    public int? HeightCm { get; set; }
    public DateOnly StartDate { get; set; }
}
