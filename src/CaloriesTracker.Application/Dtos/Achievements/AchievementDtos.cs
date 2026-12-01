namespace CaloriesTracker.Application.Dtos.Achievements;

/// <summary>
/// Trophée. Les gagnés ont EarnedOn ; les autres affichent Current / Target comme progression.
/// Count &gt; 1 pour les trophées qu'on peut gagner plusieurs fois (semaine parfaite, 200 %…).
/// Category : activity, steps, challenge, consistency, nutrition, weight.
/// </summary>
public sealed record AchievementDto(
    string Id,
    string Category,
    string Title,
    string Description,
    bool Earned,
    DateOnly? EarnedOn,
    int Count,
    double Current,
    double Target,
    string Unit);

/// <summary>Meilleure performance personnelle. Value null tant qu'il n'y a pas de donnée.</summary>
public sealed record PersonalRecordDto(string Id, string Title, double? Value, string Unit, DateOnly? Date);

public sealed record AchievementsDto(
    IReadOnlyList<PersonalRecordDto> Records,
    IReadOnlyList<AchievementDto> Badges,
    int EarnedCount,
    int TotalCount,
    int CurrentStreak,
    int PerfectDays);
