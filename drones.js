/* Registre des drones — données stockées dans Dropbox via /api/drones. */

(() => {

  const form = document.getElementById("droneForm");
  const list = document.getElementById("droneList");
  const emptyMessage = document.getElementById("emptyDrones");
  const flightDroneSelect = document.getElementById("flightDroneSelect");

  let drones = [];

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
      [drone.brand, drone.model, drone.serial, drone.notes || "—"].forEach(value => {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.appendChild(cell);
      });

      const actionCell = document.createElement("td");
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

  async function sauvegarderDrones(nouveauxDrones) {
    await api("/api/drones", { method: "PUT", body: JSON.stringify(nouveauxDrones) });
    drones = nouveauxDrones;
    mettreAJourAffichage();
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();

    const drone = {
      brand: document.getElementById("droneRegistryBrand").value.trim(),
      model: document.getElementById("droneRegistryModel").value.trim(),
      serial: document.getElementById("droneRegistrySerial").value.trim(),
      notes: document.getElementById("droneRegistryNotes").value.trim()
    };

    if (drones.some(item => item.serial.toLowerCase() === drone.serial.toLowerCase())) {
      alert("Un drone avec ce numéro de série est déjà enregistré.");
      return;
    }

    const submitButton = form.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    try {
      await sauvegarderDrones([...drones, drone]);
      form.reset();
      afficherSucces("Drone ajouté au registre.");
    } catch (error) {
      alert("Le drone n'a pas été enregistré : " + error.message);
    } finally {
      submitButton.disabled = false;
    }
  });

  list.addEventListener("click", async event => {
    const button = event.target.closest("[data-delete-drone]");
    if (!button) return;

    const index = Number(button.dataset.deleteDrone);
    const drone = drones[index];
    if (!drone || !confirm(`Supprimer le drone « ${drone.brand} ${drone.model} » du registre ?`)) return;

    try {
      await sauvegarderDrones(drones.filter((_, i) => i !== index));
      afficherSucces("Drone supprimé du registre.");
    } catch (error) {
      alert("Impossible de mettre à jour le registre : " + error.message);
    }
  });

  /* Chargement ou vidage du registre selon la session (événement émis par script.js). */
  document.addEventListener("session-changed", event => {
    if (event.detail.authenticated) {
      chargerDrones();
    } else {
      drones = [];
      mettreAJourAffichage();
    }
  });

})();
