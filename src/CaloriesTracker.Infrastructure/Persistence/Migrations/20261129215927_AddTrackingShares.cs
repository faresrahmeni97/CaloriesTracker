using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CaloriesTracker.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261129215927_AddTrackingShares : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "tracking_shares",
            schema: "app",
            columns: table => new
            {
                id = table.Column<Guid>(type: "uuid", nullable: false),
                owner_id = table.Column<Guid>(type: "uuid", nullable: false),
                viewer_id = table.Column<Guid>(type: "uuid", nullable: false),
                status = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                permission = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                responded_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                created_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                updated_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_tracking_shares", x => x.id);
                table.CheckConstraint("ck_tracking_shares_not_self", "owner_id <> viewer_id");
                table.ForeignKey(
                    name: "fk_tracking_shares_users_owner_id",
                    column: x => x.owner_id,
                    principalSchema: "app",
                    principalTable: "users",
                    principalColumn: "id",
                    onDelete: ReferentialAction.Cascade);
                table.ForeignKey(
                    name: "fk_tracking_shares_users_viewer_id",
                    column: x => x.viewer_id,
                    principalSchema: "app",
                    principalTable: "users",
                    principalColumn: "id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateIndex(
            name: "ix_tracking_shares_owner_id_viewer_id",
            schema: "app",
            table: "tracking_shares",
            columns: new[] { "owner_id", "viewer_id" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "ix_tracking_shares_viewer_id",
            schema: "app",
            table: "tracking_shares",
            column: "viewer_id");
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "tracking_shares",
            schema: "app");
    }
}
