const tabButtons = document.querySelectorAll(".tab-button");
const tabContents = document.querySelectorAll(".tab-content");
const form = document.getElementById("flightForm");
const droneSelect = document.getElementById("flightDroneSelect");
const durationSelect = document.getElementById("flightDuration");
const historyBody = document.getElementById("flightHistory");
const clearHistoryButton = document.getElementById("clearHistory");
const resetChecklistButton = document.getElementById("resetChecklist");
const exportButton = document.getElementById("exportData");
const successMessage = document.getElementById("successMessage");
const loadingMessage = document.getElementById("loadingMessage");
const authStatus = document.getElementById("authStatus");
const loginPanel = document.getElementById("loginPanel");
const passwordInput = document.getElementById("appPassword");
const togglePasswordButton = document.getElementById("togglePassword");
const dropboxActions = document.getElementById("dropboxActions");
const cancelEditButton = document.getElementById("cancelFlightEdit");
const submitButton = form.querySelector('button[type="submit"]');
const formHeading = form.closest(".card").querySelector("h2");

let flights = [];
let authenticated = false;
let editingIndex = null;

// Libellés des colonnes du carnet (même ordre que le <thead> et que les cellules).
// Utilisés par le CSS pour l'affichage en cartes sur téléphone.
const LIBELLES_CARNET = [
  "Drone", "N° de série", "Lieu", "Date", "Début", "Fin", "Désignation",
  "Commentaires", "Météo", "Checklist pré-vol", "Checklist post-vol",
  "Durée", "Vols avec ce drone", "Durée moyenne", "Temps total"
];

/* COORDONNÉES DU LIEU (renseignées par geoloc.js) */

function lireCoordonnees() {
  const lieu = document.getElementById("location");

  if (!lieu.dataset.latitude) {
    return { latitude: null, longitude: null, precisionMetres: null, horodatage: null };
  }

  return {
    latitude: Number(lieu.dataset.latitude),
    longitude: Number(lieu.dataset.longitude),
    precisionMetres: Number(lieu.dataset.precision),
    horodatage: lieu.dataset.horodatage || null
  };
}

function effacerCoordonnees() {
  const lieu = document.getElementById("location");
  delete lieu.dataset.latitude;
  delete lieu.dataset.longitude;
  delete lieu.dataset.precision;
  delete lieu.dataset.horodatage;
}

function restaurerCoordonnees(vol) {
  effacerCoordonnees();
  if (vol.latitude == null) return;

  const lieu = document.getElementById("location");
  lieu.dataset.latitude = vol.latitude;
  lieu.dataset.longitude = vol.longitude;
  lieu.dataset.precision = vol.precisionMetres;
  lieu.dataset.horodatage = vol.horodatage || "";
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    credentials: "same-origin",
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {})
    }
  });

  const data = response.status === 204 ? {} : await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Erreur serveur ${response.status}`);
  return data;
}

/* ONGLETS */

tabButtons.forEach(button => {
  button.addEventListener("click", () => {
    const targetId = button.dataset.tab;

    tabButtons.forEach(btn => {
      const selected = btn === button;
      btn.classList.toggle("active", selected);
      btn.setAttribute("aria-selected", String(selected));
    });

    tabContents.forEach(content => {
      content.classList.toggle("active", content.id === targetId);
    });

    if (targetId === "flightsTab") chargerVols();
  });
});

/* CHECKLIST */

document.querySelectorAll("[data-action]").forEach(button => {
  button.addEventListener("click", () => {
    const checked = button.dataset.action === "select";
    document
      .querySelectorAll(`.checklist[data-card="${button.dataset.card}"] input[type="checkbox"]`)
      .forEach(input => {
        input.checked = checked;
      });
  });
});

resetChecklistButton.addEventListener("click", () => {
  if (!confirm("Décocher toutes les cases ?")) return;

  document.querySelectorAll('.checklist input[type="checkbox"]').forEach(input => {
    input.checked = false;
  });

  afficherSucces("Checklist réinitialisée.");
});

/* MESSAGES ET UTILITAIRES */

function afficherSucces(message) {
  successMessage.textContent = "✓ " + message;
  successMessage.classList.add("show");
  setTimeout(() => successMessage.classList.remove("show"), 3000);
}

function securiserTexte(texte) {
  return String(texte ?? "-")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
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
  const droneFlights = flights.filter(
    (vol, index) =>
      index !== omitIndex &&
      String(vol.droneSerial || "") === String(serial || "")
  );

  return {
    count: droneFlights.length,
    total: droneFlights.reduce((sum, vol) => sum + dureeVol(vol), 0)
  };
}

function afficherTemps(minutes) {
  if (!minutes) return "0 min";

  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;

  return hours ? `${hours} h ${remainder} min` : `${remainder} min`;
}

function afficherLieu(vol) {
  const lieu = securiserTexte(vol.lieu);

  if (vol.latitude == null) return lieu;

  const lat = Number(vol.latitude);
  const lon = Number(vol.longitude);
  const lien = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=18/${lat}/${lon}`;
  const precision = vol.precisionMetres != null
    ? ` (±${Number(vol.precisionMetres).toFixed(1)} m)`
    : "";

  return `${lieu} · ${lat.toFixed(6)}, ${lon.toFixed(6)}${precision} · ` +
    `<a href="${lien}" target="_blank" rel="noopener">carte</a>`;
}

