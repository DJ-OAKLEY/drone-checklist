/* Gestion du registre des drones — données conservées dans le navigateur. */
(() => {
  const STORAGE_DRONES = "droneRegistry";
  const form = document.getElementById("droneForm");
  const list = document.getElementById("droneList");
  const emptyMessage = document.getElementById("emptyDrones");
  const flightDroneSelect = document.getElementById("flightDroneSelect");

  function chargerDrones() {
    try {
      const drones = JSON.parse(localStorage.getItem(STORAGE_DRONES) || "[]");
      return Array.isArray(drones) ? drones.filter(drone => drone && drone.brand && drone.model && drone.serial) : [];
    } catch (error) {
      console.error("Impossible de lire le registre des drones.", error);
      return [];
    }
  }

  let drones = chargerDrones();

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

  function sauvegarderDrones() {
    localStorage.setItem(STORAGE_DRONES, JSON.stringify(drones));
    actualiserSelectionDrone();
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

  form.addEventListener("submit", event => {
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

    drones.push(drone);
    try {
      sauvegarderDrones();
      form.reset();
      afficherDrones();
      afficherSucces("Drone ajouté au registre.");
    } catch (error) {
      drones.pop();
      alert("Impossible d'enregistrer le drone dans le stockage local du navigateur.");
      console.error(error);
    }
  });

  list.addEventListener("click", event => {
    const button = event.target.closest("[data-delete-drone]");
    if (!button) return;
    const index = Number(button.dataset.deleteDrone);
    if (!drones[index] || !confirm(`Supprimer le drone « ${drones[index].brand} ${drones[index].model} » du registre ?`)) return;

    const [drone] = drones.splice(index, 1);
    try {
      sauvegarderDrones();
      afficherDrones();
      afficherSucces("Drone supprimé du registre.");
    } catch (error) {
      drones.splice(index, 0, drone);
      alert("Impossible de mettre à jour le registre local.");
      console.error(error);
    }
  });

  /* Contrôle commun des onglets, y compris Formation ajoutée dynamiquement.
     Ce gestionnaire délégué garantit qu'un seul onglet et son contenu restent actifs. */
  document.addEventListener("click", event => {
    const button = event.target.closest(".tabs .tab-button[data-tab]");
    if (!button) return;

    const target = document.getElementById(button.dataset.tab);
    if (!target || !target.classList.contains("tab-content")) return;

    document.querySelectorAll(".tabs .tab-button").forEach(tab => {
      const selected = tab === button;
      tab.classList.toggle("active", selected);
      tab.setAttribute("aria-selected", String(selected));
    });
    document.querySelectorAll(".tab-content").forEach(content => {
      content.classList.toggle("active", content === target);
    });
  });

  actualiserSelectionDrone();
  afficherDrones();

  // Charger les champs et actions complémentaires du carnet une fois le DOM prêt.
  const flightLogEnhancement = document.createElement("script");
  flightLogEnhancement.src = "flight-log.js";
  document.body.appendChild(flightLogEnhancement);
})();
