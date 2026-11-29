using CaloriesTracker.Domain.Common;

namespace CaloriesTracker.Domain.Entities;

/// <summary>Résumé d'une journée : une ligne par utilisateur et par date.</summary>
public class DailyEntry : BaseEntity
{
    public Guid UserId { get; set; }
    public User? User { get; set; }
    public DateOnly Date { get; set; }

    public int CaloriesEaten { get; set; }
    public int CaloriesBurned { get; set; }
    public decimal ProteinG { get; set; }
    public decimal CarbsG { get; set; }
    public decimal FatG { get; set; }
    public decimal FiberG { get; set; }

    /// <summary>Détail libre de tout ce qui a été mangé (markdown accepté).</summary>
    public string? Description { get; set; }
}