function notifierMiseAJourVols() {
  document.dispatchEvent(
    new CustomEvent("flights-updated", { detail: { flights } })
  );
}

/* Statistiques du formulaire */

function actualiserStatsForm() {
  const serial = droneSelect.value;
  const stats = statsDrone(serial, editingIndex);
  const formDuration = Number(durationSelect.value) || 0;
  const count = serial ? stats.count + 1 : 0;
  const total = serial ? stats.total + formDuration : 0;

  document.getElementById("droneFlightCount").value = String(count);
  document.getElementById("droneTotalDuration").value = afficherTemps(total);
  document.getElementById("droneAverageDuration").value =
    count && total ? afficherTemps(Math.round(total / count)) : "—";
}

form.addEventListener("change", actualiserStatsForm);

/* SESSION */

function afficherEtatSession(isAuthenticated, message = "") {
  authenticated = isAuthenticated;
  authStatus.textContent =
    message ||
    (authenticated
      ? "Session ouverte."
      : "Connectez-vous pour accéder au carnet de vols.");

  loginPanel.hidden = authenticated;
  dropboxActions.hidden = !authenticated;

  form.querySelectorAll("input, select, textarea, button").forEach(control => {
    control.disabled = !authenticated;
  });

  document.dispatchEvent(
    new CustomEvent("session-changed", {
      detail: { authenticated }
    })
  );
}

async function verifierSession() {
  try {
    const status = await api("/api/auth/status");
    afficherEtatSession(status.authenticated);

    if (!status.authenticated) return;

    await chargerVols();

    try {
      const dropbox = await api("/api/auth/dropbox/status");
      authStatus.textContent = dropbox.connected
        ? "Connecté à l'application et à Dropbox."
        : "Application connectée. Dropbox n'est pas encore connecté : cliquez sur « Connecter Dropbox ».";
    } catch (error) {
      authStatus.textContent = error.message;
    }
  } catch (error) {
    afficherEtatSession(false, error.message);
  }
}

document.getElementById("loginButton").addEventListener("click", async () => {
  const password = passwordInput.value;
  if (!password) return alert("Saisissez le mot de passe de l'application.");

  try {
    await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ password })
    });

    passwordInput.value = "";
    await verifierSession();
  } catch (error) {
    alert(error.message);
  }
});

passwordInput.addEventListener("keydown", event => {
  if (event.key === "Enter") document.getElementById("loginButton").click();
});

if (togglePasswordButton) {
  togglePasswordButton.addEventListener("click", () => {
    const passwordVisible = passwordInput.type === "password";

    passwordInput.type = passwordVisible ? "text" : "password";
    togglePasswordButton.textContent = passwordVisible ? "Masquer" : "Afficher";
    togglePasswordButton.setAttribute("aria-pressed", String(passwordVisible));
  });
}

