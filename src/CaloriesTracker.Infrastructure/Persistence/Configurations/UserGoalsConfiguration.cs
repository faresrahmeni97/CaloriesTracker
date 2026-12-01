using CaloriesTracker.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace CaloriesTracker.Infrastructure.Persistence.Configurations;

public sealed class UserGoalsConfiguration : IEntityTypeConfiguration<UserGoals>
{
    public void Configure(EntityTypeBuilder<UserGoals> builder)
    {
        builder.ToTable("user_goals");
        builder.HasKey(x => x.Id);
        builder.HasIndex(x => x.UserId).IsUnique();

        builder.Property(x => x.StepsGoal).HasDefaultValue(UserGoals.DefaultStepsGoal);
        builder.Property(x => x.InitialWeightKg).HasPrecision(5, 2);
        builder.Property(x => x.TargetWeightKg).HasPrecision(5, 2);

        builder.HasOne(x => x.User)
            .WithOne(u => u.Goals)
            .HasForeignKey<UserGoals>(x => x.UserId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
