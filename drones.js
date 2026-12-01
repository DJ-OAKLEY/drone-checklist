/* Gestion du registre des drones — données conservées dans le navigateur. */
(() => {
  const STORAGE_DRONES = "droneRegistry";
  const form = document.getElementById("droneForm");
  const list = document.getElementById("droneList");
  const emptyMessage = document.getElementById("emptyDrones");
  const tabButton = document.querySelector('[data-tab="dronesTab"]');
  const dronesTab = document.getElementById("dronesTab");

  function chargerDrones() {
    try {
      const drones = JSON.parse(localStorage.getItem(STORAGE_DRONES) || "[]");
      return Array.isArray(drones) ? drones : [];
    } catch (error) {
      console.error("Impossible de lire le registre des drones.", error);
      return [];
    }
  }

  let drones = chargerDrones();

  // Le formulaire de vol utilise directement le registre « Mes drones ».
  const brandField = document.getElementById("droneBrand");
  const flightDroneSelect = document.createElement("select");
  flightDroneSelect.id = "flightDroneSelect";
  flightDroneSelect.required = true;
  flightDroneSelect.setAttribute("aria-describedby", "flightDroneHelp");
  flightDroneSelect.style.cssText = "width:100%;padding:.6rem;border:1px solid var(--bordure);border-radius:6px;color:var(--texte);background:white;font:inherit;font-size:1rem";
  const flightDroneGroup = brandField.closest(".form-group");
  const flightDroneLabel = document.createElement("label");
  flightDroneLabel.htmlFor = flightDroneSelect.id;
  flightDroneLabel.textContent = "Drone utilisé *";
  flightDroneGroup.replaceChildren(flightDroneLabel, flightDroneSelect);
  document.getElementById("droneModel").closest(".form-group").remove();
  document.getElementById("droneSerial").closest(".form-group").remove();

  const help = document.createElement("p");
  help.id = "flightDroneHelp";
  help.className = "save-info";
  help.textContent = "Les drones disponibles proviennent de l’onglet « Mes drones ».";
  flightDroneGroup.appendChild(help);

  function actualiserSelectionDrone() {
    const selection = flightDroneSelect.value;
    flightDroneSelect.replaceChildren();

    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = drones.length ? "Choisir un drone…" : "Aucun drone enregistré — ajoutez-en dans « Mes drones »";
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

  // Les onglets initiaux ont leurs propres gestionnaires dans script.js.
  tabButton.addEventListener("click", () => {
    document.querySelectorAll(".tab-button").forEach(button => button.classList.remove("active"));
    document.querySelectorAll(".tab-content").forEach(panel => panel.classList.remove("active"));
    tabButton.classList.add("active");
    dronesTab.classList.add("active");
  });
  document.querySelectorAll('.tab-button:not([data-tab="dronesTab"])').forEach(button => {
    button.addEventListener("click", () => {
      tabButton.classList.remove("active");
      dronesTab.classList.remove("active");
    });
  });

  actualiserSelectionDrone();
  afficherDrones();
})();
