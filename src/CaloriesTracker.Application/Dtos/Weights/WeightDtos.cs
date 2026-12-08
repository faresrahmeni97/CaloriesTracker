namespace CaloriesTracker.Application.Dtos.Weights;

public sealed record WeightLogDto(
    Guid Id,
    DateOnly Date,
    decimal WeightKg,
    decimal? Bmi = null,
    decimal? BodyFatPct = null,
    decimal? SkeletalMuscleKg = null,
    decimal? VisceralFat = null,
    int? BasalMetabolismKcal = null,
    decimal? BodyWaterPct = null,
    decimal? BoneMassKg = null,
    decimal? ProteinPct = null,
    decimal? FatFreeMassKg = null,
    int? HeartRateBpm = null);

/// <summary>
/// Pesée et, en option, la composition corporelle. Une mesure absente (null) garde la valeur déjà
/// enregistrée ce jour-là : l'éditeur de journée peut changer le poids sans effacer le reste.
/// </summary>
public sealed record UpsertWeightRequest(
    decimal WeightKg,
    decimal? Bmi = null,
    decimal? BodyFatPct = null,
    decimal? SkeletalMuscleKg = null,
    decimal? VisceralFat = null,
    int? BasalMetabolismKcal = null,
    decimal? BodyWaterPct = null,
    decimal? BoneMassKg = null,
    decimal? ProteinPct = null,
    decimal? FatFreeMassKg = null,
    int? HeartRateBpm = null);

public sealed record ParseWeightTextRequest(string Text);

/// <summary>Mesures lues dans un relevé de balance (texte) ; null = non trouvée.</summary>
public sealed record ParsedWeighIn(
    decimal? WeightKg,
    decimal? Bmi,
    decimal? BodyFatPct,
    decimal? SkeletalMuscleKg,
    decimal? VisceralFat,
    int? BasalMetabolismKcal,
    decimal? BodyWaterPct,
    decimal? BoneMassKg,
    decimal? ProteinPct,
    decimal? FatFreeMassKg,
    int? HeartRateBpm);
