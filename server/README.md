# Render API for drone-checklist

Deploy this folder as a Render Web Service.

- Runtime: Node
- Root directory: `server`
- Build command: `npm install`
- Start command: `npm start`
- Health check: `/api/health`

Required environment variables:

- `DROPBOX_APP_KEY=cvvwn2j8pean1sd`
- `DROPBOX_APP_SECRET=<secret from Dropbox>`
- `DROPBOX_REFRESH_TOKEN=<refresh token obtained through Dropbox OAuth>`
- `DROPBOX_REDIRECT_URI=https://<render-service>.onrender.com/api/auth/callback`
- `FRONTEND_URL=https://dj-oakley.github.io`

Never commit `DROPBOX_APP_SECRET` or `DROPBOX_REFRESH_TOKEN`.
