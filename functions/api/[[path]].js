const SESSION_COOKIE = "__Host-drone_session";
const SESSION_TTL_SECONDS = 2 * 60 * 60;
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_WINDOW_SECONDS = 15 * 60;
const MIN_APP_PASSWORD_LENGTH = 16;
const HISTORY_PATH = "/drone/historique-vols.json";
const DRONES_PATH = "/drone/drones.json";
const DROPBOX_API = "https://api.dropboxapi.com";
const DROPBOX_CONTENT = "https://content.dropboxapi.com";

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers }
  });
}

function base64urlEncode(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function base64urlDecode(value) {
  const base64 = value.replaceAll("-", "+").replaceAll("_", "/");
  const binary = atob(base64 + "=".repeat((4 - base64.length % 4) % 4));
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

function textEncode(value) {
  return new TextEncoder().encode(value);
}

function textDecode(value) {
  return new TextDecoder().decode(value);
}

async function hmac(env, value) {
  const key = await crypto.subtle.importKey("raw", textEncode(env.SESSION_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return base64urlEncode(new Uint8Array(await crypto.subtle.sign("HMAC", key, textEncode(value))));
}

async function signedValue(env, purpose, payload) {
  const encoded = base64urlEncode(textEncode(JSON.stringify(payload)));
  return `${encoded}.${await hmac(env, `${purpose}:${encoded}`)}`;
}

async function readSignedValue(env, purpose, value) {
  if (!value || typeof value !== "string") return null;
  const [encoded, signature, extra] = value.split(".");
  if (!encoded || !signature || extra) return null;
  const expected = await hmac(env, `${purpose}:${encoded}`);
  if (signature.length !== expected.length) return null;
  let mismatch = 0;
  for (let i = 0; i < signature.length; i++) mismatch |= signature.charCodeAt(i) ^ expected.charCodeAt(i);
  if (mismatch !== 0) return null;
  try { return JSON.parse(textDecode(base64urlDecode(encoded))); } catch { return null; }
}

function cookieValue(request, name) {
  const cookies = request.headers.get("cookie") || "";
  for (const part of cookies.split(";")) {
    const index = part.indexOf("=");
    if (index >= 0 && part.slice(0, index).trim() === name) {
      try { return decodeURIComponent(part.slice(index + 1).trim()); } catch { return ""; }
    }
  }
  return "";
}

async function hasSession(request, env) {
  const session = await readSignedValue(env, "session", cookieValue(request, SESSION_COOKIE));
  return Boolean(session && Number.isInteger(session.exp) && session.exp > Math.floor(Date.now() / 1000));
}

function sameOrigin(request, env) {
  return request.headers.get("origin") === env.PUBLIC_URL;
}

function requireConfigured(env) {
  for (const name of ["DROPBOX_APP_KEY", "DROPBOX_APP_SECRET", "APP_PASSWORD", "SESSION_SECRET", "PUBLIC_URL", "DROPBOX_REDIRECT_URI", "DRONE_KV"]) {
    if (!env[name]) throw new Error(`Configuration Cloudflare manquante : ${name}`);
  }
  const publicUrl = new URL(env.PUBLIC_URL);
  const redirectUrl = new URL(env.DROPBOX_REDIRECT_URI);
  if (publicUrl.protocol !== "https:" || publicUrl.origin !== env.PUBLIC_URL.replace(/\/$/, "")) throw new Error("PUBLIC_URL doit être une origine HTTPS sans barre oblique finale.");
  if (redirectUrl.origin !== publicUrl.origin || redirectUrl.pathname !== "/api/auth/callback") throw new Error("DROPBOX_REDIRECT_URI doit être PUBLIC_URL + /api/auth/callback.");
  if (textEncode(env.SESSION_SECRET).length < 32) throw new Error("SESSION_SECRET doit contenir au moins 32 octets.");
  if (env.APP_PASSWORD.length < MIN_APP_PASSWORD_LENGTH) throw new Error(`APP_PASSWORD doit contenir au moins ${MIN_APP_PASSWORD_LENGTH} caractères.`);
}

async function encryptedTokenKey(env) {
  const digest = await crypto.subtle.digest("SHA-256", textEncode(env.SESSION_SECRET));
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}

async function saveRefreshToken(env, refreshToken) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await encryptedTokenKey(env), textEncode(refreshToken));
  await env.DRONE_KV.put("dropbox_refresh_token", JSON.stringify({ iv: base64urlEncode(iv), data: base64urlEncode(new Uint8Array(encrypted)) }));
}

async function loadRefreshToken(env) {
  const stored = await env.DRONE_KV.get("dropbox_refresh_token");
  if (!stored) return "";
  try {
    const record = JSON.parse(stored);
    const decrypted = await crypto.subtle.decrypt({ name: "AES-GCM", iv: base64urlDecode(record.iv) }, await encryptedTokenKey(env), base64urlDecode(record.data));
    return textDecode(decrypted);
  } catch {
    throw new Error("Le jeton Dropbox stocké est illisible. Reconnectez Dropbox.");
  }
}

async function getAccessToken(env) {
  const refreshToken = await loadRefreshToken(env);
  if (!refreshToken) throw new Error("Dropbox n'est pas encore connecté. Connectez-vous à Dropbox depuis l'application.");
  const basic = btoa(`${env.DROPBOX_APP_KEY}:${env.DROPBOX_APP_SECRET}`);
  const response = await fetch(`${DROPBOX_API}/oauth2/token`, {
    method: "POST",
    headers: { authorization: `Basic ${basic}`, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken })
  });
  if (!response.ok) {
    console.error("Dropbox token refresh failed:", response.status);
    throw new Error("Renouvellement Dropbox impossible. Reconnectez l'application.");
  }
  return (await response.json()).access_token;
}

/* Lecture d'un fichier JSON Dropbox ; renvoie fallback si le fichier n'existe pas encore. */
async function dropboxDownloadJson(env, path, fallback) {
  const accessToken = await getAccessToken(env);
  const response = await fetch(`${DROPBOX_CONTENT}/2/files/download`, {
    method: "POST",
    headers: { authorization: `Bearer ${accessToken}`, "Dropbox-API-Arg": JSON.stringify({ path }) }
  });
  if (response.status === 409) {
    const details = await response.text();
    if (details.includes("path/not_found")) return fallback;
    throw new Error("Le fichier Dropbox est inaccessible.");
  }
  if (!response.ok) throw new Error(`Erreur Dropbox ${response.status}`);
  const text = await response.text();
  if (!text.trim()) return fallback;
  return JSON.parse(text);
}

/* Écriture d'un fichier JSON Dropbox (remplacement complet). */
async function dropboxUploadJson(env, path, data) {
  const accessToken = await getAccessToken(env);
  const response = await fetch(`${DROPBOX_CONTENT}/2/files/upload`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${accessToken}`,
      "Dropbox-API-Arg": JSON.stringify({ path, mode: { ".tag": "overwrite" }, autorename: false, mute: true }),
      "content-type": "application/octet-stream"
    },
    body: JSON.stringify(data, null, 2)
  });
  if (!response.ok) throw new Error(`Erreur Dropbox ${response.status}`);
}

async function readJsonBody(request) {
  const body = await request.text();
  if (textEncode(body).length > 256 * 1024) throw new Error("Requête trop volumineuse.");
  try { return JSON.parse(body); } catch { throw new Error("Corps JSON invalide."); }
}

function texteLimite(value, max) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function normaliserDrones(drones) {
  return drones.map(d => ({
    brand: texteLimite(d.brand, 100),
    model: texteLimite(d.model, 100),
    serial: texteLimite(d.serial, 100),
    notes: texteLimite(d.notes, 500),
    classe: texteLimite(d.classe, 20),
    sousCategorie: texteLimite(d.sousCategorie, 20)
  }));
}

async function handle(request, env) {
  requireConfigured(env);
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (path === "/api/health" && method === "GET") return json({ ok: true, service: "drone-checklist-cloudflare" });

  if (path === "/api/auth/status" && method === "GET") {
    return json({ authenticated: await hasSession(request, env) });
  }

  if (path === "/api/auth/login" && method === "POST") {
    if (!sameOrigin(request, env)) return json({ error: "Origine de requête non autorisée." }, 403);

    const ip = request.headers.get("cf-connecting-ip") || "inconnu";
    const failKey = `login_fail:${ip}`;
    const failures = Number(await env.DRONE_KV.get(failKey)) || 0;
    if (failures >= LOGIN_MAX_ATTEMPTS) {
      return json({ error: "Trop de tentatives. Réessayez dans 15 minutes." }, 429);
    }

    let body;
    try { body = await readJsonBody(request); } catch (error) { return json({ error: error.message }, 400); }
    if (typeof body?.password !== "string") return json({ error: "Mot de passe incorrect." }, 401);

    const [expected, supplied] = await Promise.all([
      crypto.subtle.digest("SHA-256", textEncode(env.APP_PASSWORD)),
      crypto.subtle.digest("SHA-256", textEncode(body.password))
    ]);
    const a = new Uint8Array(expected);
    const b = new Uint8Array(supplied);
    let mismatch = 0;
    for (let i = 0; i < a.length; i++) mismatch |= a[i] ^ b[i];

    if (mismatch !== 0) {
      await env.DRONE_KV.put(failKey, String(failures + 1), { expirationTtl: LOGIN_WINDOW_SECONDS });
      return json({ error: "Mot de passe incorrect." }, 401);
    }

    await env.DRONE_KV.delete(failKey);
    const value = await signedValue(env, "session", {
      exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
      nonce: base64urlEncode(crypto.getRandomValues(new Uint8Array(16)))
    });
    return json({ ok: true }, 200, {
      "set-cookie": `${SESSION_COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_TTL_SECONDS}`
    });
  }

  if (path === "/api/auth/logout" && method === "POST") {
    if (!sameOrigin(request, env)) return json({ error: "Origine de requête non autorisée." }, 403);
    if (!await hasSession(request, env)) return json({ error: "Session expirée. Connectez-vous à nouveau." }, 401);
    return json({ ok: true }, 200, { "set-cookie": `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0` });
  }

  if (path === "/api/auth/dropbox/status" && method === "GET") {
    if (!await hasSession(request, env)) return json({ error: "Session expirée. Connectez-vous à nouveau." }, 401);
    return json({ connected: Boolean(await env.DRONE_KV.get("dropbox_refresh_token")) });
  }

  if (path === "/api/auth/dropbox" && method === "GET") {
    if (!await hasSession(request, env)) return json({ error: "Session expirée. Connectez-vous à nouveau." }, 401);
    const state = await signedValue(env, "oauth", {
      created: Date.now(),
      nonce: base64urlEncode(crypto.getRandomValues(new Uint8Array(24)))
    });
    const authorizationUrl = new URL("https://www.dropbox.com/oauth2/authorize");
    authorizationUrl.search = new URLSearchParams({
      client_id: env.DROPBOX_APP_KEY,
      response_type: "code",
      token_access_type: "offline",
      redirect_uri: env.DROPBOX_REDIRECT_URI,
      state
    }).toString();
    return Response.redirect(authorizationUrl.toString(), 302);
  }

  if (path === "/api/auth/callback" && method === "GET") {
    if (url.searchParams.has("error")) return new Response("Autorisation Dropbox refusée. Vous pouvez revenir à l'application.", { status: 400 });
    const code = url.searchParams.get("code");
    const state = await readSignedValue(env, "oauth", url.searchParams.get("state"));
    if (!code || !state || !Number.isFinite(state.created) || Date.now() - state.created > OAUTH_STATE_TTL_MS || state.created > Date.now()) {
      return new Response("État OAuth invalide ou expiré. Recommencez depuis l'application.", { status: 400 });
    }

    const basic = btoa(`${env.DROPBOX_APP_KEY}:${env.DROPBOX_APP_SECRET}`);
    const response = await fetch(`${DROPBOX_API}/oauth2/token`, {
      method: "POST",
      headers: { authorization: `Basic ${basic}`, "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code, grant_type: "authorization_code", redirect_uri: env.DROPBOX_REDIRECT_URI })
    });
    const result = await response.json();
    if (!response.ok || !result.refresh_token) {
      console.error("Dropbox authorization exchange failed:", response.status, result.error_description || result.error || "missing refresh token");
      return new Response("Dropbox n'a pas fourni un accès renouvelable. Vérifiez les permissions et l'URI de redirection.", { status: 502 });
    }

    await saveRefreshToken(env, result.refresh_token);
    return Response.redirect(`${env.PUBLIC_URL}/?dropbox=connected`, 303);
  }

  if (path === "/api/flights" && method === "GET") {
    if (!await hasSession(request, env)) return json({ error: "Session expirée. Connectez-vous à nouveau." }, 401);
    try {
      const flights = await dropboxDownloadJson(env, HISTORY_PATH, []);
      return json(Array.isArray(flights) ? flights : []);
    } catch (error) {
      console.error("Dropbox history read failed:", error.message);
      return json({ error: error.message || "Erreur lors de la lecture Dropbox." }, 502);
    }
  }

  if (path === "/api/flights" && method === "PUT") {
    if (!sameOrigin(request, env)) return json({ error: "Origine de requête non autorisée." }, 403);
    if (!await hasSession(request, env)) return json({ error: "Session expirée. Connectez-vous à nouveau." }, 401);
    let flights;
    try { flights = await readJsonBody(request); } catch (error) { return json({ error: error.message }, 400); }
    if (!Array.isArray(flights) || flights.length > 5000) return json({ error: "Le corps doit être un tableau de 0 à 5 000 vols." }, 400);
    if (!flights.every(vol => vol && typeof vol === "object" && !Array.isArray(vol))) return json({ error: "Données de vol invalides." }, 400);
    try {
      await dropboxUploadJson(env, HISTORY_PATH, flights);
      return json({ ok: true });
    } catch (error) {
      console.error("Dropbox history write failed:", error.message);
      return json({ error: error.message || "Erreur lors de l'enregistrement Dropbox." }, 502);
    }
  }

  if (path === "/api/drones" && method === "GET") {
    if (!await hasSession(request, env)) return json({ error: "Session expirée. Connectez-vous à nouveau." }, 401);
    try {
      const drones = await dropboxDownloadJson(env, DRONES_PATH, []);
      return json(Array.isArray(drones) ? drones : []);
    } catch (error) {
      console.error("Dropbox drones read failed:", error.message);
      return json({ error: error.message || "Erreur lors de la lecture des drones." }, 502);
    }
  }

  if (path === "/api/drones" && method === "PUT") {
    if (!sameOrigin(request, env)) return json({ error: "Origine de requête non autorisée." }, 403);
    if (!await hasSession(request, env)) return json({ error: "Session expirée. Connectez-vous à nouveau." }, 401);
    let drones;
    try { drones = await readJsonBody(request); } catch (error) { return json({ error: error.message }, 400); }
    if (!Array.isArray(drones) || drones.length > 200) return json({ error: "Le corps doit être un tableau de 0 à 200 drones." }, 400);
    const valides = drones.every(d =>
      d && typeof d.brand === "string" && typeof d.model === "string" && typeof d.serial === "string" &&
      d.brand.trim() && d.model.trim() && d.serial.trim()
    );
    if (!valides) return json({ error: "Données de drone invalides." }, 400);
    try {
      await dropboxUploadJson(env, DRONES_PATH, normaliserDrones(drones));
      return json({ ok: true });
    } catch (error) {
      console.error("Dropbox drones write failed:", error.message);
      return json({ error: error.message || "Erreur lors de l'enregistrement des drones." }, 502);
    }
  }

  return json({ error: "Route introuvable." }, 404);
}

export async function onRequest({ request, env }) {
  try {
    return await handle(request, env);
  } catch (error) {
    console.error("Cloudflare API error:", error.message);
    return json({ error: error.message || "Erreur interne du serveur." }, 500);
  }
}
