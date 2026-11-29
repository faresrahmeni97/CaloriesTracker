using CaloriesTracker.Application.Dtos.Auth;
using CaloriesTracker.Application.Exceptions;
using CaloriesTracker.Application.Interfaces.Repositories;
using CaloriesTracker.Application.Interfaces.Security;
using CaloriesTracker.Application.Interfaces.Services;
using CaloriesTracker.Application.Mappings;
using CaloriesTracker.Domain.Entities;

namespace CaloriesTracker.Application.Services;

public sealed class AuthService(
    IUserRepository users,
    IRefreshTokenRepository refreshTokens,
    IUserGoalsRepository goals,
    IUnitOfWork unitOfWork,
    IPasswordHasher passwordHasher,
    IJwtTokenService jwt,
    TimeProvider clock) : IAuthService
{
    private const string InvalidCredentials = "Identifiants invalides.";

    public async Task<AuthResponse> RegisterAsync(RegisterRequest request, CancellationToken ct = default)
    {
        var email = Normalize(request.Email);
        if (await users.EmailExistsAsync(email, ct))
            throw new ConflictException("Un compte existe déjà avec cet email.");

        var user = new User
        {
            Email = email,
            DisplayName = request.DisplayName.Trim(),
            PasswordHash = passwordHasher.Hash(request.Password)
        };
        users.Add(user);

        var response = IssueTokens(user, onboardingCompleted: false);
        await unitOfWork.SaveChangesAsync(ct);
        return response;
    }

    public async Task<AuthResponse> LoginAsync(LoginRequest request, CancellationToken ct = default)
    {
        var user = await users.GetByEmailAsync(Normalize(request.Email), ct);
        if (user is null || !passwordHasher.Verify(request.Password, user.PasswordHash))
            throw new UnauthorizedException(InvalidCredentials);

        var response = IssueTokens(user, await goals.ExistsAsync(user.Id, ct));
        await unitOfWork.SaveChangesAsync(ct);
        return response;
    }

    public async Task<AuthResponse> RefreshAsync(RefreshRequest request, CancellationToken ct = default)
    {
        var now = clock.GetUtcNow().UtcDateTime;
        var token = await refreshTokens.GetByHashAsync(jwt.HashToken(request.RefreshToken), ct);
        if (token?.User is null)
            throw new UnauthorizedException("Refresh token invalide.");

        if (token.RevokedAt is not null)
        {
            // Rejeu d'un token déjà utilisé : on considère la session compromise.
            await refreshTokens.RevokeAllForUserAsync(token.UserId, now, ct);
            throw new UnauthorizedException("Refresh token invalide.");
        }

        if (token.ExpiresAt <= now)
            throw new UnauthorizedException("Refresh token expiré.");

        token.RevokedAt = now;
        token.UpdatedAt = now;

        var response = IssueTokens(token.User, await goals.ExistsAsync(token.UserId, ct));
        await unitOfWork.SaveChangesAsync(ct);
        return response;
    }

    public async Task LogoutAsync(Guid userId, LogoutRequest request, CancellationToken ct = default)
    {
        var now = clock.GetUtcNow().UtcDateTime;
        var token = await refreshTokens.GetByHashAsync(jwt.HashToken(request.RefreshToken), ct);
        if (token is null || token.UserId != userId || !token.IsActive(now))
            return;

        token.RevokedAt = now;
        token.UpdatedAt = now;
        await unitOfWork.SaveChangesAsync(ct);
    }

    public async Task<UserDto> GetMeAsync(Guid userId, CancellationToken ct = default)
    {
        var user = await users.GetByIdAsync(userId, ct) ?? throw new NotFoundException("Utilisateur introuvable.");
        return user.ToDto(await goals.ExistsAsync(userId, ct));
    }

    public async Task ChangePasswordAsync(Guid userId, ChangePasswordRequest request, CancellationToken ct = default)
    {
        var user = await users.GetByIdAsync(userId, ct) ?? throw new NotFoundException("Utilisateur introuvable.");
        if (!passwordHasher.Verify(request.CurrentPassword, user.PasswordHash))
            throw new ValidationException(nameof(request.CurrentPassword), "Mot de passe actuel incorrect.");

        var now = clock.GetUtcNow().UtcDateTime;
        user.PasswordHash = passwordHasher.Hash(request.NewPassword);
        user.UpdatedAt = now;
        await unitOfWork.SaveChangesAsync(ct);
        await refreshTokens.RevokeAllForUserAsync(userId, now, ct);
    }

    private AuthResponse IssueTokens(User user, bool onboardingCompleted)
    {
        var (accessToken, accessExpiresAt) = jwt.CreateAccessToken(user);
        var rawRefresh = jwt.GenerateRefreshToken();
        var refresh = new RefreshToken
        {
            UserId = user.Id,
            TokenHash = jwt.HashToken(rawRefresh),
            ExpiresAt = clock.GetUtcNow().UtcDateTime.Add(jwt.RefreshTokenLifetime)
        };
        refreshTokens.Add(refresh);

        return new AuthResponse(accessToken, accessExpiresAt, rawRefresh, refresh.ExpiresAt, user.ToDto(onboardingCompleted));
    }

    private static string Normalize(string email) => email.Trim().ToLowerInvariant();
}
