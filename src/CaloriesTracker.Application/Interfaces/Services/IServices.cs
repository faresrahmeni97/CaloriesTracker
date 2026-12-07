using CaloriesTracker.Application.Dtos.Achievements;
using CaloriesTracker.Application.Dtos.ApiKeys;
using CaloriesTracker.Application.Dtos.Auth;
using CaloriesTracker.Application.Dtos.Entries;
using CaloriesTracker.Application.Dtos.Goals;
using CaloriesTracker.Application.Dtos.Shares;
using CaloriesTracker.Application.Dtos.Stats;
using CaloriesTracker.Application.Dtos.Weights;

namespace CaloriesTracker.Application.Interfaces.Services;

public interface IAuthService
{
    Task<AuthResponse> RegisterAsync(RegisterRequest request, CancellationToken ct = default);
    Task<AuthResponse> LoginAsync(LoginRequest request, CancellationToken ct = default);
    Task<AuthResponse> RefreshAsync(RefreshRequest request, CancellationToken ct = default);
    Task LogoutAsync(Guid userId, LogoutRequest request, CancellationToken ct = default);
    Task<UserDto> GetMeAsync(Guid userId, CancellationToken ct = default);
    Task ChangePasswordAsync(Guid userId, ChangePasswordRequest request, CancellationToken ct = default);
    Task<UserDto> UpdateProfileAsync(Guid userId, UpdateProfileRequest request, CancellationToken ct = default);
}

public interface IGoalsService
{
    Task<GoalsDto> GetAsync(Guid userId, CancellationToken ct = default);
    Task<GoalsDto> UpsertAsync(Guid userId, UpsertGoalsRequest request, CancellationToken ct = default);
}

public interface IDailyEntryService
{
    Task<IReadOnlyList<DailyEntryDto>> GetRangeAsync(Guid userId, DateOnly from, DateOnly to, CancellationToken ct = default);
    Task<DailyEntryDto?> GetByDateAsync(Guid userId, DateOnly date, CancellationToken ct = default);
    Task<(DailyEntryDto Entry, bool Created)> UpsertAsync(Guid userId, DateOnly date, UpsertDailyEntryRequest request, CancellationToken ct = default);
    Task<(DailyEntryDto Entry, bool Created)> SetStepsAsync(Guid userId, DateOnly date, int steps, CancellationToken ct = default);
    Task DeleteAsync(Guid userId, DateOnly date, CancellationToken ct = default);
}

public interface IWeightService
{
    Task<IReadOnlyList<WeightLogDto>> GetRangeAsync(Guid userId, DateOnly from, DateOnly to, CancellationToken ct = default);
    Task<(WeightLogDto Log, bool Created)> UpsertAsync(Guid userId, DateOnly date, UpsertWeightRequest request, CancellationToken ct = default);
    Task DeleteAsync(Guid userId, DateOnly date, CancellationToken ct = default);
}

public interface IStatsService
{
    Task<StatsDto> GetAsync(Guid userId, StatsPeriod period, DateOnly? anchor, DateOnly? today, CancellationToken ct = default);
}

public interface IApiKeyService
{
    Task<IReadOnlyList<ApiKeyDto>> ListAsync(Guid userId, CancellationToken ct = default);
    Task<CreatedApiKeyDto> CreateAsync(Guid userId, CreateApiKeyRequest request, CancellationToken ct = default);
    Task RevokeAsync(Guid userId, Guid id, CancellationToken ct = default);
    /// <summary>Retourne l'appelant si le secret est une clé active, sinon null.</summary>
    Task<ApiKeyPrincipal?> AuthenticateAsync(string secret, CancellationToken ct = default);
}

public interface IShareService
{
    Task<SharesOverviewDto> GetOverviewAsync(Guid userId, CancellationToken ct = default);
    Task<ShareDto> RequestAsync(Guid viewerId, RequestShareRequest request, CancellationToken ct = default);
    Task<ShareDto> AcceptAsync(Guid ownerId, Guid id, SetSharePermissionRequest request, CancellationToken ct = default);
    Task<ShareDto> SetPermissionAsync(Guid ownerId, Guid id, SetSharePermissionRequest request, CancellationToken ct = default);
    /// <summary>Refus, retrait (propriétaire), annulation ou départ (lecteur).</summary>
    Task DeleteAsync(Guid userId, Guid id, CancellationToken ct = default);
}

public interface IAchievementService
{
    Task<AchievementsDto> GetAsync(Guid userId, DateOnly? today, CancellationToken ct = default);
}
