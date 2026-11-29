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
    string? Description);
