using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CaloriesTracker.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261201190935_AddSteps : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<int>(
            name: "steps_goal",
            schema: "app",
            table: "user_goals",
            type: "integer",
            nullable: false,
            defaultValue: 10000);

        migrationBuilder.AddColumn<int>(
            name: "steps",
            schema: "app",
            table: "daily_entries",
            type: "integer",
            nullable: true);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropColumn(
            name: "steps_goal",
            schema: "app",
            table: "user_goals");

        migrationBuilder.DropColumn(
            name: "steps",
            schema: "app",
            table: "daily_entries");
    }
}
