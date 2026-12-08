using CaloriesTracker.Domain.Common;

namespace CaloriesTracker.Domain.Entities;

/// <summary>
/// Pesée du jour. Les mesures de composition corporelle (balance impédancemètre type Huawei Scale)
/// sont facultatives : null = non mesurée.
/// </summary>
public class WeightLog : BaseEntity
{
    public Guid UserId { get; set; }
    public User? User { get; set; }
    public DateOnly Date { get; set; }
    public decimal WeightKg { get; set; }

    public decimal? Bmi { get; set; }
    public decimal? BodyFatPct { get; set; }
    public decimal? SkeletalMuscleKg { get; set; }
    public decimal? VisceralFat { get; set; }
    public int? BasalMetabolismKcal { get; set; }
    public decimal? BodyWaterPct { get; set; }
    public decimal? BoneMassKg { get; set; }
    public decimal? ProteinPct { get; set; }
    public decimal? FatFreeMassKg { get; set; }
    public int? HeartRateBpm { get; set; }
}
