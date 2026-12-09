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

  button.addEventListener("click", () => {
    status.textContent = "Localisation en cours…";

    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        const lat = coords.latitude.toFixed(5);
        const lon = coords.longitude.toFixed(5);
        const adresse = await adresseDepuisCoordonnees(lat, lon);

        // Repli sur les coordonnées si l'adresse n'a pas pu être obtenue
        locationInput.value = adresse || `${lat}, ${lon}`;
        status.textContent = `Position récupérée (précision ≈ ${Math.round(coords.accuracy)} m).`;
      },
      error => {
        status.textContent = "Localisation impossible : " + error.message;
      },
      {
        enableHighAccuracy: true,  // GPS si disponible (mobile)
        timeout: 10000,
        maximumAge: 60000
      }
    );
  });

})();
