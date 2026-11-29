using CaloriesTracker.Application.Exceptions;
using CaloriesTracker.Application.Interfaces.Repositories;
using CaloriesTracker.Application.Interfaces.Security;
using CaloriesTracker.Domain.Enums;

namespace CaloriesTracker.Application.Services;

public sealed class TrackingAccess(ICurrentUser user, ITrackingShareRepository shares) : ITrackingAccess
{
    public Task<Guid> ReadAsync(Guid? ownerId, CancellationToken ct = default) => ResolveAsync(ownerId, write: false, ct);

    public Task<Guid> WriteAsync(Guid? ownerId, CancellationToken ct = default) => ResolveAsync(ownerId, write: true, ct);

    private async Task<Guid> ResolveAsync(Guid? ownerId, bool write, CancellationToken ct)
    {
        var callerId = user.RequireId();
        if (ownerId is null || ownerId == callerId)
            return callerId;

        var share = await shares.GetBetweenAsync(ownerId.Value, callerId, ct);
        if (share?.Status != ShareStatus.Accepted)
            throw new ForbiddenException("Vous n'avez pas accès au suivi de cet utilisateur.");
        if (write && share.Permission != SharePermission.ReadWrite)
            throw new ForbiddenException("Accès en lecture seule : vous ne pouvez pas modifier ce suivi.");

        return ownerId.Value;
    }
}
