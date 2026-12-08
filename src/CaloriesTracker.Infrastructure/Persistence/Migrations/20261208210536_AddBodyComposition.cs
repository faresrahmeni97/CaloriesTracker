using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CaloriesTracker.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261208210536_AddBodyComposition : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<int>(
            name: "basal_metabolism_kcal",
            schema: "app",
            table: "weight_logs",
            type: "integer",
            nullable: true);

        migrationBuilder.AddColumn<decimal>(
            name: "bmi",
            schema: "app",
            table: "weight_logs",
            type: "numeric(4,1)",
            precision: 4,
            scale: 1,
            nullable: true);

        migrationBuilder.AddColumn<decimal>(
            name: "body_fat_pct",
            schema: "app",
            table: "weight_logs",
            type: "numeric(4,1)",
            precision: 4,
            scale: 1,
            nullable: true);

        migrationBuilder.AddColumn<decimal>(
            name: "body_water_pct",
            schema: "app",
            table: "weight_logs",
            type: "numeric(4,1)",
            precision: 4,
            scale: 1,
            nullable: true);

        migrationBuilder.AddColumn<decimal>(
            name: "bone_mass_kg",
            schema: "app",
            table: "weight_logs",
            type: "numeric(4,2)",
            precision: 4,
            scale: 2,
            nullable: true);

        migrationBuilder.AddColumn<decimal>(
            name: "fat_free_mass_kg",
            schema: "app",
            table: "weight_logs",
            type: "numeric(5,2)",
            precision: 5,
            scale: 2,
            nullable: true);

        migrationBuilder.AddColumn<int>(
            name: "heart_rate_bpm",
            schema: "app",
            table: "weight_logs",
            type: "integer",
            nullable: true);

        migrationBuilder.AddColumn<decimal>(
            name: "protein_pct",
            schema: "app",
            table: "weight_logs",
            type: "numeric(4,1)",
            precision: 4,
            scale: 1,
            nullable: true);

        migrationBuilder.AddColumn<decimal>(
            name: "skeletal_muscle_kg",
            schema: "app",
            table: "weight_logs",
            type: "numeric(5,2)",
            precision: 5,
            scale: 2,
            nullable: true);

        migrationBuilder.AddColumn<decimal>(
            name: "visceral_fat",
            schema: "app",
            table: "weight_logs",
            type: "numeric(4,1)",
            precision: 4,
            scale: 1,
            nullable: true);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropColumn(
            name: "basal_metabolism_kcal",
            schema: "app",
            table: "weight_logs");

        migrationBuilder.DropColumn(
            name: "bmi",
            schema: "app",
            table: "weight_logs");

        migrationBuilder.DropColumn(
            name: "body_fat_pct",
            schema: "app",
            table: "weight_logs");

        migrationBuilder.DropColumn(
            name: "body_water_pct",
            schema: "app",
            table: "weight_logs");

        migrationBuilder.DropColumn(
            name: "bone_mass_kg",
            schema: "app",
            table: "weight_logs");

        migrationBuilder.DropColumn(
            name: "fat_free_mass_kg",
            schema: "app",
            table: "weight_logs");

        migrationBuilder.DropColumn(
            name: "heart_rate_bpm",
            schema: "app",
            table: "weight_logs");

        migrationBuilder.DropColumn(
            name: "protein_pct",
            schema: "app",
            table: "weight_logs");

        migrationBuilder.DropColumn(
            name: "skeletal_muscle_kg",
            schema: "app",
            table: "weight_logs");

        migrationBuilder.DropColumn(
            name: "visceral_fat",
            schema: "app",
            table: "weight_logs");
    }
}
