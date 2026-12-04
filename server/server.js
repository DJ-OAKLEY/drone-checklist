import "dotenv/config";
import express from "express";
import cors from "cors";
import crypto from "node:crypto";

const app = express();

const {
  PORT = 10000,
  DROPBOX_APP_KEY,
  DROPBOX_APP_SECRET,
  DROPBOX_REFRESH_TOKEN,
  DROPBOX_REDIRECT_URI,
  FRONTEND_URL = "https://dj-oakley.github.io",
  SESSION_SECRET = crypto.randomBytes(32).toString("hex")
} = process.env;

if (!DROPBOX_APP_KEY || !DROPBOX_APP_SECRET || !DROPBOX_REFRESH_TOKEN || !DROPBOX_REDIRECT_URI) {
  console.warn("Dropbox OAuth configuration is incomplete. Set app key, secret, refresh token and redirect URI in Render.");
}

app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));
app.use(cors({
  origin: [FRONTEND_URL, "http://localhost:5500", "http://127.0.0.1:5500"],
  methods: ["GET", "POST", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"]
}));

const DROPBOX_API = "https://api.dropboxapi.com";
const DROPBOX_CONTENT = "https://content.dropboxapi.com";
const HISTORY_PATH = "/drone/historique-vols.json";

async function getAccessToken() {
  if (!DROPBOX_REFRESH_TOKEN) throw new Error("DROPBOX_REFRESH_TOKEN n'est pas configuré.");

  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: DROPBOX_REFRESH_TOKEN,
    client_id: DROPBOX_APP_KEY,
    client_secret: DROPBOX_APP_SECRET
  });

  const response = await fetch(`${DROPBOX_API}/oauth2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body
  });

  if (!response.ok) {
    const details = await response.text();
    throw new Error(`Impossible de renouveler le token Dropbox (${response.status})`);
  }

  return (await response.json()).access_token;
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "drone-checklist-api" });
});

app.get("/api/auth/status", async (_req, res) => {
  try {
    await getAccessToken();
    res.json({ connected: true });
  } catch (error) {
    res.status(503).json({ connected: false, error: error.message });
  }
});

app.get("/api/flights", async (_req, res) => {
  try {
    const accessToken = await getAccessToken();
    const response = await fetch(`${DROPBOX_CONTENT}/2/files/download`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Dropbox-API-Arg": JSON.stringify({ path: HISTORY_PATH })
      }
    });

    if (response.status === 409) {
      const details = await response.text();
      if (details.includes("path/not_found")) return res.json([]);
      return res.status(502).json({ error: "Fichier Dropbox introuvable ou inaccessible." });
    }

    if (!response.ok) return res.status(response.status).json({ error: `Erreur Dropbox ${response.status}` });

    const text = await response.text();
    if (!text.trim()) return res.json([]);

    const flights = JSON.parse(text);
    res.json(Array.isArray(flights) ? flights : []);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
});

app.put("/api/flights", async (req, res) => {
  try {
    if (!Array.isArray(req.body)) {
      return res.status(400).json({ error: "Le corps doit être un tableau de vols." });
    }

    const accessToken = await getAccessToken();
    const content = JSON.stringify(req.body, null, 2);
    const response = await fetch(`${DROPBOX_CONTENT}/2/files/upload`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Dropbox-API-Arg": JSON.stringify({
          path: HISTORY_PATH,
          mode: "overwrite",
          autorename: false,
          mute: true,
          strict_conflict: false
        }),
        "Content-Type": "application/octet-stream"
      },
      body: content
    });

    if (!response.ok) {
      const details = await response.text();
      return res.status(response.status).json({ error: `Erreur Dropbox ${response.status}` });
    }

    res.json({ ok: true, flights: req.body });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
});

app.delete("/api/flights", async (_req, res) => {
  try {
    const accessToken = await getAccessToken();
    const response = await fetch(`${DROPBOX_API}/2/files/upload`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/octet-stream",
        "Dropbox-API-Arg": JSON.stringify({ path: HISTORY_PATH, mode: "overwrite", mute: true })
      },
      body: "[]"
    });

    if (!response.ok) return res.status(response.status).json({ error: `Erreur Dropbox ${response.status}` });
    res.json({ ok: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
});

app.listen(Number(PORT), () => {
  console.log(`Drone Checklist API listening on port ${PORT}`);
});
