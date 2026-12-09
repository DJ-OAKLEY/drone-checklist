/* Renseigne le champ "Lieu" avec la position géographique de l'appareil. */

(() => {

  const locationInput = document.getElementById("location");
  if (!locationInput || !navigator.geolocation) return;

  // Bouton créé dynamiquement pour ne pas modifier le HTML existant
  const button = document.createElement("button");
  button.type = "button";
  button.className = "secondary";
  button.textContent = "📍 Ma position";
  button.style.marginTop = "0.4rem";

  const status = document.createElement("p");
  status.className = "save-info";
  status.setAttribute("aria-live", "polite");

  locationInput.insertAdjacentElement("afterend", button);
  button.insertAdjacentElement("afterend", status);

  // Géocodage inverse : coordonnées -> adresse (service OpenStreetMap Nominatim)
  async function adresseDepuisCoordonnees(lat, lon) {
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&accept-language=fr&lat=${lat}&lon=${lon}`;
      const response = await fetch(url);
      if (!response.ok) return null;
      const data = await response.json();
      return data.display_name || null;
    } catch {
      return null;
    }
  }

  const PRECISION_CIBLE_M = 3;   // précision souhaitée, en mètres
const DELAI_MAX_MS = 20000;    // attente maximale, en millisecondes

button.addEventListener("click", () => {
  status.textContent = "Recherche d'une position précise…";

  let meilleure = null;
  let watchId = null;
  let minuteur = null;

  const terminer = async () => {
    navigator.geolocation.clearWatch(watchId);
    clearTimeout(minuteur);

    if (!meilleure) {
      status.textContent = "Aucune position obtenue.";
      return;
    }

    const { coords } = meilleure;
    const lat = coords.latitude.toFixed(6);
    const lon = coords.longitude.toFixed(6);
    const adresse = await adresseDepuisCoordonnees(lat, lon);

    locationInput.value = adresse || `${lat}, ${lon}`;
    status.textContent = `Position récupérée (précision ≈ ${coords.accuracy.toFixed(1)} m).`;
  };

  minuteur = setTimeout(terminer, DELAI_MAX_MS);

  watchId = navigator.geolocation.watchPosition(
    position => {
      // Conserver la position la plus précise reçue jusqu'ici
      if (!meilleure || position.coords.accuracy < meilleure.coords.accuracy) {
        meilleure = position;
      }
      // Arrêter dès que la précision cible est atteinte
      if (position.coords.accuracy <= PRECISION_CIBLE_M) {
        terminer();
      }
    },
    error => {
      clearTimeout(minuteur);
      navigator.geolocation.clearWatch(watchId);
      status.textContent = "Localisation impossible : " + error.message;
    },
    {
      enableHighAccuracy: true,
      timeout: DELAI_MAX_MS,
      maximumAge: 0   // position fraîche, pas de cache
    }
  );
});

})();
