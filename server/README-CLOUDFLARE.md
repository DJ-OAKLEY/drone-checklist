# Checklist Drone — Cloudflare Pages et Dropbox

L'application est servie par Cloudflare Pages et ses routes `functions/api/` constituent l'API same-origin. Le jeton de renouvellement Dropbox est chiffré avec AES-GCM puis conservé dans Cloudflare KV. Aucun disque Render ni `DROPBOX_TOKEN_FILE` n'est nécessaire.

## Paramètres du projet Cloudflare Pages

- Dépôt : `DJ-OAKLEY/drone-checklist`
- Branche de production : `main`
- Root directory : `/` (racine du dépôt)
- Framework preset : `None`
- Build command : laisser vide
- Build output directory : `.` (racine du dépôt; `index.html` est à cet emplacement)
- Preview builds : facultatif. Pour éviter des URLs OAuth de prévisualisation différentes, il est recommandé de désactiver les previews jusqu'à ce que le déploiement de production fonctionne.
- Cloudflare Access : désactivé pour ce site public.

Le dépôt doit contenir `functions/api/[[path]].js`. Cloudflare Pages reconnaît ce fichier comme une fonction et route les appels `/api/*` vers lui.

## Créer le namespace KV et le binding

1. Dans Cloudflare Dashboard, ouvrez **Storage & databases → Workers KV** et créez un namespace, par exemple `DRONE_CHECKLIST`.
2. Ouvrez le projet Pages `drone-checklist` → **Settings → Functions → KV namespace bindings**.
3. Ajoutez un binding dont la variable est exactement `DRONE_KV` et sélectionnez le namespace créé.
4. Enregistrez puis redéployez le projet Pages après l'ajout du binding.

Le binding est utilisé pour stocker le jeton Dropbox chiffré. La fonction utilise Web Crypto, pris en charge dans l'environnement Cloudflare Workers.

## Secrets et variables du projet Pages

Dans **Settings → Variables and Secrets**, ajoutez ces valeurs pour l'environnement **Production** (et aussi Preview seulement si vous gardez les previews). Les secrets doivent être créés comme valeurs secrètes/chiffrées.

| Nom | Valeur |
|---|---|
| `DROPBOX_APP_KEY` | App key de l'application Dropbox dans Dropbox Developers. |
| `DROPBOX_APP_SECRET` | App secret de cette application; secret chiffré Cloudflare. |
| `APP_PASSWORD` | Mot de passe fort, unique, au moins 16 caractères; secret chiffré. |
| `SESSION_SECRET` | Secret aléatoire d'au moins 32 octets, stable entre déploiements; secret chiffré. |
| `PUBLIC_URL` | URL publique exacte du projet Pages, sans `/` final. Par exemple `https://drone-checklist.pages.dev`. |
| `DROPBOX_REDIRECT_URI` | `${PUBLIC_URL}/api/auth/callback`. Par exemple `https://drone-checklist.pages.dev/api/auth/callback`. |

N'ajoutez pas `DROPBOX_TOKEN_FILE`, `PORT` ou `DROPBOX_REFRESH_TOKEN`. Ne mettez jamais les secrets dans le dépôt GitHub ou le code du navigateur. Gardez `SESSION_SECRET` stable : sa modification rend le jeton Dropbox chiffré existant illisible et invalide les sessions.

Pour générer `SESSION_SECRET` sans l'exposer publiquement, utilisez un gestionnaire de mots de passe ou le générateur de secrets de votre choix. Ne le partagez pas dans une conversation.

## Dropbox Developers

Dans **Dropbox App Console → votre application → Settings → OAuth 2 → Redirect URIs**, ajoutez exactement la valeur de `DROPBOX_REDIRECT_URI`, y compris `/api/auth/callback`. Activez les permissions de contenu `files.content.read` et `files.content.write` et soumettez les changements. L'application utilise le flux OAuth avec `token_access_type=offline`.

## Déploiement et tests

Après l'ajout des fichiers et bindings, lancez ou attendez le déploiement Cloudflare Pages. Vérifiez :

- `https://drone-checklist.pages.dev/api/health` → JSON `{"ok":true,"service":"drone-checklist-cloudflare"}`.
- `https://drone-checklist.pages.dev/api/auth/status` → état de la session.
- Ouvrez le site sur le même domaine, allez dans **Historique des vols**, saisissez le mot de passe `APP_PASSWORD`, puis choisissez **Connecter Dropbox**.
- Autorisez l'application Dropbox; le retour doit se faire sur le même domaine et afficher le site.

N'utilisez pas l'ancienne URL Render pour cette version. Évitez les URL de preview pendant OAuth : elles ont une origine distincte et ne partagent pas les cookies du domaine de production.

## Limites et sécurité

- La page, les appels API et le cookie de session sont same-origin. Les routes POST/PUT valident l'origine.
- Le mot de passe protège l'interface, mais cette version ne dispose pas encore d'un limiteur de tentatives de connexion distribué. Utilisez un mot de passe long et unique et activez une protection anti-abus adaptée avant d'exposer largement le service.
- KV est un stockage à cohérence éventuelle; ce carnet est conçu pour un usage personnel et un seul historique partagé, pas pour des écritures simultanées par plusieurs utilisateurs.
- Les drones et la checklist restent dans le stockage local du navigateur; seul l'historique des vols est sauvegardé dans Dropbox.
