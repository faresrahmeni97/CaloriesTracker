using CaloriesTracker.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace CaloriesTracker.Infrastructure.Persistence.Configurations;

public sealed class WeightLogConfiguration : IEntityTypeConfiguration<WeightLog>
{
    public void Configure(EntityTypeBuilder<WeightLog> builder)
    {
        builder.ToTable("weight_logs");
        builder.HasKey(x => x.Id);
        builder.HasIndex(x => new { x.UserId, x.Date }).IsUnique();
        builder.Property(x => x.WeightKg).HasPrecision(5, 2);
        builder.Property(x => x.Bmi).HasPrecision(4, 1);
        builder.Property(x => x.BodyFatPct).HasPrecision(4, 1);
        builder.Property(x => x.SkeletalMuscleKg).HasPrecision(5, 2);
        builder.Property(x => x.VisceralFat).HasPrecision(4, 1);
        builder.Property(x => x.BodyWaterPct).HasPrecision(4, 1);
        builder.Property(x => x.BoneMassKg).HasPrecision(4, 2);
        builder.Property(x => x.ProteinPct).HasPrecision(4, 1);
        builder.Property(x => x.FatFreeMassKg).HasPrecision(5, 2);

        builder.HasOne(x => x.User)
            .WithMany(u => u.WeightLogs)
            .HasForeignKey(x => x.UserId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
