using CaloriesTracker.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace CaloriesTracker.Infrastructure.Persistence.Configurations;

public sealed class TrackingShareConfiguration : IEntityTypeConfiguration<TrackingShare>
{
    public void Configure(EntityTypeBuilder<TrackingShare> builder)
    {
        builder.ToTable("tracking_shares");
        builder.HasKey(x => x.Id);

        builder.Property(x => x.Status).HasConversion<string>().HasMaxLength(20).IsRequired();
        builder.Property(x => x.Permission).HasConversion<string>().HasMaxLength(20).IsRequired();

        // Une seule ligne par couple (propriétaire, lecteur).
        builder.HasIndex(x => new { x.OwnerId, x.ViewerId }).IsUnique();
        builder.HasIndex(x => x.ViewerId);
        builder.ToTable(t => t.HasCheckConstraint("ck_tracking_shares_not_self", "owner_id <> viewer_id"));

        builder.HasOne(x => x.Owner)
            .WithMany()
            .HasForeignKey(x => x.OwnerId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(x => x.Viewer)
            .WithMany()
            .HasForeignKey(x => x.ViewerId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
