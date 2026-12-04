import "dotenv/config";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";

const app = express();
const PORT = Number(process.env.PORT || 10000);
const APP_KEY = process.env.DROPBOX_APP_KEY;
const APP_SECRET = process.env.DROPBOX_APP_SECRET;
const APP_PASSWORD = process.env.APP_PASSWORD;
const SESSION_SECRET = process.env.SESSION_SECRET;
const PUBLIC_URL = (process.env.PUBLIC_URL || "").replace(/\/$/, "");
const REDIRECT_URI = process.env.DROPBOX_REDIRECT_URI;
const TOKEN_FILE = process.env.DROPBOX_TOKEN_FILE || path.resolve(".dropbox-token.enc");
const HISTORY_PATH = "/drone/historique-vols.json";
const SESSION_COOKIE = "drone_session";
const SESSION_TTL_SECONDS = 8 * 60 * 60;
const DROPBOX_API = "https://api.dropboxapi.com";
const DROPBOX_CONTENT = "https://content.dropboxapi.com";
const FRONTEND_ROOT = path.resolve(process.cwd(), "..");

for (const [name, value] of Object.entries({ DROPBOX_APP_KEY: APP_KEY, DROPBOX_APP_SECRET: APP_SECRET, APP_PASSWORD, SESSION_SECRET, PUBLIC_URL, DROPBOX_REDIRECT_URI: REDIRECT_URI })) {
  if (!value) throw new Error(`Missing required Render environment variable: ${name}`);
}
if (Buffer.byteLength(SESSION_SECRET) < 32) throw new Error("SESSION_SECRET must contain at least 32 bytes.");
if (new URL(PUBLIC_URL).protocol !== "https:") throw new Error("PUBLIC_URL must use HTTPS.");

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
app.use(express.json({ limit: "256kb" }));

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: "draft-8", legacyHeaders: false });

function sign(value) {
  return crypto.createHmac("sha256", SESSION_SECRET).update(value).digest("base64url");
}

function issueSession() {
  const payload = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS, nonce: crypto.randomBytes(16).toString("base64url") })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

function validSession(value) {
  if (!value || typeof value !== "string") return false;
  const [payload, signature, extra] = value.split(".");
  if (!payload || !signature || extra) return false;
  const expected = Buffer.from(sign(payload));
  const actual = Buffer.from(signature);
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return Number.isInteger(data.exp) && data.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

function readCookie(req, name) {
  const raw = req.headers.cookie || "";
  for (const part of raw.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() === name) return decodeURIComponent(part.slice(separator + 1).trim());
  }
  return "";
}

function requireSession(req, res, next) {
  if (!validSession(readCookie(req, SESSION_COOKIE))) return res.status(401).json({ error: "Session expirée. Connectez-vous à nouveau." });
  next();
}

function requireSameOrigin(req, res, next) {
  if (req.get("origin") !== PUBLIC_URL) return res.status(403).json({ error: "Origine de requête non autorisée." });
  next();
}

function encryptionKey() {
  return crypto.createHash("sha256").update(SESSION_SECRET).digest();
}

async function saveRefreshToken(refreshToken) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(refreshToken, "utf8"), cipher.final()]);
  const record = JSON.stringify({ iv: iv.toString("base64url"), tag: cipher.getAuthTag().toString("base64url"), data: encrypted.toString("base64url") });
  await fs.mkdir(path.dirname(TOKEN_FILE), { recursive: true });
  const temporary = `${TOKEN_FILE}.${process.pid}.tmp`;
  await fs.writeFile(temporary, record, { mode: 0o600 });
  await fs.rename(temporary, TOKEN_FILE);
}

async function loadRefreshToken() {
  try {
    const record = JSON.parse(await fs.readFile(TOKEN_FILE, "utf8"));
    const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(record.iv, "base64url"));
    decipher.setAuthTag(Buffer.from(record.tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(record.data, "base64url")), decipher.final()]).toString("utf8");
  } catch (error) {
    if (error.code === "ENOENT") return "";
    throw new Error("Le refresh token Dropbox stocké est illisible. Reconnectez Dropbox.");
  }
}

function createOAuthState() {
  const payload = Buffer.from(JSON.stringify({ created: Date.now(), nonce: crypto.randomBytes(24).toString("base64url") })).toString("base64url");
  return `${payload}.${sign(`oauth:${payload}`)}`;
}

function validOAuthState(value) {
  if (typeof value !== "string") return false;
  const [payload, signature, extra] = value.split(".");
  if (!payload || !signature || extra) return false;
  const expected = Buffer.from(sign(`oauth:${payload}`));
  const actual = Buffer.from(signature);
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return false;
  try {
    const { created } = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return Number.isFinite(created) && Date.now() - created < 10 * 60 * 1000 && created <= Date.now();
  } catch {
    return false;
  }
}

async function getAccessToken() {
  const refreshToken = await loadRefreshToken();
  if (!refreshToken) throw new Error("Dropbox n'est pas encore connecté. Connectez-vous à Dropbox depuis l'application.");

  const basic = Buffer.from(`${APP_KEY}:${APP_SECRET}`).toString("base64");
  const response = await fetch(`${DROPBOX_API}/oauth2/token`, {
    method: "POST",
    headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken })
  });

  if (!response.ok) {
    const details = await response.text();
    console.error("Dropbox token refresh failed:", response.status, details.slice(0, 500));
    throw new Error("Renouvellement Dropbox impossible. Reconnectez l'application Dropbox.");
  }
  return (await response.json()).access_token;
}

