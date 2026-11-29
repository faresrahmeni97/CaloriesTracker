using CaloriesTracker.Application.Interfaces.Repositories;
using CaloriesTracker.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace CaloriesTracker.Infrastructure.Persistence;

public sealed class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options), IUnitOfWork
{
    public const string Schema = "app";

    public DbSet<User> Users => Set<User>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<ApiKey> ApiKeys => Set<ApiKey>();
    public DbSet<UserGoals> UserGoals => Set<UserGoals>();
    public DbSet<DailyEntry> DailyEntries => Set<DailyEntry>();
    public DbSet<WeightLog> WeightLogs => Set<WeightLog>();
    public DbSet<TrackingShare> TrackingShares => Set<TrackingShare>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasDefaultSchema(Schema);
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);
    }
}
