using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CaloriesTracker.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261207090449_AddUserLanguage : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<string>(
            name: "language",
            schema: "app",
            table: "users",
            type: "character varying(5)",
            maxLength: 5,
            nullable: false,
            defaultValue: "fr");
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropColumn(
            name: "language",
            schema: "app",
            table: "users");
    }
}
