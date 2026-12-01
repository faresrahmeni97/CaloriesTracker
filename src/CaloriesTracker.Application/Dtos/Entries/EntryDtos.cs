namespace CaloriesTracker.Application.Dtos.Entries;

public sealed record DailyEntryDto(
    Guid Id,
    DateOnly Date,
    int CaloriesEaten,
    int CaloriesBurned,
    decimal ProteinG,
    decimal CarbsG,
    decimal FatG,
    decimal FiberG,
    int? Steps,
    string? Description,
    DateTime CreatedAt,
    DateTime? UpdatedAt);

public sealed record UpsertDailyEntryRequest(
    int CaloriesEaten,
    int CaloriesBurned,
    decimal ProteinG,
    decimal CarbsG,
    decimal FatG,
    decimal FiberG,
    string? Description,
    int? Steps = null);

/// <summary>Pas de la journée seuls : crée la journée si elle n'existe pas, sans toucher au reste.</summary>
public sealed record UpdateStepsRequest(int Steps);
