# Calories Tracker

Suivi de régime au quotidien : calories mangées et brûlées, protéines, glucides, lipides, fibres, poids.
Les écrans s'inspirent d'Apple Fitness : anneaux, tendances S / M / 6M / A, journal.

| Couche | Stack |
|---|---|
| API | .NET 11, Minimal APIs, clean architecture, EF Core + Npgsql, JWT maison, Swagger |
| Base | Supabase (Postgres uniquement), schéma `app` |
| Front | Angular 22 (standalone, signals, zoneless) |
| Hébergement | API sur Render (Docker), front sur Vercel |

## Arborescence

```
CaloriesTracker.sln
src/
  CaloriesTracker.Domain/          entités (User, RefreshToken, UserGoals, DailyEntry, WeightLog)
  CaloriesTracker.Application/     services métier, DTOs, validators, interfaces
  CaloriesTracker.Infrastructure/  EF Core (configurations, migrations), repositories, JWT/BCrypt
  CaloriesTracker.Api/             endpoints, Swagger, auth, CORS, rate limiting, Dockerfile
frontend/                          application Angular
```

## API

| Route | Rôle |
|---|---|
| `POST /api/auth/register` · `login` · `refresh` · `logout` · `change-password`, `GET /api/auth/me` | Authentification JWT avec rotation des refresh tokens |
| `GET/PUT /api/goals` | Objectifs : création à l'onboarding, puis modification |
| `GET /api/entries?from&to`, `GET/PUT/DELETE /api/entries/{yyyy-MM-dd}` | Une ligne par jour : totaux et description |
| `GET /api/weights?from&to`, `PUT/DELETE /api/weights/{date}` | Pesées |
| `GET /api/stats?period=week\|month\|sixMonths\|year&date=&today=` | KPIs et séries pour les graphiques |
| `GET/POST /api/api-keys`, `DELETE /api/api-keys/{id}` | Clés d'accès du serveur MCP (JWT uniquement) |
| `POST /mcp` | Serveur MCP (voir plus bas) |
| `GET /health` | Health check utilisé par Render |

Swagger est exposé à `/swagger` dans tous les environnements, y compris en production.

## Serveur MCP

L'API expose un serveur MCP (transport HTTP, sans session) sur `/mcp`. Il fait pour l'utilisateur connecté la même chose que l'application web, avec les mêmes services et validateurs.

| Outil | Équivalent dans l'application |
|---|---|
| `get_profile`, `get_goals`, `set_goals` | Profil, onboarding, objectifs |
| `list_days`, `get_day`, `save_day`, `delete_day` | Journal et feuille de saisie d'une journée |
| `parse_meal_text`, `save_day_from_text` | « Analyser le texte » : lit le tableau de Claude et enregistre la journée |
| `list_weights`, `log_weight`, `delete_weight` | Pesées |
| `get_stats` | Résumé et Tendances (`week`, `month`, `sixMonths`, `year`) |

Ne sont volontairement pas exposés : inscription, connexion, changement de mot de passe et gestion des clés, qui restent réservés à l'application web.

**Authentification.** `/mcp` accepte soit le JWT de l'application, soit une clé d'accès personnelle (`ct_...`), plus pratique car elle n'expire pas toutes les 15 minutes. Une clé n'est acceptée que sur `/mcp`.

1. Dans l'application, ouvrez **Profil → Accès Claude (MCP)** et touchez **Nouvelle clé**. Le secret n'est affiché qu'une fois : copiez-le, avec la commande toute prête pour Claude Code.
2. Le même écran liste les clés (dernière utilisation, expiration) et permet de les révoquer. Dix clés actives au maximum.

Côté API : `GET/POST /api/api-keys` et `DELETE /api/api-keys/{id}`, avec le JWT de l'application.

**Brancher Claude** (remplacez `<clé>` par le secret) :

```bash
claude mcp add --transport http calories https://caloriestracker-jnm8.onrender.com/mcp --header "Authorization: Bearer <clé>"
```

Pour Claude Desktop, passez par le pont `mcp-remote` dans `claude_desktop_config.json` :

