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
const DURATION_OPTIONS = [15, 20, 25, 30, 35, 40, 45];
let flights = [];
let authenticated = false;
let editingIndex = null;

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

/* Champs additionnels : génération ici pour rester compatible avec les pages HTML déjà déployées. */
const droneSelect = document.getElementById("flightDroneSelect");
const commentsField = document.getElementById("comments");
if (form && commentsField) {
  const extraFields = document.createElement("div");
  extraFields.className = "form-grid flight-extra-fields";
  extraFields.innerHTML = `
    <div class="form-group"><label for="flightWeather">Conditions météo</label>
      <select id="flightWeather"><option value="Bonne">Bonne</option><option value="Nuageuse">Nuageuse</option><option value="Mauvaise">Mauvaise</option></select>
    </div>
    <div class="form-group"><label for="flightPreChecklist">Checklist pré-vol</label>
      <select id="flightPreChecklist"><option value="Conforme">Conforme</option><option value="Non Conforme">Non Conforme</option></select>
    </div>
    <div class="form-group"><label for="flightPostChecklist">Checklist post-vol</label>
      <select id="flightPostChecklist"><option value="Conforme">Conforme</option><option value="Non Conforme">Non Conforme</option></select>
    </div>
    <div class="form-group"><label for="flightDuration">Temps moyen / durée du vol</label>
      <select id="flightDuration">${DURATION_OPTIONS.map(minutes => `<option value="${minutes}">${minutes} min</option>`).join("")}</select>
    </div>
    <div class="form-group"><label for="droneFlightCount">Nombre de vols pour ce drone</label>
      <input id="droneFlightCount" type="text" value="0" readonly aria-live="polite">
    </div>
    <div class="form-group"><label for="droneAverageDuration">Temps moyen des vols du drone</label>
      <input id="droneAverageDuration" type="text" value="—" readonly aria-live="polite">
    </div>
    <div class="form-group"><label for="droneTotalDuration">Temps total de vol du drone</label>
      <input id="droneTotalDuration" type="text" value="0 min" readonly aria-live="polite">
    </div>`;
  commentsField.closest(".form-group")?.before(extraFields);

  const actions = form.querySelector(".actions");
  if (actions) {
    const cancelEditButton = document.createElement("button");
    cancelEditButton.type = "button";
    cancelEditButton.className = "secondary";
    cancelEditButton.id = "cancelFlightEdit";
    cancelEditButton.textContent = "Annuler la modification";
    cancelEditButton.hidden = true;
    actions.appendChild(cancelEditButton);
  }
}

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
  if (historyBody) historyBody.innerHTML = '<tr><td colspan="16" class="empty-message">Connectez-vous pour afficher l’historique.</td></tr>';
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

function dureeVol(vol) {
  const savedDuration = Number(vol.flightDurationMinutes);
  if (Number.isFinite(savedDuration) && savedDuration > 0) return savedDuration;
  if (!vol.heureDebut || !vol.heureFin) return 0;
  const [startHour, startMinute] = vol.heureDebut.split(":").map(Number);
  const [endHour, endMinute] = vol.heureFin.split(":").map(Number);
  const minutes = (endHour * 60 + endMinute) - (startHour * 60 + startMinute);
  return minutes > 0 ? minutes : 0;
}
function statsDrone(serial, omitIndex = null) {
  const droneFlights = flights.filter((vol, index) => index !== omitIndex && String(vol.droneSerial || "") === String(serial || ""));
  const total = droneFlights.reduce((sum, vol) => sum + dureeVol(vol), 0);
  return { count: droneFlights.length, total, average: droneFlights.length ? total / droneFlights.length : 0 };
}
function afficherTemps(minutes) {
  if (!minutes) return "0 min";
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return hours ? `${hours} h ${remainder} min` : `${remainder} min`;
}
function actualiserStatsForm() {
  const serial = droneSelect?.value || "";
  const stats = statsDrone(serial, editingIndex);
  const count = document.getElementById("droneFlightCount");
  const average = document.getElementById("droneAverageDuration");
  const total = document.getElementById("droneTotalDuration");
  if (count) count.value = String(stats.count + (editingIndex !== null && flights[editingIndex]?.droneSerial === serial ? 1 : 0));
  const currentDuration = editingIndex !== null && flights[editingIndex]?.droneSerial === serial ? dureeVol(flights[editingIndex]) : 0;
  const includedCount = stats.count + (currentDuration ? 1 : 0);
  const includedTotal = stats.total + currentDuration;
  if (average) average.value = includedCount ? afficherTemps(Math.round(includedTotal / includedCount)) : "—";
  if (total) total.value = afficherTemps(includedTotal);
}

