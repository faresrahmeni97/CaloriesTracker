namespace CaloriesTracker.Application.Dtos.Weights;

public sealed record WeightLogDto(Guid Id, DateOnly Date, decimal WeightKg);

public sealed record UpsertWeightRequest(decimal WeightKg);
