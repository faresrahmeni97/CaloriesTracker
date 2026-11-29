using Microsoft.OpenApi;

namespace CaloriesTracker.Api.Extensions;

public static class SwaggerExtensions
{
    private const string SchemeId = "Bearer";

    public static IServiceCollection AddSwaggerDocs(this IServiceCollection services)
    {
        services.AddEndpointsApiExplorer();
        services.AddSwaggerGen(options =>
        {
            options.SwaggerDoc("v1", new OpenApiInfo
            {
                Title = "Calories Tracker API",
                Version = "v1",
                Description = "Suivi quotidien des calories, macros, poids et objectifs."
            });

            options.AddSecurityDefinition(SchemeId, new OpenApiSecurityScheme
            {
                Type = SecuritySchemeType.Http,
                Scheme = "bearer",
                BearerFormat = "JWT",
                In = ParameterLocation.Header,
                Description = "Collez uniquement l'access token (sans le préfixe Bearer)."
            });

            options.AddSecurityRequirement(document => new OpenApiSecurityRequirement
            {
                [new OpenApiSecuritySchemeReference(SchemeId, document)] = []
            });

            options.CustomSchemaIds(type => type.FullName?.Replace("+", "."));
        });

        return services;
    }

    /// <summary>Swagger exposé dans tous les environnements, y compris en production.</summary>
    public static WebApplication UseSwaggerDocs(this WebApplication app)
    {
        app.UseSwagger();
        app.UseSwaggerUI(options =>
        {
            options.SwaggerEndpoint("/swagger/v1/swagger.json", "Calories Tracker API v1");
            options.DocumentTitle = "Calories Tracker API";
            options.EnablePersistAuthorization();
        });
        return app;
    }
}