```json
{ "mcpServers": { "calories": { "command": "npx", "args": [
  "-y", "mcp-remote", "https://caloriestracker-jnm8.onrender.com/mcp",
  "--header", "Authorization:${CALORIES_AUTH}" ],
  "env": { "CALORIES_AUTH": "Bearer <clé>" } } } }
```

Le connecteur personnalisé de claude.ai exige OAuth, que l'API ne propose pas : il ne peut pas s'y connecter.

## Lancer en local

```bash
# 1. Secrets locaux (jamais commités)
cd src/CaloriesTracker.Api
dotnet user-secrets set "Jwt:Key" "<au moins 32 caractères aléatoires>"
dotnet user-secrets set "ConnectionStrings:Default" "<chaîne Npgsql, voir plus bas>"

# 2. API sur http://localhost:5092 (applique les migrations au démarrage en Development)
dotnet run --launch-profile http

# 3. Front sur http://localhost:4200
cd ../../frontend && npm install && npm start
```

## Base Supabase

1. Créez le projet Supabase en région Europe et notez le mot de passe de la base.
2. Dans le dashboard, ouvrez **Connect**, choisissez **Session pooler** (port 5432) et copiez les valeurs. L'utilisateur a la forme `postgres.<project-ref>`.
3. Convertissez la chaîne au format Npgsql :
   `Host=aws-0-<region>.pooler.supabase.com;Port=5432;Database=postgres;Username=postgres.<ref>;Password=<mdp>;SSL Mode=Require;Trust Server Certificate=true`
4. Appliquez les migrations, d'une de ces deux façons :
   - au démarrage de l'API, avec `Database__MigrateOnStartup=true` ;
   - à la main : `dotnet ef database update -p src/CaloriesTracker.Infrastructure -s src/CaloriesTracker.Api`.

Les tables sont créées dans le schéma `app`. L'API REST de Supabase ne l'expose pas, il n'est donc pas joignable avec la clé `anon`.

Pour ajouter une migration :
`dotnet ef migrations add <Nom> -p src/CaloriesTracker.Infrastructure -s src/CaloriesTracker.Api -o Persistence/Migrations`

## Déploiement

**Render (API)** : créez un Web Service de type Docker avec ces réglages :
- Dockerfile Path : `src/CaloriesTracker.Api/Dockerfile`, Docker Context : `.`
- Health Check Path : `/health`
- Variables d'environnement :

| Variable | Valeur |
|---|---|
| `ConnectionStrings__Default` | chaîne Supabase du pooler (format Npgsql) |
| `Jwt__Key` | secret aléatoire de 32 caractères ou plus |
| `Jwt__Issuer` / `Jwt__Audience` | `calories-tracker-api` / `calories-tracker-web` |
| `Cors__AllowedOrigins__0` | URL Vercel de production, par ex. `https://calories-tracker.vercel.app` |
| `Database__MigrateOnStartup` | `true` |
| `ASPNETCORE_ENVIRONMENT` | `Production` |

Sur le plan gratuit, Render met le service en veille. Le premier appel après une période d'inactivité prend une trentaine de secondes, et le front affiche alors un message adapté.

**Vercel (front)** :
- Root Directory : `frontend`. Le fichier `vercel.json` définit le build, le dossier de sortie `dist/frontend/browser` et la réécriture SPA.
- Avant le déploiement, renseignez l'URL Render dans `frontend/src/environments/environment.ts` (`apiUrl`).

## Saisie depuis Claude

Dans la feuille de saisie d'une journée, collez le tableau que renvoie Claude (`| Aliment | kcal | Prot | Gluc | Lip |`) puis appuyez sur **Analyser le texte**. Les champs suivants sont remplis automatiquement :
- calories, protéines, glucides et lipides, depuis la ligne « Total journée » ;
- les fibres, depuis « Fibres estimées ~9 / 30 g » ;
- les calories actives, depuis « 900 kcal actives brûlées ».

Le tableau est conservé dans la description et réaffiché tel quel dans le Résumé.
