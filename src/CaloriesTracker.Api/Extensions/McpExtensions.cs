using CaloriesTracker.Api.Mcp;

namespace CaloriesTracker.Api.Extensions;

public static class McpExtensions
{
    public const string Route = "/mcp";

    public static IServiceCollection AddCaloriesMcp(this IServiceCollection services)
    {
        services
            .AddMcpServer(options => options.ServerInstructions =
                "Suivi de calories : une ligne par jour (calories mangées et brûlées, protéines, glucides, lipides, fibres, " +
                "description) et des pesées. Les dates sont au format yyyy-MM-dd. " +
                "Pour enregistrer une journée à partir du tableau de repas, utilisez save_day_from_text.")
            // Sans session : Render met le service en veille, et chaque appel est authentifié séparément.
            .WithHttpTransport(options => options.Stateless = true)
            .WithTools<CaloriesTools>();

        return services;
    }

    public static IEndpointRouteBuilder MapCaloriesMcp(this IEndpointRouteBuilder app)
    {
        app.MapMcp(Route).RequireAuthorization();
        return app;
    }
}
