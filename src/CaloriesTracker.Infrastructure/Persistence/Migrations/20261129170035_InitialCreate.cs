using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CaloriesTracker.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261129170035_InitialCreate : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.EnsureSchema(
            name: "app");

        migrationBuilder.CreateTable(
            name: "users",
            schema: "app",
            columns: table => new
            {
                id = table.Column<Guid>(type: "uuid", nullable: false),
                email = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: false),
                password_hash = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                display_name = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                role = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                created_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                updated_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_users", x => x.id);
            });

        migrationBuilder.CreateTable(
            name: "daily_entries",
            schema: "app",
            columns: table => new
            {
                id = table.Column<Guid>(type: "uuid", nullable: false),
                user_id = table.Column<Guid>(type: "uuid", nullable: false),
                date = table.Column<DateOnly>(type: "date", nullable: false),
                calories_eaten = table.Column<int>(type: "integer", nullable: false),
                calories_burned = table.Column<int>(type: "integer", nullable: false),
                protein_g = table.Column<decimal>(type: "numeric(7,2)", precision: 7, scale: 2, nullable: false),
                carbs_g = table.Column<decimal>(type: "numeric(7,2)", precision: 7, scale: 2, nullable: false),
                fat_g = table.Column<decimal>(type: "numeric(7,2)", precision: 7, scale: 2, nullable: false),
                fiber_g = table.Column<decimal>(type: "numeric(7,2)", precision: 7, scale: 2, nullable: false),
                description = table.Column<string>(type: "character varying(20000)", maxLength: 20000, nullable: true),
                created_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                updated_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_daily_entries", x => x.id);
                table.ForeignKey(
                    name: "fk_daily_entries_users_user_id",
                    column: x => x.user_id,
                    principalSchema: "app",
                    principalTable: "users",
                    principalColumn: "id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "refresh_tokens",
            schema: "app",
            columns: table => new
            {
                id = table.Column<Guid>(type: "uuid", nullable: false),
                user_id = table.Column<Guid>(type: "uuid", nullable: false),
                token_hash = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                expires_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                revoked_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                created_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                updated_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_refresh_tokens", x => x.id);
                table.ForeignKey(
                    name: "fk_refresh_tokens_users_user_id",
                    column: x => x.user_id,
                    principalSchema: "app",
                    principalTable: "users",
                    principalColumn: "id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "user_goals",
            schema: "app",
            columns: table => new
            {
                id = table.Column<Guid>(type: "uuid", nullable: false),
                user_id = table.Column<Guid>(type: "uuid", nullable: false),
                daily_calories_max = table.Column<int>(type: "integer", nullable: false),
                active_calories_goal = table.Column<int>(type: "integer", nullable: false),
                maintenance_calories = table.Column<int>(type: "integer", nullable: true),
                protein_min_g = table.Column<int>(type: "integer", nullable: false),
                fiber_min_g = table.Column<int>(type: "integer", nullable: false),
                carbs_max_g = table.Column<int>(type: "integer", nullable: true),
                fat_max_g = table.Column<int>(type: "integer", nullable: true),
                initial_weight_kg = table.Column<decimal>(type: "numeric(5,2)", precision: 5, scale: 2, nullable: false),
                target_weight_kg = table.Column<decimal>(type: "numeric(5,2)", precision: 5, scale: 2, nullable: true),
                height_cm = table.Column<int>(type: "integer", nullable: true),
                start_date = table.Column<DateOnly>(type: "date", nullable: false),
                created_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                updated_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_user_goals", x => x.id);
                table.ForeignKey(
                    name: "fk_user_goals_users_user_id",
                    column: x => x.user_id,
                    principalSchema: "app",
                    principalTable: "users",
                    principalColumn: "id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "weight_logs",
            schema: "app",
            columns: table => new
            {
                id = table.Column<Guid>(type: "uuid", nullable: false),
                user_id = table.Column<Guid>(type: "uuid", nullable: false),
                date = table.Column<DateOnly>(type: "date", nullable: false),
                weight_kg = table.Column<decimal>(type: "numeric(5,2)", precision: 5, scale: 2, nullable: false),
                created_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                updated_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_weight_logs", x => x.id);
                table.ForeignKey(
                    name: "fk_weight_logs_users_user_id",
                    column: x => x.user_id,
                    principalSchema: "app",
                    principalTable: "users",
                    principalColumn: "id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateIndex(
            name: "ix_daily_entries_user_id_date",
            schema: "app",
            table: "daily_entries",
            columns: new[] { "user_id", "date" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "ix_refresh_tokens_token_hash",
            schema: "app",
            table: "refresh_tokens",
            column: "token_hash",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "ix_refresh_tokens_user_id",
            schema: "app",
            table: "refresh_tokens",
            column: "user_id");

        migrationBuilder.CreateIndex(
            name: "ix_user_goals_user_id",
            schema: "app",
            table: "user_goals",
            column: "user_id",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "ix_users_email",
            schema: "app",
            table: "users",
            column: "email",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "ix_weight_logs_user_id_date",
            schema: "app",
            table: "weight_logs",
            columns: new[] { "user_id", "date" },
            unique: true);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "daily_entries",
            schema: "app");

        migrationBuilder.DropTable(
            name: "refresh_tokens",
            schema: "app");

        migrationBuilder.DropTable(
            name: "user_goals",
            schema: "app");

        migrationBuilder.DropTable(
            name: "weight_logs",
            schema: "app");

        migrationBuilder.DropTable(
            name: "users",
            schema: "app");
    }
}
