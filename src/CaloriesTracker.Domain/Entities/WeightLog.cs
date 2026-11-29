using CaloriesTracker.Domain.Common;

namespace CaloriesTracker.Domain.Entities;

public class WeightLog : BaseEntity
{
    public Guid UserId { get; set; }
    public User? User { get; set; }
    public DateOnly Date { get; set; }
    public decimal WeightKg { get; set; }
}
