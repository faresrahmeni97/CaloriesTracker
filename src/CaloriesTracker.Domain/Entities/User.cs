using CaloriesTracker.Domain.Common;
using CaloriesTracker.Domain.Enums;

namespace CaloriesTracker.Domain.Entities;

public class User : BaseEntity
{
    public string Email { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public string DisplayName { get; set; } = string.Empty;
    /// <summary>Langue de l'interface : « fr » ou « en ».</summary>
    public string Language { get; set; } = "fr";
    public UserRole Role { get; set; } = UserRole.User;

    public UserGoals? Goals { get; set; }
    public ICollection<RefreshToken> RefreshTokens { get; set; } = new List<RefreshToken>();
    public ICollection<ApiKey> ApiKeys { get; set; } = new List<ApiKey>();
    public ICollection<DailyEntry> DailyEntries { get; set; } = new List<DailyEntry>();
    public ICollection<WeightLog> WeightLogs { get; set; } = new List<WeightLog>();
}