droneSelect?.addEventListener("change", actualiserStatsForm);

/* HISTORIQUE DES VOLS */
function ajouterColonnesHistorique() {
  const header = tableContainer?.querySelector("thead tr");
  if (!header || header.dataset.extended === "true") return;
  ["Météo", "Pré-vol", "Post-vol", "Durée", "Nb vols drone", "Temps moyen drone", "Temps total drone"].forEach(title => {
    const cell = document.createElement("th");
    cell.textContent = title;
    header.insertBefore(cell, header.lastElementChild);
  });
  header.dataset.extended = "true";
}

async function chargerVols() {
  ajouterColonnesHistorique();
  loadingMessage.style.display = "block";
  tableContainer.style.display = "none";
  try {
    if (!authenticated) {
      historyBody.innerHTML = '<tr><td colspan="16" class="empty-message">Connectez-vous pour afficher l’historique.</td></tr>';
      return;
    }
    flights = await api("/api/flights");
    afficherVols();
    actualiserStatsForm();
  } catch (error) {
    console.error(error);
    historyBody.innerHTML = `<tr><td colspan="16" class="empty-message">${securiserTexte(error.message)}</td></tr>`;
  } finally {
    loadingMessage.style.display = "none";
    tableContainer.style.display = "block";
  }
}

function afficherVols() {
  ajouterColonnesHistorique();
  historyBody.replaceChildren();
  if (!flights.length) {
    historyBody.innerHTML = '<tr><td colspan="16" class="empty-message">Aucun vol enregistré.</td></tr>';
    return;
  }
  flights.forEach((vol, index) => {
    const row = document.createElement("tr");
    const stats = statsDrone(vol.droneSerial);
    const drone = `${securiserTexte(vol.droneBrand || "-")} ${securiserTexte(vol.droneModel || "-")}`.trim();
    const values = [
      `<strong>${drone}</strong>`, `<code>${securiserTexte(vol.droneSerial)}</code>`, securiserTexte(vol.lieu),
      securiserTexte(vol.date), securiserTexte(vol.heureDebut), securiserTexte(vol.heureFin),
      securiserTexte(vol.designation), securiserTexte(vol.commentaires || "—"), securiserTexte(vol.weather || "—"),
      securiserTexte(vol.preflightChecklist || "—"), securiserTexte(vol.postflightChecklist || "—"),
      securiserTexte(afficherTemps(dureeVol(vol))), securiserTexte(stats.count),
      securiserTexte(stats.count ? afficherTemps(Math.round(stats.average)) : "—"), securiserTexte(afficherTemps(stats.total))
    ];
    values.forEach(value => {
      const cell = document.createElement("td");
      cell.innerHTML = value;
      row.appendChild(cell);
    });
    const actionCell = document.createElement("td");
    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "secondary";
    editButton.textContent = "Modifier";
    editButton.dataset.edit = String(index);
    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "danger";
    deleteButton.textContent = "Supprimer";
    deleteButton.dataset.delete = String(index);
    actionCell.append(editButton, document.createTextNode(" "), deleteButton);
    row.appendChild(actionCell);
    historyBody.appendChild(row);
  });
}

function commencerModification(index) {
  const vol = flights[index];
  if (!vol || !flightForm) return;
  editingIndex = index;
  if (droneSelect) droneSelect.value = vol.droneSerial || "";
  document.getElementById("location").value = vol.lieu || "";
  document.getElementById("date").value = vol.date || "";
  document.getElementById("startTime").value = vol.heureDebut || "";
  document.getElementById("endTime").value = vol.heureFin || "";
  document.getElementById("designation").value = vol.designation || "";
  document.getElementById("comments").value = vol.commentaires || "";
  document.getElementById("flightWeather").value = vol.weather || "Bonne";
  document.getElementById("flightPreChecklist").value = vol.preflightChecklist || "Conforme";
  document.getElementById("flightPostChecklist").value = vol.postflightChecklist || "Conforme";
  const duration = dureeVol(vol);
  document.getElementById("flightDuration").value = String(DURATION_OPTIONS.includes(duration) ? duration : 15);
  const submitButton = flightForm.querySelector('button[type="submit"]');
  submitButton.textContent = "Enregistrer les modifications";
  document.getElementById("cancelFlightEdit").hidden = false;
  const heading = flightForm.closest(".card")?.querySelector("h2");
  if (heading) heading.textContent = "Modifier un vol";
  actualiserStatsForm();
  flightForm.closest(".card")?.scrollIntoView({ behavior: "smooth", block: "start" });
}
function annulerModification() {
  editingIndex = null;
  flightForm?.reset();
  const submitButton = flightForm?.querySelector('button[type="submit"]');
  if (submitButton) submitButton.textContent = "Enregistrer le vol";
  const cancel = document.getElementById("cancelFlightEdit");
  if (cancel) cancel.hidden = true;
  const heading = flightForm?.closest(".card")?.querySelector("h2");
  if (heading) heading.textContent = "Enregistrer un vol";
  actualiserStatsForm();
}

