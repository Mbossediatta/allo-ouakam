# Mise en ligne pour la présentation

Tout est gratuit : **Neon** (base de données), **Render** (API), **Vercel** (site), **Uptime Robot** (surveillance).
Si le projet est validé, on passe Render en payant (voir la fin).

Comptez environ 45 minutes. Faites les étapes **dans l’ordre** : la base d’abord, puis l’API, puis le site.

---

## 0. Le code sur GitHub

Render et Vercel déploient depuis le dépôt `Mbossediatta/allo-ouakam`. Le code à jour doit y être poussé (branche `main`),
y compris `vercel.json` et `render.yaml`.

---

## 1. La base de données : Neon

1. Créez un compte sur **neon.tech**, puis **New project** :
   - Nom : `allo-ouakam`
   - Région : **AWS Europe Central (Frankfurt)**, la même que l’API
2. Dans **Connection details**, copiez la chaîne de connexion. Elle ressemble à
   `postgresql://utilisateur:motdepasse@ep-xxxx.eu-central-1.aws.neon.tech/neondb?sslmode=require`
   Gardez-la pour vous : c’est la clé de la base.

### 1 bis. Copier votre base locale dans Neon

Ainsi la présentation montre exactement ce que vous avez saisi : actualités, photos, vidéo du stade, quartiers, comptes.
Les photos et vidéos sont maintenant **dans la base** : elles partent avec elle.

Dans PowerShell, depuis le dossier du projet (remplacez les deux adresses) :

```powershell
$local = "postgres://utilisateur:motdepasse@localhost:5432/allo_ouakam"   # celle de server\.env
$neon  = "postgresql://...neon.tech/neondb?sslmode=require"               # celle de Neon

& "C:\Program Files\PostgreSQL\15\bin\pg_dump.exe" --no-owner --no-acl --format=custom -f ouakam.dump $local
& "C:\Program Files\PostgreSQL\15\bin\pg_restore.exe" --no-owner --no-acl -d $neon ouakam.dump
```

Puis, **obligatoire** : fermer les sessions copiées et **désactiver le compte de développement**
(77 000 00 00 / demo2026, dont le mot de passe est connu) :

```powershell
& "C:\Program Files\PostgreSQL\15\bin\psql.exe" $neon -c "DELETE FROM sessions; UPDATE staff SET active = false WHERE phone = '770000000';"
Remove-Item ouakam.dump
```

> Variante « base vide » : au lieu de la copie, lancez l’API une première fois (étape 2), puis
> `npm run import:ouakam` (voir l’étape 5 pour viser Neon) et créez les comptes.

---

## 2. L’API : Render

1. Créez un compte sur **render.com** et reliez-le à GitHub.
2. **New → Blueprint**, choisissez le dépôt `allo-ouakam`. Render lit `render.yaml` et propose le service
   **allo-ouakam-api**.
3. Il demande **DATABASE_URL** : collez la chaîne de Neon. Validez.
4. Attendez la fin du déploiement (3 à 5 minutes), puis ouvrez :
   `https://allo-ouakam-api.onrender.com/api/health`
   Vous devez voir `{"ok":true,"db":"ok",...}`.

> Si Render vous donne une autre adresse (le nom était déjà pris), remplacez
> `allo-ouakam-api.onrender.com` dans **vercel.json** par la vôtre, et poussez le changement.

Au démarrage, l’API met la base à jour toute seule (migrations). Il n’y a rien à lancer à la main.

---

## 3. Le site : Vercel

1. Créez un compte sur **vercel.com** et reliez-le à GitHub.
2. **Add New → Project**, importez `allo-ouakam`. Laissez les réglages proposés (Vite, `npm run build`, `dist`) :
   ils viennent de `vercel.json`. **N’ajoutez pas** de variable `VITE_API_URL`.
3. **Deploy**. Vous obtenez une adresse du type `https://allo-ouakam.vercel.app`.
4. Vérifiez :
   - `https://allo-ouakam.vercel.app/api/health` répond `{"ok":true,...}` : le site parle bien à l’API ;
   - la page d’accueil, une actualité avec photo, la vidéo du stade ;
   - `/admin` : connexion d’un agent.

