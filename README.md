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
| `GET /api/entries?from&to`, `GET/PUT/DELETE /api/entries/{yyyy-MM-dd}` | Une ligne par jour : totaux, pas et description |
| `PUT /api/entries/{yyyy-MM-dd}/steps` | Pas de la journée seuls (crée la journée au besoin, sans toucher aux repas) |
| `GET /api/weights?from&to`, `PUT/DELETE /api/weights/{date}` | Pesées, avec la composition corporelle facultative (IMC, masse grasse, muscle squelettique, graisse viscérale, métabolisme de base, eau, masse osseuse, protéines, masse non grasse, fréquence cardiaque). Une mesure absente du `PUT` garde la valeur déjà enregistrée |
| `POST /api/weights/parse` | Lit un relevé de balance collé en texte (Huawei Health, Zepp…, FR/EN) sans rien enregistrer |
| `GET /api/stats?period=week\|month\|sixMonths\|year&date=&today=` | KPIs et séries pour les graphiques |
| `GET /api/shares`, `POST /api/shares/requests`, `POST /api/shares/{id}/accept`, `PUT/DELETE /api/shares/{id}` | Partage du suivi entre comptes (voir plus bas) |
| `GET/POST /api/api-keys`, `DELETE /api/api-keys/{id}` | Clés d'accès du serveur MCP (JWT uniquement) |
| `POST /mcp` | Serveur MCP (voir plus bas) |
| `GET /health` | Health check utilisé par Render |

Swagger est exposé à `/swagger` dans tous les environnements, y compris en production.

## Trophées et records

