# Build context = racine du dépôt (Render : Dockerfile Path = src/CaloriesTracker.Api/Dockerfile, Docker Context = .)
FROM mcr.microsoft.com/dotnet/sdk:11.0 AS build
WORKDIR /source

# 1. Restore en cache : on copie d'abord uniquement les .csproj
COPY CaloriesTracker.sln ./
COPY src/CaloriesTracker.Domain/CaloriesTracker.Domain.csproj src/CaloriesTracker.Domain/
COPY src/CaloriesTracker.Application/CaloriesTracker.Application.csproj src/CaloriesTracker.Application/
COPY src/CaloriesTracker.Infrastructure/CaloriesTracker.Infrastructure.csproj src/CaloriesTracker.Infrastructure/
COPY src/CaloriesTracker.Api/CaloriesTracker.Api.csproj src/CaloriesTracker.Api/
RUN dotnet restore src/CaloriesTracker.Api/CaloriesTracker.Api.csproj

# 2. Build + publish
COPY src/ src/
RUN dotnet publish src/CaloriesTracker.Api/CaloriesTracker.Api.csproj -c Release -o /app --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:11.0 AS runtime
WORKDIR /app
COPY --from=build /app ./
ENV ASPNETCORE_ENVIRONMENT=Production
EXPOSE 8080
USER $APP_UID
CMD ["sh", "-c", "ASPNETCORE_URLS=http://+:${PORT:-8080} dotnet CaloriesTracker.Api.dll"]