document.getElementById("cancelFlightEdit")?.addEventListener("click", annulerModification);
form?.addEventListener("reset", () => {
  if (editingIndex !== null) setTimeout(annulerModification, 0);
});
historyBody?.addEventListener("click", event => {
  const editButton = event.target.closest("[data-edit]");
  if (editButton) return commencerModification(Number(editButton.dataset.edit));
  const deleteButton = event.target.closest("[data-delete]");
  if (deleteButton) supprimerVol(Number(deleteButton.dataset.delete));
});

form?.addEventListener("submit", async event => {
  event.preventDefault();
  if (!authenticated) return alert("Connectez-vous avant d’enregistrer un vol.");

  const selectedDrone = droneSelect?.selectedOptions[0];
  if (!droneSelect?.value || !selectedDrone?.dataset.serial) return alert("Veuillez enregistrer puis sélectionner un drone dans l’onglet « Mes drones ».");

  const heureDebut = document.getElementById("startTime").value;
  const heureFin = document.getElementById("endTime").value;
  if (heureFin <= heureDebut) return alert("L’heure de fin doit être postérieure à l’heure de début.");

  const vol = {
    droneBrand: selectedDrone.dataset.brand,
    droneModel: selectedDrone.dataset.model,
    droneSerial: selectedDrone.dataset.serial,
    lieu: document.getElementById("location").value.trim(),
    date: document.getElementById("date").value,
    heureDebut,
    heureFin,
    designation: document.getElementById("designation").value.trim(),
    commentaires: document.getElementById("comments").value.trim(),
    weather: document.getElementById("flightWeather").value,
    preflightChecklist: document.getElementById("flightPreChecklist").value,
    postflightChecklist: document.getElementById("flightPostChecklist").value,
    flightDurationMinutes: Number(document.getElementById("flightDuration").value)
  };

  const submitButton = form.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  const isEditing = editingIndex !== null;
  submitButton.textContent = isEditing ? "Enregistrement…" : "Enregistrement…";
  try {
    const currentFlights = await api("/api/flights");
    if (isEditing) currentFlights[editingIndex] = { ...currentFlights[editingIndex], ...vol };
    else currentFlights.push(vol);
    await api("/api/flights", { method: "PUT", body: JSON.stringify(currentFlights) });
    flights = currentFlights;
    annulerModification();
    afficherSucces(isEditing ? "Modifications enregistrées dans Dropbox." : "Vol enregistré dans Dropbox.");
    afficherVols();
  } catch (error) {
    console.error(error);
    alert("Le vol n’a pas été enregistré : " + error.message);
  } finally {
    submitButton.disabled = false;
    if (editingIndex === null) submitButton.textContent = "Enregistrer le vol";
    else submitButton.textContent = "Enregistrer les modifications";
  }
});

async function sauvegarderVols(nouveauxVols, successText) {
  try {
    await api("/api/flights", { method: "PUT", body: JSON.stringify(nouveauxVols) });
    flights = nouveauxVols;
    afficherVols();
    actualiserStatsForm();
    afficherSucces(successText);
  } catch (error) {
    console.error(error);
    alert("Erreur : " + error.message);
    await chargerVols();
  }
}

async function supprimerVol(index) {
  if (!confirm("Supprimer ce vol ?")) return;
  if (editingIndex === index) annulerModification();
  const updated = [...flights];
  updated.splice(index, 1);
  await sauvegarderVols(updated, "Vol supprimé.");
}

clearHistoryButton?.addEventListener("click", async () => {
  if (!flights.length || !confirm("Êtes-vous sûr ? Cette action est irréversible.")) return;
  annulerModification();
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
