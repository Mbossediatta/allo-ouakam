# Serveur Allô Ouakam

API en Node + TypeScript (Fastify), base PostgreSQL.

**Branché :** tout l’espace mairie — signalements, rendez-vous et agenda, aides et financements (aides publiées et dossiers des habitants, avec leurs pièces jointes), budget participatif, consultation, actualités, chantiers, emploi, quartiers (avec leur population), équipements de la carte, annuaire des artisans, journal vocal (fichier envoyé depuis l’espace mairie), photos et messages vocaux des signalements, comptes des agents, journal d’activité — et les pages du portail qui lisent ces contenus. Les statistiques par quartier comptent les écoles et structures de santé à partir des équipements.
**Aucune donnée fictive :** la base part vide (seuls les 6 quartiers sont créés au premier démarrage).
**Reste à faire :** vérification des numéros par SMS (le code 1234 est encore simulé côté site). Les droits par rôle sont appliqués module par module (`src/permissions.ts`).

## Démarrer en développement

```bash
cd server
cp .env.example .env     # une fois
npm install              # une fois
npm run dev              # API sur http://127.0.0.1:8787
```

Puis, à la racine du projet, `npm run dev` lance le site : Vite relaie `/api` vers le serveur. Le site a besoin du serveur pour fonctionner.

Sans `DATABASE_URL`, le serveur utilise **PGlite** (le moteur PostgreSQL embarqué, données dans `server/.data`) : rien à installer.
Avec `SEED_DEMO=1`, il crée un compte administrateur de développement (77 000 00 00 / demo2026), et rien d’autre.

## Brancher un vrai PostgreSQL

```sql
-- dans psql, en tant que postgres
CREATE USER allo_ouakam WITH PASSWORD 'un-mot-de-passe-long';
CREATE DATABASE allo_ouakam OWNER allo_ouakam;
```

Puis dans `server/.env` : `DATABASE_URL=postgres://allo_ouakam:un-mot-de-passe-long@localhost:5432/allo_ouakam`.
Les tables sont créées au démarrage (migrations dans `src/migrate.ts`).

## Créer un compte d'agent

```bash
npm run staff:create -- --phone "77 123 45 67" --name "Awa Diop" --role "Cabinet du maire"
```

Le mot de passe provisoire est affiché une seule fois. Relancer la commande pour le même numéro donne un nouveau mot de passe et ferme ses sessions.

## Tests

```bash
npm test   # base PGlite en mémoire : aucune donnée réelle touchée
```

## Production

- `NODE_ENV=production`, `DATABASE_URL` obligatoire, **pas** de `SEED_DEMO`.
- Servir le site et l'API sous le même domaine (ex. `/api` derrière le même proxy), ou renseigner `WEB_ORIGIN` côté serveur et `VITE_API_URL` côté site.
- HTTPS obligatoire : les cookies de session sont alors marqués `Secure`.
- `npm run build` puis `npm start`.

## Sécurité en place

- Mots de passe : scrypt avec sel, jamais en clair ; temps de réponse identique pour un numéro inconnu.
- Session : jeton aléatoire dans un cookie `httpOnly`, `SameSite=Strict`, limité à `/api`, 12 h ; seule son empreinte est stockée.
- Limites de débit : connexion (10 / 15 min), envoi de signalement (10 / h), suivi (30 / min).
- Suivi public : ni message, ni téléphone, ni position ; numéros de suivi tirés au hasard.
- Chaque action d'un agent est inscrite au journal, dans la même transaction que la modification.

## Fichiers envoyés

- Photos et messages vocaux des signalements : **privés**, lisibles seulement par un agent connecté, une fois rattachés au signalement. Les pièces jointes d'un formulaire abandonné sont effacées après 24 h.
- Médias publiés par la mairie (journal vocal) : publics.
- Le format est reconnu dans le contenu du fichier (JPEG, PNG, WebP ; WebM, OGG, MP4/M4A, MP3, WAV), jamais d'après son nom. Plafonds : 8 Mo par photo, 6 Mo par message vocal, 40 Mo pour un média de la mairie. Le site réduit les photos avant l'envoi.
- Les octets sont dans `UPLOAD_DIR` (par défaut `server/.data/uploads`), la fiche dans la table `files`. **En production, sauvegardez ce dossier avec la base**, et autorisez des requêtes de 40 Mo sur le proxy (Nginx : `client_max_body_size 40m;`).

## Données de départ (publiques et sourcées)

```bash
npm run import:ouakam
```

Ajoute, sans doublon si on le relance : 26 équipements de la commune tirés d'OpenStreetMap (écoles, santé, marchés, dans la limite « Commune de Ouakam »), des actualités publiées par la commune et le chantier de pavage de la Cité Avion. Rien n'est inventé : ni chef de quartier, ni artisan, ni chiffre. Les sources sont indiquées en tête de `scripts/import-ouakam.ts`.

## Mots de passe des agents

Un compte créé (espace mairie ou `staff:create`) reçoit un mot de passe provisoire. À la première connexion, l'agent doit le remplacer (10 caractères au moins) : le serveur refuse tout le reste tant que ce n'est pas fait. Chaque agent peut ensuite changer son mot de passe depuis le menu ; ses autres sessions sont alors fermées.
