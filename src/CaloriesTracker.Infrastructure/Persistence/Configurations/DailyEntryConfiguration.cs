using CaloriesTracker.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace CaloriesTracker.Infrastructure.Persistence.Configurations;

public sealed class DailyEntryConfiguration : IEntityTypeConfiguration<DailyEntry>
{
    public void Configure(EntityTypeBuilder<DailyEntry> builder)
    {
        builder.ToTable("daily_entries");
        builder.HasKey(x => x.Id);
        builder.HasIndex(x => new { x.UserId, x.Date }).IsUnique();

        builder.Property(x => x.ProteinG).HasPrecision(7, 2);
        builder.Property(x => x.CarbsG).HasPrecision(7, 2);
        builder.Property(x => x.FatG).HasPrecision(7, 2);
        builder.Property(x => x.FiberG).HasPrecision(7, 2);
        builder.Property(x => x.Description).HasMaxLength(20000);

        builder.HasOne(x => x.User)
            .WithMany(u => u.DailyEntries)
            .HasForeignKey(x => x.UserId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
