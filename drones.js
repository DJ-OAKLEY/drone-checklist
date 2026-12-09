/* Registre des drones — données stockées dans Dropbox via /api/drones. */

(() => {

  const form = document.getElementById("droneForm");
  const list = document.getElementById("droneList");
  const emptyMessage = document.getElementById("emptyDrones");
  const flightDroneSelect = document.getElementById("flightDroneSelect");
  const submitButton = form.querySelector('button[type="submit"]');
  const defaultSubmitText = submitButton.textContent;
  const resetButton = form.querySelector('button[type="reset"]');
  const classeSelect = document.getElementById("droneRegistryClass");
  const sousCategorieInput = document.getElementById("droneRegistrySubcategory");

  const SOUS_CATEGORIES = { C0: "A1", C1: "A1", C2: "A2", C3: "A3", C4: "A3" };

  let drones = [];
  let flights = [];
  let editingIndex = -1;

  // Bouton d'annulation de la modification, créé ici pour ne pas modifier index.html
  const cancelButton = document.createElement("button");
  cancelButton.type = "button";
  cancelButton.className = "secondary";
  cancelButton.textContent = "Annuler la modification";
  cancelButton.hidden = true;
  form.querySelector(".actions").insertBefore(cancelButton, resetButton);

  function majSousCategorie() {
    sousCategorieInput.value = SOUS_CATEGORIES[classeSelect.value] || "";
  }

  classeSelect.addEventListener("change", majSousCategorie);

  function dureeVol(vol) {
    const savedDuration = Number(vol.flightDurationMinutes);
    if (Number.isFinite(savedDuration) && savedDuration > 0) return savedDuration;

    if (!vol.heureDebut || !vol.heureFin) return 0;

    const [startHour, startMinute] = vol.heureDebut.split(":").map(Number);
    const [endHour, endMinute] = vol.heureFin.split(":").map(Number);
    const minutes = (endHour * 60 + endMinute) - (startHour * 60 + startMinute);

    return minutes > 0 ? minutes : 0;
  }

  function afficherTemps(minutes) {
    if (!minutes) return "0 min";

    const hours = Math.floor(minutes / 60);
    const remainder = minutes % 60;

    return hours ? `${hours} h ${remainder} min` : `${remainder} min`;
  }

  function statsDrone(serial) {
    const droneFlights = flights.filter(
      vol => String(vol.droneSerial || "") === String(serial || "")
    );

    return {
      count: droneFlights.length,
      total: droneFlights.reduce((sum, vol) => sum + dureeVol(vol), 0)
    };
  }

  function actualiserSelectionDrone() {
    const selection = flightDroneSelect.value;
    flightDroneSelect.replaceChildren();

    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = drones.length
      ? "Choisir un drone…"
      : "Aucun drone enregistré — ajoutez-en dans « Mes drones »";
    placeholder.disabled = true;
    placeholder.selected = !selection || !drones.some(drone => drone.serial === selection);
    flightDroneSelect.appendChild(placeholder);

    drones.forEach(drone => {
      const option = document.createElement("option");
      option.value = drone.serial;
      option.textContent = `${drone.brand} ${drone.model} — ${drone.serial}`;
      option.dataset.brand = drone.brand;
      option.dataset.model = drone.model;
      option.dataset.serial = drone.serial;
      flightDroneSelect.appendChild(option);
    });

    if (selection && drones.some(drone => drone.serial === selection)) {
      flightDroneSelect.value = selection;
    }
  }

  function afficherDrones() {
    list.replaceChildren();
    emptyMessage.hidden = drones.length > 0;

    drones.forEach((drone, index) => {
      const row = document.createElement("tr");
      const stats = statsDrone(drone.serial);

      [
        drone.brand,
        drone.model,
        drone.serial,
        String(stats.count),
        afficherTemps(stats.total),
        drone.notes || "—",
        drone.classe || "—",
        drone.sousCategorie || "—"
      ].forEach(value => {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.appendChild(cell);
      });

      const actionCell = document.createElement("td");
      actionCell.style.whiteSpace = "nowrap";

      const editButton = document.createElement("button");
      editButton.type = "button";
      editButton.className = "secondary";
      editButton.textContent = "Modifier";
      editButton.dataset.editDrone = String(index);
      editButton.style.marginRight = "0.4rem";
      actionCell.appendChild(editButton);

      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.className = "danger";
      deleteButton.textContent = "Supprimer";
      deleteButton.dataset.deleteDrone = String(index);
      actionCell.appendChild(deleteButton);

      row.appendChild(actionCell);
      list.appendChild(row);
    });
  }

  function mettreAJourAffichage() {
    actualiserSelectionDrone();
    afficherDrones();
  }

  function sortirDuModeModification() {
    editingIndex = -1;
    submitButton.textContent = defaultSubmitText;
    cancelButton.hidden = true;
  }

  function entrerDansLeModeModification(index) {
    const drone = drones[index];
    if (!drone) return;

    editingIndex = index;
    document.getElementById("droneRegistryBrand").value = drone.brand || "";
    document.getElementById("droneRegistryModel").value = drone.model || "";
    document.getElementById("droneRegistrySerial").value = drone.serial || "";
    document.getElementById("droneRegistryNotes").value = drone.notes || "";
    classeSelect.value = drone.classe || "";
    majSousCategorie();

    submitButton.textContent = "Enregistrer les modifications";
    cancelButton.hidden = false;

    form.scrollIntoView({ behavior: "smooth", block: "start" });
    document.getElementById("droneRegistryBrand").focus();
  }

  async function chargerDrones() {
    try {
      const loaded = await api("/api/drones");
      drones = Array.isArray(loaded) ? loaded : [];
    } catch (error) {
      console.error(error);
      drones = [];
    }
    mettreAJourAffichage();
  }

  async function chargerVolsPourStatistiques() {
    try {
      const loaded = await api("/api/flights");
      flights = Array.isArray(loaded) ? loaded : [];
    } catch (error) {
      console.error("Impossible de charger les statistiques des vols :", error);
      flights = [];
    }
    afficherDrones();
  }

  async function sauvegarderDrones(nouveauxDrones) {
    await api("/api/drones", {
      method: "PUT",
      body: JSON.stringify(nouveauxDrones)
    });

    drones = nouveauxDrones;
    mettreAJourAffichage();
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();

    const classe = classeSelect.value;
    const drone = {
      brand: document.getElementById("droneRegistryBrand").value.trim(),
      model: document.getElementById("droneRegistryModel").value.trim(),
      serial: document.getElementById("droneRegistrySerial").value.trim(),
      notes: document.getElementById("droneRegistryNotes").value.trim(),
      classe: classe,
      sousCategorie: SOUS_CATEGORIES[classe] || ""
    };

    const index = editingIndex;
    const isEditing = index >= 0;
    const oldDrone = isEditing ? drones[index] : null;

    if (drones.some((item, i) =>
      i !== index && item.serial.toLowerCase() === drone.serial.toLowerCase()
    )) {
      alert("Un drone avec ce numéro de série est déjà enregistré.");
      return;
    }

    if (isEditing && oldDrone.serial !== drone.serial && statsDrone(oldDrone.serial).count > 0) {
      alert("Ce drone a des vols enregistrés : son numéro de série ne peut pas être modifié, sinon ses vols ne seraient plus rattachés.");
      return;
    }

    submitButton.disabled = true;

    try {
      const nouveauxDrones = isEditing
        ? drones.map((item, i) => (i === index ? drone : item))
        : [...drones, drone];

      await sauvegarderDrones(nouveauxDrones);
      form.reset();
      afficherSucces(isEditing ? "Drone modifié dans le registre." : "Drone ajouté au registre.");
    } catch (error) {
      alert("Le drone n'a pas été enregistré : " + error.message);
    } finally {
      submitButton.disabled = false;
    }
  });

  form.addEventListener("reset", () => {
    sortirDuModeModification();
    // Le formulaire n'est vidé qu'après l'événement reset : on met à jour la sous-catégorie ensuite
    setTimeout(majSousCategorie, 0);
  });

  cancelButton.addEventListener("click", () => {
    form.reset();
  });

  list.addEventListener("click", async event => {
    const editButton = event.target.closest("[data-edit-drone]");
    if (editButton) {
      entrerDansLeModeModification(Number(editButton.dataset.editDrone));
      return;
    }

    const button = event.target.closest("[data-delete-drone]");
    if (!button) return;

    const index = Number(button.dataset.deleteDrone);
    const drone = drones[index];

    if (!drone || !confirm(`Supprimer le drone « ${drone.brand} ${drone.model} » du registre ?`)) {
      return;
    }

    try {
      if (editingIndex === index) {
        form.reset();
      }
      await sauvegarderDrones(drones.filter((_, i) => i !== index));
      afficherSucces("Drone supprimé du registre.");
    } catch (error) {
      alert("Impossible de mettre à jour le registre : " + error.message);
    }
  });

  document.addEventListener("session-changed", event => {
    if (event.detail.authenticated) {
      chargerDrones();
      chargerVolsPourStatistiques();
    } else {
      drones = [];
      flights = [];
      sortirDuModeModification();
      mettreAJourAffichage();
    }
  });

  document.addEventListener("flights-updated", event => {
    flights = Array.isArray(event.detail.flights) ? event.detail.flights : [];
    afficherDrones();
  });

})();