L'onglet **Trophées** reprend la vitrine d'Apple Fitness. `GET /api/achievements` (et l'outil MCP `get_achievements`) recalcule tout sur l'historique complet ; rien n'est stocké.

- **Médailles** : dessinées dans l'esprit des récompenses Apple Fitness, en quatre factures. Émail cloisonné d'or avec grand chiffre en fil d'or (Régularité, Poids). Hexagone d'émail à bandeau de métal gravé : or pour les Défis, argent pour la Nutrition. Laque noire et pictogramme en or massif (Activité, Pas). Moitié or gravé et moitié noire à chevrons pour les plus grosses journées (flammes, 15 000 pas et plus). Un reflet les balaie de temps en temps, les défis scintillent, elles s'inclinent sous le doigt, et la fiche fait tourner une vraie pièce avec sa tranche. Une médaille à gagner n'est qu'une gravure grise, avec sa progression.
- **Trophées à répétition** : Journée parfaite, Double / Triple / Quadruple flamme (2, 3 ou 4 fois l'objectif actif), Brasier, 15 000 / 20 000 / 30 000 pas en un jour. Le nombre de fois s'affiche sous la médaille.
- **Défis** : Journée complète (les cinq objectifs du jour : calories sous le plafond, protéines, fibres, calories actives, pas), et sept défis de semaine sur 7 jours d'affilée, regagnés à chaque nouvelle tranche de 7 jours : sous le plafond, protéines, fibres, calories actives, pas, Semaine parfaite (les trois anneaux) et Semaine complète (les cinq objectifs).
- **Animations d'anneaux** : chaque objectif du jour atteint (aujourd'hui ou hier) déclenche une animation classique, un anneau par objectif dans sa couleur. Les défis et les flammes ont chacun leur animation rare (Feu, Or, Améthyste, Émeraude, Saphir, Rubis, Jade, Prisme, Supernova) : un anneau par jour pour les semaines. Elle remplace la médaille plein écran et se rejoue depuis la fiche du trophée (« Voir l'animation »).
- **Pas** : objectif de pas (10 000 par défaut, modifiable dans Profil → Objectifs) atteint 1, 30 et 100 fois, semaine (lundi–dimanche) à 8 000 pas de moyenne (56 000 pas cumulés, regagnée chaque semaine), 7 et 30 jours d'affilée, 100 000 et 1 000 000 de pas cumulés.
- **Journée parfaite** : les trois anneaux fermés (calories sous le plafond, protéines et fibres au minimum).
- **Records** : calories actives en un jour, semaine la plus active, pas en un jour, semaine la plus marchée, série objectif de pas, plus longue série, série de journées parfaites, poids le plus bas, plus gros déficit.
- **Célébration** : un trophée gagné depuis la dernière visite arrive en plein écran, avec une mise en scène propre à sa famille. Pas : deux marcheurs laissent des empreintes lumineuses jusqu'à la médaille, qui arrive en marchant. Activité : elle surgit d'un brasier sous une pluie de braises. Nutrition : les trois anneaux se ferment autour d'elle et lâchent feuilles et gouttes. Poids : elle s'élève et flotte parmi des bulles. Régularité : un calendrier de pastilles s'allume jour après jour, puis elle tombe comme un tampon. Les défis ont leur animation d'anneaux rare. « Voir l'animation », dans la fiche d'un trophée gagné, rejoue la sienne. Les trophées déjà vus sont mémorisés par compte dans le navigateur (`localStorage`).
- **Flamme** : la carte « Actives brûlées » du Résumé porte une flamme qui grandit avec le ratio calories actives / objectif (Éteint, Braises, Ça chauffe, En feu, Brasier, Incandescent). Au-delà de 100 % elle lâche des étincelles, au-delà de 300 % son cœur blanchit.

Toutes les animations respectent « Réduire les animations » : la flamme reste fixe, les confettis disparaissent.

## Partage du suivi

Un utilisateur peut consulter le suivi d'un autre, une fois que celui-ci a accepté.

1. **Demander.** Dans **Profil → Partage**, B saisit l'email du compte de A et l'accès souhaité, puis envoie la demande.
2. **Accepter.** A voit un badge sur l'onglet Profil. Sous **Demandes reçues**, A choisit le niveau puis **Accepter**, ou **Refuser** :
   - **Consultation seule** : B voit les journées, les pesées, les objectifs et les statistiques de A.
   - **Consultation et saisie** : B peut aussi saisir, modifier et supprimer des journées et des pesées de A.
3. **Consulter.** Sous **Suivis partagés avec moi**, B touche **Consulter**. Le Résumé, les Tendances et le Journal affichent alors le suivi de A, avec un bandeau « Suivi de A » en haut. **Mon suivi** dans ce bandeau ramène au sien.
4. **Gérer.** A peut changer le niveau ou retirer l'accès à tout moment (**Ont accès à mon suivi**). B peut quitter un suivi ou annuler une demande.

Le partage est à sens unique : si A veut aussi voir le suivi de B, A fait sa propre demande. Les objectifs ne se modifient que sur son propre compte.

Côté API, les routes de suivi (`/api/entries`, `/api/weights`, `/api/stats`, `GET /api/goals`) acceptent un paramètre `ownerId` facultatif. Sans lui, on lit son propre suivi. Avec lui, le serveur vérifie qu'un partage accepté existe : lecture pour GET, « consultation et saisie » pour PUT et DELETE. Sinon il répond 403.

## Serveur MCP

L'API expose un serveur MCP (transport HTTP, sans session) sur `/mcp`. Il fait pour l'utilisateur connecté la même chose que l'application web, avec les mêmes services et validateurs.

| Outil | Équivalent dans l'application |
|---|---|
| `get_profile`, `get_goals`, `set_goals`, `set_steps_goal` | Profil, onboarding, objectifs |
| `list_days`, `get_day`, `save_day`, `delete_day` | Journal et feuille de saisie d'une journée |
| `log_steps` | Pas de la journée seuls |
| `parse_meal_text`, `save_day_from_text` | « Analyser le texte » : lit le tableau de Claude et enregistre la journée |
| `list_weights`, `log_weight`, `delete_weight` | Pesées. `log_weight` accepte la composition corporelle : envoyez à Claude la capture d'écran de votre balance, il lit les mesures et les enregistre |
| `parse_weight_text`, `log_weight_from_text` | Tendances → Poids → « Saisir une pesée » : lit un relevé de balance en texte et enregistre la pesée |
| `get_stats` | Résumé et Tendances (`week`, `month`, `sixMonths`, `year`) |
| `list_shared_profiles` | Suivis partagés avec moi. Leur `ownerId` se passe aux autres outils pour lire ou saisir chez l'autre |

Ne sont volontairement pas exposés : inscription, connexion, changement de mot de passe, gestion des clés et des partages (demander, accepter, retirer), qui restent réservés à l'application web.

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

**claude.ai et applications mobiles** : ajoutez le connecteur depuis le web, il apparaît ensuite sur iOS et Android avec le même compte.
Dans [claude.ai/settings/connectors](https://claude.ai/settings/connectors), choisissez **Ajouter un connecteur personnalisé**. Indiquez l'URL `https://caloriestracker-jnm8.onrender.com/mcp`. Sous **Request headers**, ajoutez `Authorization` avec la valeur `Bearer <clé>`. Pour changer la clé, supprimez le connecteur puis ajoutez-le de nouveau.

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
