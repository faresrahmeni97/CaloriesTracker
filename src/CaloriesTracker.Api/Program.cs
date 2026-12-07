using System.Text.Json;
using System.Text.Json.Serialization;
using CaloriesTracker.Api.Endpoints;
using CaloriesTracker.Api.Extensions;
using CaloriesTracker.Api.Middleware;
using CaloriesTracker.Application;
using CaloriesTracker.Infrastructure;
using CaloriesTracker.Infrastructure.Persistence;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Localization;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

builder.Services
    .AddApplication()
    .AddInfrastructure(builder.Configuration)
    .AddJwtAuth(builder.Configuration)
    .AddFrontendCors(builder.Configuration)
    .AddAuthRateLimiting()
    .AddCaloriesMcp()
    .AddSwaggerDocs();

builder.Services.ConfigureHttpJsonOptions(options =>
    options.SerializerOptions.Converters.Add(new JsonStringEnumConverter(JsonNamingPolicy.CamelCase)));

builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<GlobalExceptionHandler>();
builder.Services.AddHealthChecks();

builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    // Render est devant le conteneur : on fait confiance à son proxy.
    options.KnownIPNetworks.Clear();
    options.KnownProxies.Clear();
});

var app = builder.Build();

app.UseForwardedHeaders();
// Langue des messages et des trophées : Accept-Language envoyé par les clients, français par défaut (MCP compris).
// Avant le gestionnaire d'exceptions : ses titres d'erreur suivent la même langue.
app.UseRequestLocalization(options =>
{
    // Cultures neutres : « en-GB » ou « fr-CA » retombent sur leur parent.
    options.SetDefaultCulture("fr").AddSupportedCultures("fr", "en").AddSupportedUICultures("fr", "en");
    // Le serveur MCP reste en français, quel que soit l'en-tête envoyé par le client de Claude.
    options.RequestCultureProviders.Insert(0, new CustomRequestCultureProvider(ctx =>
        Task.FromResult(ctx.Request.Path.StartsWithSegments("/mcp") ? new ProviderCultureResult("fr") : null)));
});
app.UseExceptionHandler();
app.UseStatusCodePages();

app.UseSwaggerDocs();

app.UseCors(CorsExtensions.PolicyName);
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

app.MapGet("/", () => Results.Redirect("/swagger")).ExcludeFromDescription();
app.MapHealthChecks("/health");

app.MapAuthEndpoints();
app.MapGoalsEndpoints();
app.MapDailyEntryEndpoints();
app.MapWeightEndpoints();
app.MapStatsEndpoints();
app.MapAchievementEndpoints();
app.MapShareEndpoints();
app.MapApiKeyEndpoints();
app.MapCaloriesMcp();

if (app.Configuration.GetValue("Database:MigrateOnStartup", app.Environment.IsDevelopment()))
{
    await using var scope = app.Services.CreateAsyncScope();
    await scope.ServiceProvider.GetRequiredService<AppDbContext>().Database.MigrateAsync();
}

await app.RunAsync();