Pourquoi `/api` passe par Vercel : le navigateur croit parler au même site, donc le cookie de connexion des agents
est accepté partout, y compris sur iPhone.

---

## 4. La surveillance : Uptime Robot

Créez trois moniteurs **HTTP(s)** sur **uptimerobot.com** :

| Moniteur | Adresse | Intervalle | À quoi il sert |
|---|---|---|---|
| API éveillée | `https://allo-ouakam-api.onrender.com/api/health/live` | **5 min** | Empêche Render gratuit de se mettre en veille (sinon 50 s d’attente). Ne touche pas à la base. |
| API + base | `https://allo-ouakam.vercel.app/api/health` | 30 min | Vérifie toute la chaîne : site → API → base. Répond **503** si la base est en panne. |
| Site | `https://allo-ouakam.vercel.app/` | 30 min | Le site s’affiche. |

Pour le moniteur « API + base », vous pouvez choisir le type **Keyword** avec le mot `"ok":true`.

Pourquoi deux routes : la base gratuite de Neon s’endort quand personne ne s’en sert, et son temps de calcul gratuit
est limité. `/api/health/live` garde l’API réveillée **sans** réveiller la base toutes les 5 minutes.

---

## 5. Les comptes pour la présentation

Les comptes se créent depuis votre ordinateur, en visant la base Neon (dossier `server`) :

```powershell
cd server
$env:DATABASE_URL = "postgresql://...neon.tech/neondb?sslmode=require"
npm run staff:create -- --phone "77 123 45 67" --name "Prénom Nom" --role "Administrateur"
npm run staff:create -- --phone "77 234 56 78" --name "Prénom Nom" --role "Agent relais"
npm run staff:create -- --phone "77 345 67 89" --name "Prénom Nom" --role "Maire"
Remove-Item Env:DATABASE_URL
```

Chaque commande affiche un **mot de passe provisoire**, à changer à la première connexion.
Rôles possibles : Maire, Cabinet du maire, Relations avec les usagers, Services techniques, Communication,
Administrateur, Agent relais, Super-admin.

**Super-admin** (le responsable du site) : tout ce que fait l’administrateur, plus la page « Supervision du site »
(visites, problèmes techniques, santé du système, activité des agents). Depuis l’espace mairie, seul un super-admin
peut en nommer un autre : le premier se crée donc avec cette commande. Avec un numéro déjà inscrit, la commande
change le rôle du compte et lui donne un nouveau mot de passe provisoire.

```powershell
npm run staff:create -- --phone "77 123 45 67" --name "Prénom Nom" --role "Super-admin"
```

`Remove-Item Env:DATABASE_URL` à la fin : sinon les prochaines commandes de ce terminal viseraient encore Neon.

---

## Avant la présentation

- **La veille** : vérifiez que les trois moniteurs sont verts, connectez-vous avec chaque compte.
- **Installez l’application** sur le téléphone ou la tablette de démonstration (site → bandeau « Installer » ;
  agent relais → `/admin`, carte « Installer l’application »).
- **Testez sans réseau** sur ce téléphone : mode avion, faites un signalement « pour un habitant », remettez le réseau.

## Limites de la version gratuite

- **Neon gratuit** : 0,5 Go. Largement assez (les fichiers pèsent aujourd’hui 7 Mo).
- **Gros fichiers de l’espace mairie** (vidéos jusqu’à 40 Mo) : ils passent par Vercel. Si un envoi échoue,
  préférez des vidéos courtes pour la démo.
- **Render gratuit** redémarre parfois : sans conséquence, tout est dans la base.

## Si le projet est validé

1. Render : passer **allo-ouakam-api** en plan **Starter** (dans `render.yaml` : `plan: starter`). Plus de mise en veille ;
   le moniteur « API éveillée » devient facultatif.
2. Neon : passer en payant si la base approche 0,5 Go, ou pour les sauvegardes avec retour en arrière.
3. Un nom de domaine de la mairie (par exemple `allo.commune-ouakam.com`) à brancher dans Vercel.
4. Supprimer définitivement le compte de développement (77 000 00 00) s’il est encore dans la base.