document.getElementById("connectDropbox").addEventListener("click", () => {
  window.location.assign("/api/auth/dropbox");
});

document.getElementById("logoutButton").addEventListener("click", async () => {
  try {
    await api("/api/auth/logout", { method: "POST" });
  } catch (error) {
    console.warn(error);
  }

  annulerModification();
  flights = [];
  notifierMiseAJourVols();
  afficherEtatSession(false, "Vous êtes déconnecté.");
  historyBody.innerHTML =
    '<tr><td colspan="16" class="empty-message">Connectez-vous pour afficher l’historique.</td></tr>';
});

/* HISTORIQUE */

async function chargerVols() {
  if (!authenticated) {
    historyBody.innerHTML =
      '<tr><td colspan="16" class="empty-message">Connectez-vous pour afficher l’historique.</td></tr>';
    return;
  }

  loadingMessage.hidden = false;

  try {
    const loaded = await api("/api/flights");
    flights = Array.isArray(loaded) ? loaded : [];
    afficherVols();
    actualiserStatsForm();
    notifierMiseAJourVols();
  } catch (error) {
    console.error(error);
    historyBody.innerHTML =
      `<tr><td colspan="16" class="empty-message">${securiserTexte(error.message)}</td></tr>`;
  } finally {
    loadingMessage.hidden = true;
  }
}

