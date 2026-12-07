namespace CaloriesTracker.Application.Dtos.Auth;

public sealed record RegisterRequest(string Email, string Password, string DisplayName, string? Language = null);

public sealed record LoginRequest(string Email, string Password);

public sealed record RefreshRequest(string RefreshToken);

public sealed record LogoutRequest(string RefreshToken);

public sealed record ChangePasswordRequest(string CurrentPassword, string NewPassword);

/// <summary>Champs nuls = inchangés.</summary>
public sealed record UpdateProfileRequest(string? DisplayName, string? Language);

public sealed record UserDto(Guid Id, string Email, string DisplayName, string Role, string Language, bool OnboardingCompleted, DateTime CreatedAt);

public sealed record AuthResponse(
    string AccessToken,
    DateTime AccessTokenExpiresAt,
    string RefreshToken,
    DateTime RefreshTokenExpiresAt,
    UserDto User);
