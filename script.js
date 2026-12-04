const tabButtons = document.querySelectorAll(".tab-button");
const tabContents = document.querySelectorAll(".tab-content");
const form = document.getElementById("flightForm");
const historyBody = document.getElementById("flightHistory");
const clearHistoryButton = document.getElementById("clearHistory");
const resetChecklistButton = document.getElementById("resetChecklist");
const exportButton = document.getElementById("exportData");
const successMessage = document.getElementById("successMessage");
const loadingMessage = document.getElementById("loadingMessage");
const tableContainer = document.getElementById("tableContainer");
const STORAGE_CHECKLIST = "droneChecklist";
let flights = [];
let authenticated = false;

/* Tous les appels API sont same-origin : la session est uniquement dans un cookie HttpOnly. */
async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    credentials: "same-origin",
    headers: { ...(options.body ? { "Content-Type": "application/json" } : {}), ...(options.headers || {}) }
  });
  const data = response.status === 204 ? {} : await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Erreur serveur ${response.status}`);
  return data;
}

/* GESTION DES ONGLETS */
tabButtons.forEach(button => {
  button.addEventListener("click", () => {
    const targetId = button.dataset.tab;
    tabButtons.forEach(btn => {
      btn.classList.toggle("active", btn === button);
      btn.setAttribute("aria-selected", String(btn === button));
    });
    tabContents.forEach(content => content.classList.toggle("active", content.id === targetId));
    if (targetId === "flightsTab") chargerVols();
  });
});

/* GESTION CHECKLIST */
document.querySelectorAll("[data-action]").forEach(button => {
  button.addEventListener("click", () => {
    const cardIndex = button.dataset.card;
    const checked = button.dataset.action === "select";
    document.querySelectorAll(`.checklist[data-card="${cardIndex}"] input[type="checkbox"]`).forEach(input => { input.checked = checked; });
    sauvegarderChecklist();
  });
});

resetChecklistButton?.addEventListener("click", () => {
  if (!confirm("Décocher toutes les cases ?")) return;
  document.querySelectorAll('.checklist input[type="checkbox"]').forEach(input => { input.checked = false; });
  sauvegarderChecklist();
  afficherSucces("Checklist réinitialisée.");
});

const checklistInputs = document.querySelectorAll('.checklist input[type="checkbox"]');
function sauvegarderChecklist() {
  const state = {};
  checklistInputs.forEach(input => { state[input.id] = input.checked; });
  localStorage.setItem(STORAGE_CHECKLIST, JSON.stringify(state));
}
function chargerChecklist() {
  let state = {};
  try { state = JSON.parse(localStorage.getItem(STORAGE_CHECKLIST) || "{}"); } catch { /* Données locales invalides : repartir à zéro. */ }
  checklistInputs.forEach(input => { input.checked = Boolean(state[input.id]); });
}
checklistInputs.forEach(input => input.addEventListener("change", sauvegarderChecklist));

/* CONFIGURATION ET SESSION */
const configCard = document.querySelector("#flightsTab > .card");
if (configCard) {
  configCard.innerHTML = `
    <h2>Accès sécurisé</h2>
    <p id="authStatus" role="status">Vérification de la session…</p>
    <div id="loginPanel" class="form-grid">
      <div class="form-group full"><label for="appPassword">Mot de passe de l’application</label><input id="appPassword" type="password" autocomplete="current-password" required></div>
      <div class="actions"><button type="button" id="loginButton">Se connecter</button></div>
    </div>
    <div class="actions" id="dropboxActions" hidden>
      <button type="button" id="connectDropbox">Connecter Dropbox</button>
      <button type="button" class="secondary" id="logoutButton">Se déconnecter</button>
    </div>
    <p class="save-info">Le mot de passe protège l’accès au carnet. Aucun token Dropbox n’est stocké dans ce navigateur.</p>`;
}

const authStatus = document.getElementById("authStatus");
const loginPanel = document.getElementById("loginPanel");
const passwordInput = document.getElementById("appPassword");
const dropboxActions = document.getElementById("dropboxActions");
const flightForm = document.getElementById("flightForm");

function afficherEtatSession(isAuthenticated, message = "") {
  authenticated = isAuthenticated;
  if (authStatus) authStatus.textContent = message || (authenticated ? "Session ouverte. Vérification de Dropbox…" : "Connectez-vous pour accéder au carnet de vols.");
  if (loginPanel) loginPanel.hidden = authenticated;
  if (dropboxActions) dropboxActions.hidden = !authenticated;
  if (flightForm) flightForm.querySelectorAll("input, select, textarea, button").forEach(control => { control.disabled = !authenticated; });
}

async function verifierSession() {
  try {
    const status = await api("/api/auth/status");
    afficherEtatSession(status.authenticated);
    if (status.authenticated) {
      try {
        await api("/api/auth/dropbox/status");
        if (authStatus) authStatus.textContent = "Connecté à l’application et à Dropbox.";
      } catch (error) {
        if (authStatus) authStatus.textContent = error.message;
      }
    }
  } catch (error) {
    afficherEtatSession(false, error.message);
  }
}

document.getElementById("loginButton")?.addEventListener("click", async () => {
  const password = passwordInput?.value || "";
  if (!password) return alert("Saisissez le mot de passe de l’application.");
  try {
    await api("/api/auth/login", { method: "POST", body: JSON.stringify({ password }) });
    passwordInput.value = "";
    await verifierSession();
  } catch (error) { alert(error.message); }
});
passwordInput?.addEventListener("keydown", event => { if (event.key === "Enter") document.getElementById("loginButton")?.click(); });
document.getElementById("connectDropbox")?.addEventListener("click", () => { window.location.assign("/api/auth/dropbox"); });
document.getElementById("logoutButton")?.addEventListener("click", async () => {
  try { await api("/api/auth/logout", { method: "POST" }); } catch (error) { console.warn(error); }
  afficherEtatSession(false, "Vous êtes déconnecté.");
  historyBody.innerHTML = '<tr><td colspan="9" class="empty-message">Connectez-vous pour afficher l’historique.</td></tr>';
});

/* MESSAGES */
function afficherSucces(message) {
  if (!successMessage) return;
  successMessage.textContent = "✓ " + message;
  successMessage.classList.add("show");
  setTimeout(() => successMessage.classList.remove("show"), 3000);
}
function securiserTexte(texte) {
  return String(texte ?? "-").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
}

/* HISTORIQUE DES VOLS */
async function chargerVols() {
  loadingMessage.style.display = "block";
  tableContainer.style.display = "none";
  try {
    if (!authenticated) {
      historyBody.innerHTML = '<tr><td colspan="9" class="empty-message">Connectez-vous pour afficher l’historique.</td></tr>';
      return;
    }
    flights = await api("/api/flights");
    afficherVols();
  } catch (error) {
    console.error(error);
    historyBody.innerHTML = `<tr><td colspan="9" class="empty-message">${securiserTexte(error.message)}</td></tr>`;
  } finally {
    loadingMessage.style.display = "none";
    tableContainer.style.display = "block";
  }
}

function afficherVols() {
  historyBody.replaceChildren();
  if (!flights.length) {
    historyBody.innerHTML = '<tr><td colspan="9" class="empty-message">Aucun vol enregistré.</td></tr>';
    return;
  }
  flights.forEach((vol, index) => {
    const row = document.createElement("tr");
    const drone = `${securiserTexte(vol.droneBrand || "-")} ${securiserTexte(vol.droneModel || "-")}`.trim();
    row.innerHTML = `<td><strong>${drone}</strong></td><td><code>${securiserTexte(vol.droneSerial)}</code></td><td>${securiserTexte(vol.lieu)}</td><td>${securiserTexte(vol.date)}</td><td>${securiserTexte(vol.heureDebut)}</td><td>${securiserTexte(vol.heureFin)}</td><td>${securiserTexte(vol.designation)}</td><td>${securiserTexte(vol.commentaires || "-")}</td><td><button type="button" class="danger" data-delete="${index}" style="padding:.4rem .7rem;font-size:.85rem">Supprimer</button></td>`;
    historyBody.appendChild(row);
  });
  historyBody.querySelectorAll("[data-delete]").forEach(button => button.addEventListener("click", () => supprimerVol(Number(button.dataset.delete))));
}

form?.addEventListener("submit", async event => {
  event.preventDefault();
  if (!authenticated) return alert("Connectez-vous avant d’enregistrer un vol.");

  const droneSelect = document.getElementById("flightDroneSelect");
  const selectedDrone = droneSelect?.selectedOptions[0];
  if (!droneSelect?.value || !selectedDrone?.dataset.serial) return alert("Veuillez enregistrer puis sélectionner un drone dans l’onglet « Mes drones ».");

  const heureDebut = document.getElementById("startTime").value;
  const heureFin = document.getElementById("endTime").value;
  if (heureFin < heureDebut) return alert("L’heure de fin doit être postérieure à l’heure de début.");

  const vol = {
    droneBrand: selectedDrone.dataset.brand,
    droneModel: selectedDrone.dataset.model,
    droneSerial: selectedDrone.dataset.serial,
    lieu: document.getElementById("location").value.trim(),
    date: document.getElementById("date").value,
    heureDebut,
    heureFin,
    designation: document.getElementById("designation").value.trim(),
    commentaires: document.getElementById("comments").value.trim()
  };

  const submitButton = form.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  submitButton.textContent = "Enregistrement…";
  try {
    const currentFlights = await api("/api/flights");
    currentFlights.push(vol);
    await api("/api/flights", { method: "PUT", body: JSON.stringify(currentFlights) });
    flights = currentFlights;
    form.reset();
    afficherSucces("Vol enregistré dans Dropbox.");
    afficherVols();
  } catch (error) {
    console.error(error);
    alert("Le vol n’a pas été enregistré : " + error.message);
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Enregistrer le vol";
  }
});

async function sauvegarderVols(nouveauxVols, successText) {
  try {
    await api("/api/flights", { method: "PUT", body: JSON.stringify(nouveauxVols) });
    flights = nouveauxVols;
    afficherVols();
    afficherSucces(successText);
  } catch (error) {
    console.error(error);
    alert("Erreur : " + error.message);
    await chargerVols();
  }
}

async function supprimerVol(index) {
  if (!confirm("Supprimer ce vol ?")) return;
  const updated = [...flights];
  updated.splice(index, 1);
  await sauvegarderVols(updated, "Vol supprimé.");
}

clearHistoryButton?.addEventListener("click", async () => {
  if (!flights.length || !confirm("Êtes-vous sûr ? Cette action est irréversible.")) return;
  await sauvegarderVols([], "Historique effacé.");
});

exportButton?.addEventListener("click", () => {
  const blob = new Blob([JSON.stringify({ vols: flights, dateExport: new Date().toLocaleString("fr-FR") }, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `historique-vols-${new Date().toISOString().split("T")[0]}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
  afficherSucces("Données téléchargées !");
});

/* INITIALISATION */
chargerChecklist();
verifierSession();
const query = new URLSearchParams(window.location.search);
if (query.has("dropbox")) {
  history.replaceState({}, "", window.location.pathname);
  if (query.get("dropbox") === "connected") afficherSucces("Dropbox connecté.");
}