async function dropboxRequest(endpoint, accessToken, options = {}) {
  return fetch(`${DROPBOX_CONTENT}${endpoint}`, {
    ...options,
    headers: { Authorization: `Bearer ${accessToken}`, ...(options.headers || {}) }
  });
}

app.get("/api/health", (_req, res) => res.json({ ok: true, service: "drone-checklist-api" }));

app.get("/api/auth/status", (req, res) => {
  res.json({ authenticated: validSession(readCookie(req, SESSION_COOKIE)) });
});

app.post("/api/auth/login", requireSameOrigin, loginLimiter, (req, res) => {
  const password = req.body?.password;
  if (typeof password !== "string" || !crypto.timingSafeEqual(
    Buffer.from(crypto.createHash("sha256").update(password).digest()),
    Buffer.from(crypto.createHash("sha256").update(APP_PASSWORD).digest())
  )) return res.status(401).json({ error: "Mot de passe incorrect." });

  res.cookie(SESSION_COOKIE, issueSession(), {
    httpOnly: true,
    secure: true,
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_TTL_SECONDS * 1000
  });
  res.json({ ok: true });
});

app.post("/api/auth/logout", requireSameOrigin, requireSession, (_req, res) => {
  res.clearCookie(SESSION_COOKIE, { httpOnly: true, secure: true, sameSite: "strict", path: "/" });
  res.json({ ok: true });
});

app.get("/api/auth/dropbox", requireSession, (_req, res) => {
  const authorizationUrl = new URL("https://www.dropbox.com/oauth2/authorize");
  authorizationUrl.search = new URLSearchParams({
    client_id: APP_KEY,
    response_type: "code",
    token_access_type: "offline",
    redirect_uri: REDIRECT_URI,
    state: createOAuthState()
  }).toString();
  res.redirect(302, authorizationUrl.toString());
});

app.get("/api/auth/callback", async (req, res) => {
  if (req.query.error) return res.status(400).send("Autorisation Dropbox refusée. Vous pouvez revenir à l'application.");
  const { code, state } = req.query;
  if (typeof code !== "string" || !validOAuthState(state)) return res.status(400).send("État OAuth invalide ou expiré. Recommencez depuis l'application.");

  try {
    const basic = Buffer.from(`${APP_KEY}:${APP_SECRET}`).toString("base64");
    const response = await fetch(`${DROPBOX_API}/oauth2/token`, {
      method: "POST",
      headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code, grant_type: "authorization_code", redirect_uri: REDIRECT_URI })
    });
    const result = await response.json();
    if (!response.ok || !result.refresh_token) {
      console.error("Dropbox authorization exchange failed:", response.status, result.error_description || result.error || "missing refresh token");
      return res.status(502).send("Dropbox n'a pas fourni un accès renouvelable. Vérifiez le type de token et l'URI de redirection.");
    }
    await saveRefreshToken(result.refresh_token);
    res.redirect(303, `${PUBLIC_URL}/?dropbox=connected`);
  } catch (error) {
    console.error(error);
    res.status(500).send("Impossible d'enregistrer l'accès Dropbox. Vérifiez le disque persistant Render.");
  }
});

app.get("/api/flights", requireSession, async (_req, res) => {
  try {
    const accessToken = await getAccessToken();
    const response = await dropboxRequest("/2/files/download", accessToken, {
      method: "POST",
      headers: { "Dropbox-API-Arg": JSON.stringify({ path: HISTORY_PATH }) }
    });
    if (response.status === 409) {
      const details = await response.text();
      if (details.includes("path/not_found")) return res.json([]);
      return res.status(502).json({ error: "Le fichier Dropbox est inaccessible." });
    }
    if (!response.ok) return res.status(502).json({ error: `Erreur Dropbox ${response.status}` });
    const text = await response.text();
    if (!text.trim()) return res.json([]);
    const flights = JSON.parse(text);
    return res.json(Array.isArray(flights) ? flights : []);
  } catch (error) {
    console.error(error);
    res.status(502).json({ error: error.message });
  }
});

app.put("/api/flights", requireSameOrigin, requireSession, async (req, res) => {
  if (!Array.isArray(req.body) || req.body.length > 5000) return res.status(400).json({ error: "Le corps doit être un tableau de 0 à 5 000 vols." });
  try {
    const accessToken = await getAccessToken();
    const response = await dropboxRequest("/2/files/upload", accessToken, {
      method: "POST",
      headers: {
        "Dropbox-API-Arg": JSON.stringify({ path: HISTORY_PATH, mode: { ".tag": "overwrite" }, autorename: false, mute: true }),
        "Content-Type": "application/octet-stream"
      },
      body: JSON.stringify(req.body, null, 2)
    });
    if (!response.ok) return res.status(502).json({ error: `Erreur Dropbox ${response.status}` });
    res.json({ ok: true });
  } catch (error) {
    console.error(error);
    res.status(502).json({ error: error.message });
  }
});

// Ne jamais rendre accessibles les sources, secrets ou configurations du dossier server/.
app.use((req, res, next) => {
  if (/^\/(server|node_modules|\.git)(\/|$)/i.test(req.path)) return res.sendStatus(404);
  next();
});
app.use(express.static(FRONTEND_ROOT, { index: "index.html", dotfiles: "deny", fallthrough: true }));
app.use((_req, res) => res.status(404).send("Page introuvable"));

app.listen(PORT, "0.0.0.0", () => console.log(`Drone Checklist service listening on port ${PORT}`));