function afficherVols() {
  historyBody.replaceChildren();

  if (!flights.length) {
    historyBody.innerHTML =
      '<tr><td colspan="16" class="empty-message">Aucun vol enregistré.</td></tr>';
    return;
  }

  flights.forEach((vol, index) => {
    const row = document.createElement("tr");
    const stats = statsDrone(vol.droneSerial);
    const drone =
      `${securiserTexte(vol.droneBrand || "-")} ${securiserTexte(vol.droneModel || "-")}`;

    const values = [
      `<strong>${drone}</strong>`,
      `<code>${securiserTexte(vol.droneSerial)}</code>`,
      afficherLieu(vol),
      securiserTexte(vol.date),
      securiserTexte(vol.heureDebut),
      securiserTexte(vol.heureFin || "—"),
      securiserTexte(vol.designation),
      securiserTexte(vol.commentaires || "—"),
      securiserTexte(vol.weather || "—"),
      securiserTexte(vol.preflightChecklist || "—"),
      securiserTexte(vol.postflightChecklist || "—"),
      securiserTexte(afficherTemps(dureeVol(vol))),
      securiserTexte(stats.count),
      securiserTexte(
        stats.count && stats.total
          ? afficherTemps(Math.round(stats.total / stats.count))
          : "—"
      ),
      securiserTexte(afficherTemps(stats.total))
    ];

    values.forEach((value, i) => {
      const cell = document.createElement("td");
      cell.innerHTML = value;
      cell.dataset.label = LIBELLES_CARNET[i];
      row.appendChild(cell);
    });

    // La cellule des boutons n'a pas de libellé : elle est traitée à part dans le CSS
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
  if (!vol) return;

  editingIndex = index;
  restaurerCoordonnees(vol);

  droneSelect.value = vol.droneSerial || "";
  document.getElementById("location").value = vol.lieu || "";
  document.getElementById("date").value = vol.date || "";
  document.getElementById("startTime").value = vol.heureDebut || "";
  document.getElementById("endTime").value = vol.heureFin || "";
  document.getElementById("designation").value = vol.designation || "";
  document.getElementById("comments").value = vol.commentaires || "";
  document.getElementById("flightWeather").value = vol.weather || "";
  document.getElementById("flightPreChecklist").value =
    vol.preflightChecklist || "Conforme";
  document.getElementById("flightPostChecklist").value =
    vol.postflightChecklist || "Conforme";

  const duration = dureeVol(vol);
  durationSelect.value = duration ? String(duration) : "";

  submitButton.textContent = "Enregistrer les modifications";
  cancelEditButton.hidden = false;
  formHeading.textContent = "Modifier un vol";

  actualiserStatsForm();
  form.closest(".card").scrollIntoView({ behavior: "smooth", block: "start" });
}

function annulerModification() {
  editingIndex = null;
  form.reset();
  submitButton.textContent = "Enregistrer le vol";
  cancelEditButton.hidden = true;
  formHeading.textContent = "Enregistrer un vol";
  actualiserStatsForm();
}

cancelEditButton.addEventListener("click", annulerModification);

form.addEventListener("reset", () => {
  effacerCoordonnees();
  if (editingIndex !== null) setTimeout(annulerModification, 0);
});

historyBody.addEventListener("click", event => {
  const editButton = event.target.closest("[data-edit]");
  if (editButton) {
    commencerModification(Number(editButton.dataset.edit));
    return;
  }

  const deleteButton = event.target.closest("[data-delete]");
  if (deleteButton) supprimerVol(Number(deleteButton.dataset.delete));
});

form.addEventListener("submit", async event => {
  event.preventDefault();

  if (!authenticated) {
    return alert("Connectez-vous avant d'enregistrer un vol.");
  }

  const selectedDrone = droneSelect.selectedOptions[0];

  if (!droneSelect.value || !selectedDrone?.dataset.serial) {
    return alert("Veuillez enregistrer puis sélectionner un drone dans l'onglet « Mes drones ».");
  }

  const heureDebut = document.getElementById("startTime").value;
  const heureFin = document.getElementById("endTime").value;

  if (heureFin && heureFin <= heureDebut) {
    return alert("L'heure de fin doit être postérieure à l'heure de début.");
  }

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
    flightDurationMinutes: Number(durationSelect.value) || 0,
    ...lireCoordonnees()
  };

  const isEditing = editingIndex !== null;
  submitButton.disabled = true;
  submitButton.textContent = "Enregistrement…";

  try {
    const loaded = await api("/api/flights");
    const currentFlights = Array.isArray(loaded) ? loaded : [];

    if (isEditing) {
      currentFlights[editingIndex] = {
        ...currentFlights[editingIndex],
        ...vol
      };
    } else {
      currentFlights.push(vol);
    }

    await api("/api/flights", {
      method: "PUT",
      body: JSON.stringify(currentFlights)
    });

    flights = currentFlights;
    annulerModification();
    afficherVols();
    actualiserStatsForm();
    notifierMiseAJourVols();

    afficherSucces(
      isEditing
        ? "Modifications enregistrées dans Dropbox."
        : "Vol enregistré dans Dropbox."
    );
  } catch (error) {
    console.error(error);
    alert("Le vol n'a pas été enregistré : " + error.message);
  } finally {
    submitButton.disabled = false;
    submitButton.textContent =
      editingIndex === null
        ? "Enregistrer le vol"
        : "Enregistrer les modifications";
  }
});

async function sauvegarderVols(nouveauxVols, successText) {
  try {
    await api("/api/flights", {
      method: "PUT",
      body: JSON.stringify(nouveauxVols)
    });

    flights = nouveauxVols;
    afficherVols();
    actualiserStatsForm();
    notifierMiseAJourVols();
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

  const updated = flights.filter((_, i) => i !== index);
  await sauvegarderVols(updated, "Vol supprimé.");
}

clearHistoryButton.addEventListener("click", async () => {
  if (!flights.length || !confirm("Êtes-vous sûr ? Cette action est irréversible.")) {
    return;
  }

  annulerModification();
  await sauvegarderVols([], "Historique effacé.");
});

exportButton.addEventListener("click", () => {
  const blob = new Blob(
    [JSON.stringify({ vols: flights, dateExport: new Date().toLocaleString("fr-FR") }, null, 2)],
    { type: "application/json" }
  );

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

afficherEtatSession(false, "Vérification de la session…");
verifierSession();

const query = new URLSearchParams(window.location.search);

if (query.has("dropbox")) {
  history.replaceState({}, "", window.location.pathname);

  if (query.get("dropbox") === "connected") {
    afficherSucces("Dropbox connecté.");
  }
}
