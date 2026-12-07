using CaloriesTracker.Application.Dtos.Shares;
using CaloriesTracker.Application.Exceptions;
using CaloriesTracker.Application.Interfaces.Repositories;
using CaloriesTracker.Application.Interfaces.Services;
using CaloriesTracker.Application.Localization;
using CaloriesTracker.Domain.Entities;
using CaloriesTracker.Domain.Enums;

namespace CaloriesTracker.Application.Services;

public sealed class ShareService(
    ITrackingShareRepository shares,
    IUserRepository users,
    IUnitOfWork unitOfWork,
    TimeProvider clock) : IShareService
{
    private const string NotFound = "Partage introuvable.";

    public async Task<SharesOverviewDto> GetOverviewAsync(Guid userId, CancellationToken ct = default)
    {
        var list = await shares.ListForUserAsync(userId, ct);
        return new SharesOverviewDto(
            list.Where(s => s.OwnerId == userId).Select(ToDto).ToList(),
            list.Where(s => s.ViewerId == userId).Select(ToDto).ToList());
    }

    public async Task<ShareDto> RequestAsync(Guid viewerId, RequestShareRequest request, CancellationToken ct = default)
    {
        var owner = await users.GetByEmailAsync(request.Email.Trim().ToLowerInvariant(), ct)
                    ?? throw new NotFoundException(Lang.T("Aucun compte n'utilise cet email.", "No account uses this email."));
        if (owner.Id == viewerId)
            throw new ValidationException(nameof(request.Email), Lang.T("C'est votre propre compte.", "This is your own account."));

        if (await shares.GetBetweenAsync(owner.Id, viewerId, ct) is { } existing)
            throw new ConflictException(existing.Status == ShareStatus.Accepted
                ? Lang.T($"Vous avez déjà accès au suivi de {owner.DisplayName}.", $"You already have access to {owner.DisplayName}'s tracking.")
                : Lang.T($"Une demande est déjà en attente auprès de {owner.DisplayName}.", $"A request is already pending with {owner.DisplayName}."));

        var share = new TrackingShare
        {
            OwnerId = owner.Id,
            ViewerId = viewerId,
            Permission = request.Permission
        };
        shares.Add(share);
        await unitOfWork.SaveChangesAsync(ct);

        return await ReloadAsync(viewerId, share.Id, ct);
    }

    public async Task<ShareDto> AcceptAsync(Guid ownerId, Guid id, SetSharePermissionRequest request, CancellationToken ct = default)
    {
        var share = await GetOwnedAsync(ownerId, id, ct);
        if (share.Status == ShareStatus.Accepted)
            throw new ConflictException(Lang.T("Cette demande est déjà acceptée.", "This request is already accepted."));

        var now = clock.GetUtcNow().UtcDateTime;
        share.Status = ShareStatus.Accepted;
        share.Permission = request.Permission;
        share.RespondedAt = now;
        share.UpdatedAt = now;
        await unitOfWork.SaveChangesAsync(ct);
        return ToDto(share);
    }

    public async Task<ShareDto> SetPermissionAsync(Guid ownerId, Guid id, SetSharePermissionRequest request, CancellationToken ct = default)
    {
        var share = await GetOwnedAsync(ownerId, id, ct);
        if (share.Status != ShareStatus.Accepted)
            throw new ConflictException(Lang.T("Acceptez d'abord la demande.", "Accept the request first."));

        share.Permission = request.Permission;
        share.UpdatedAt = clock.GetUtcNow().UtcDateTime;
        await unitOfWork.SaveChangesAsync(ct);
        return ToDto(share);
    }

    public async Task DeleteAsync(Guid userId, Guid id, CancellationToken ct = default)
    {
        var share = await shares.GetForUserAsync(userId, id, ct) ?? throw new NotFoundException(NotFound);
        shares.Remove(share);
        await unitOfWork.SaveChangesAsync(ct);
    }

    /// <summary>Seul le propriétaire du suivi accepte ou change le niveau d'accès.</summary>
    private async Task<TrackingShare> GetOwnedAsync(Guid ownerId, Guid id, CancellationToken ct)
    {
        var share = await shares.GetForUserAsync(ownerId, id, ct);
        return share is not null && share.OwnerId == ownerId ? share : throw new NotFoundException(NotFound);
    }

    private async Task<ShareDto> ReloadAsync(Guid userId, Guid id, CancellationToken ct) =>
        ToDto(await shares.GetForUserAsync(userId, id, ct) ?? throw new NotFoundException(NotFound));

    private static ShareDto ToDto(TrackingShare s) =>
        new(s.Id, ToDto(s.Owner!), ToDto(s.Viewer!), s.Status, s.Permission, s.CreatedAt, s.RespondedAt);

    private static ShareUserDto ToDto(User u) => new(u.Id, u.DisplayName, u.Email);
}
