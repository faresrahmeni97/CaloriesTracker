using CaloriesTracker.Domain.Common;
using CaloriesTracker.Domain.Enums;

namespace CaloriesTracker.Domain.Entities;

/// <summary>
/// Accès d'un utilisateur (Viewer) au suivi d'un autre (Owner).
/// Le Viewer demande, l'Owner accepte et choisit le niveau. Refus et retrait suppriment la ligne.
/// </summary>
public class TrackingShare : BaseEntity
{
    public Guid OwnerId { get; set; }
    public User? Owner { get; set; }
    public Guid ViewerId { get; set; }
    public User? Viewer { get; set; }
    public ShareStatus Status { get; set; } = ShareStatus.Pending;
    public SharePermission Permission { get; set; } = SharePermission.Read;
    public DateTime? RespondedAt { get; set; }
}
