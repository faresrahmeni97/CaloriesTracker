namespace CaloriesTracker.Application.Dtos.Entries;

/// <summary>Totaux lus dans un texte collé depuis Claude ; null = non trouvé.</summary>
public sealed record ParsedMealTotals(
    int? CaloriesEaten,
    decimal? ProteinG,
    decimal? CarbsG,
    decimal? FatG,
    decimal? FiberG,
    int? CaloriesBurned,
    int? Steps = null);
