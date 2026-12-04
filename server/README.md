# API Render sécurisée pour Checklist Drone

## Architecture

Le service Render sert l'application web et son API sur **la même origine HTTPS**. L'accès au carnet est protégé par un mot de passe partagé (`APP_PASSWORD`) et un cookie de session `HttpOnly`, `Secure`, `SameSite=Strict`. Le token Dropbox de renouvellement est chiffré AES-256-GCM et conservé sur un disque persistant Render, jamais envoyé au navigateur. Les tokens d'accès temporaires sont renouvelés côté serveur.

> Utilisez l'URL Render pour accéder à l'application. GitHub Pages ne peut pas partager le cookie de session same-origin avec l'API Render. Le site GitHub Pages peut rester activé, mais il ne doit pas servir de point d'accès au carnet connecté.

## Création du service Render

1. Dans Render, choisissez **New + → Web Service**, puis connectez `DJ-OAKLEY/drone-checklist`.
2. Paramètres :
   - Runtime : **Node**
   - Root Directory : `.` (racine du dépôt)
   - Build Command : `npm --prefix server install`
   - Start Command : `npm --prefix server start`
   - Health Check Path : `/api/health`
3. Créez un disque persistant (Render **Disk**) : Mount Path `/var/data`, Size 1 GB. Le service doit utiliser une offre Render qui permet les disques persistants.
4. Ajoutez les variables d'environnement ci-dessous, puis déployez.

## Variables Render

- `DROPBOX_APP_KEY` : clé de l'application Dropbox (l'identifiant communiqué, pas un secret).
- `DROPBOX_APP_SECRET` : App Secret depuis la console Dropbox Developers. Ne le mettez pas dans GitHub.
- `APP_PASSWORD` : mot de passe fort, unique, au moins 16 caractères ; il protège l'accès web.
- `SESSION_SECRET` : secret aléatoire d'au moins 32 caractères. Générer avec `openssl rand -hex 32`.
- `PUBLIC_URL` : URL HTTPS attribuée au service, par exemple `https://drone-checklist-api.onrender.com`, sans `/` final.
- `DROPBOX_REDIRECT_URI` : `https://<nom-du-service>.onrender.com/api/auth/callback`.
- `DROPBOX_TOKEN_FILE` : `/var/data/dropbox-token.enc`.
- `NODE_ENV` : `production`.

N'ajoutez pas de variable `DROPBOX_REFRESH_TOKEN` : la connexion Dropbox OAuth la génère puis le serveur l'enregistre chiffrée sur le disque persistant.

## Configuration Dropbox

Dans la console Dropbox Developers, ouvrez l'application `drone-checklist` :

1. Choisissez l'accès **App folder** si possible et activez les permissions de contenu `files.content.read` et `files.content.write`.
2. Dans **OAuth 2 → Redirect URIs**, ajoutez exactement la valeur Render de `DROPBOX_REDIRECT_URI`.
3. Sauvegardez les modifications.

Le service demande le flux Authorization Code avec `token_access_type=offline`. L'App Secret et le refresh token restent exclusivement dans Render / le disque persistant.

## Première connexion et vérification

1. Après déploiement, ouvrir `https://<nom-du-service>.onrender.com/` (et non l'URL GitHub Pages).
2. Saisir `APP_PASSWORD`, puis choisir **Connecter Dropbox** et autoriser l'application.
3. Vérifier `/api/health`, puis ouvrir l'onglet Historique. Si aucun fichier n'existe dans le dossier applicatif Dropbox, l'interface indique « Aucun vol enregistré ».
4. Ne jamais coller le Dropbox App Secret ou un token dans le site, le code, une issue ou ce dépôt.

## Réglages Dropbox avec App folder

Avec l'accès App folder, Dropbox limite l'application à son dossier dédié. Le chemin `/drone/historique-vols.json` est relatif à ce dossier, comme dans la version actuelle du site. Les données existantes stockées hors de ce dossier ne sont pas automatiquement déplacées : faites une sauvegarde et copiez-les dans le dossier applicatif si nécessaire.

## Maintenance

- Gardez `SESSION_SECRET` stable : le changer invalide toutes les sessions et rend le token chiffré illisible ; dans ce cas, reconnectez Dropbox.
- Le disque est requis pour conserver le refresh token après redémarrage/redéploiement.
- Limiteur de tentatives de connexion, contrôle d'origine same-origin, validation de session signée, cookie sécurisé, limite de taille des requêtes.
- Les drones et la checklist restent stockés localement dans le navigateur, comme auparavant ; seul l'historique des vols est dans Dropbox.
