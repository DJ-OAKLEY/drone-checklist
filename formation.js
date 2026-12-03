/* Onglet Formation A1-A3 — supports chargés depuis les dossiers MODULE_* du dépôt. */
(() => {
  const nav = document.querySelector(".tabs");
  const tabReference = document.getElementById("dronesTab");
  if (!nav || !tabReference) return;

  const modules = [
    { number: 1, title: "SECURITE AERIENNE", folder: "MODULE_1_SECURITE_AERIENNE", files: ["1_Conscience_situationnelle.svg", "2_Environnement_de_vol.svg", "3_Etat_du_pilote_a_distance.svg", "4_VLOS_et_Hauteur_max.svg", "5_Marchandises_dangereuses.svg", "6_Checklist_Pre-vol.svg", "7_Pendant_le_vol_La_vigilance.svg", "8_Apres_le_vol_et_maintenance.svg", "9_Synthese.svg"] },
    { number: 2, title: "LIMITATIONS ESPACE AERIEN", folder: "MODULE_2_LIMITATIONS_ESPACE_AERIEN", files: ["1_Types_de_zones.svg", "2_Geovigilance.svg", "3_Geo-barrieres_et_geo-enclos.svg", "4_Responsabilites_du_pilote.svg", "5_Sources_d-informations.svg", "6_Synthese.svg"] },
    { number: 3, title: "CADRE REGLEMENTAIRE AVIATION", folder: "MODULE_3_CADRE_REGLEMENTAIRE_AVIATION", files: ["1_Cadre_reglementaire.svg", "2_Sous-categories_A1_A2_A3.svg", "3_Classes_C0_a_C4.svg", "4_Energie_cinetique_et_liaison_au_sol.svg", "5_Obligations_et_responsabilites.svg", "6_Enregistrement.svg", "7_Signaler_un_accident_ou_incident.svg", "8_Synthese.svg"] },
    { number: 4, title: "LIMITES DES PERFORMANCES HUMAINES", folder: "MODULE_4__LIMITES_DES_PERFORMANCES_HUMAINES", files: ["1_Gerer_le_stress_en_vol.svg", "2_Alcool_et_substances.svg", "3_Medicaments_repos_et_fatigue.svg", "4_La_vision.svg", "5_Observer_le_ciel_et_les_autres_sens.svg", "6_Comportement_et_apprentissage.svg", "7_L-automatisation.svg", "8_La_conscience_du_risque.svg", "9_Synthese.svg"] },
    { number: 5, title: "PROCEDURES OPERATIONNELLES", folder: "MODULE_5_PROCEDURES_OPERATIONNELLES", files: ["1_Vos_responsabilites_de_pilote.svg", "2_Avant_le_vol_les_verifications.svg", "3_Analyser_la_zone_de_vol.svg", "4_Les_conditions_meteo.svg", "5_Le_decollage_etape-par-etape.svg", "6_Pendant_le_vol_et_les_urgences.svg", "7_Atterrissage_et_apres_le_vol.svg", "8_Synthèse.svg"] },
    { number: 6, title: "INTRODUCTION AUX UAS", folder: "MODULE_6_INTRODUCTION_AUX_UAS", files: ["1_Qu-est-ce_qu-un_drone.svg", "2_Lacet_roulis_et_tangage.svg", "3_Les_commandes_et_le_mode_2.svg", "4_Multirotor_vs_voilure_fixe.svg", "5_La_telecommande_et_la_radio.svg", "6_Les_fonctions_intelligentes.svg", "7_Batteries_et_energie.svg", "8_Importance_de_l-eclairage.svg", "9_Synthese.svg"] },
    { number: 7, title: "INTEGRITE ET PROTECTION DES DONNEES", folder: "MODULE_7_INTEGRITE_ET_PROTECTION_DES_DONNEES", files: ["1_Le_RGPD_et_ses_principes.svg", "2_Les_donnees_personnelles.svg", "3_Capturer_et_partager_des_images.svg", "4_Synthese.svg"] },
    { number: 8, title: "ASSURANCES", folder: "MODULE_8_ASSURANCES", files: ["1_Assurance_principe_et_obligation.svg", "2_Deux_assurances_a_connaitre.svg", "3_Quand_l-assurance_ne_joue_pas.svg", "4_Selon_votre_usage_du_drone.svg", "5_Synthese.svg"] },
    { number: 9, title: "SECURITE", folder: "MODULE_9_SECURITE", files: ["1_La_surete_en_aviation.svg", "2_La_DSAC_et_le_cadre_europeen.svg", "3_Une_responsabilite_collective.svg", "4_Synthese.svg"] },
    { number: 10, title: "CONNAISSANCE METEOROLOGIQUE", folder: "MODULE_10_CONNAISSANCE_METEOROLOGIQUE", files: ["1_Le_vent.svg", "2_La_temperature.svg", "3_Pression_et_densite_de_l-air.svg", "4_La_visibilte.svg", "5_Effets_regionaux_et_relief.svg", "5_1_Effets_regionaux_et_relief_Brise_marine.png", "5_2_Effets_regionaux_et_relief_Brise_terrestre.png", "5_3_Effets_regionaux_et_relief_Brise_descendante.png", "5_4_Effets_regionaux_et_relief_Brise_montante_vallee.png", "6_Decoder_METAR_SPECI_et_TAF.svg", "6_1_Decoder_METAR_SPECI_et_TAF_exemple_METAR.png", "6_2_Decoder_METAR_SPECI_et_TAF_exemple_TAF.png", "7_Les_nuages.svg", "7_1_Les_nuages_legende_meteo_france.png", "7_2_Les_nuages_legende_vent_noeud.png", "7_3_Les_nuages_front_chaud.png", "7_4_Les_nuages_front_froid.png", "7_5_Les_nuages_marais_barometrique.png", "7_6_Les_nuages_Dorsale.png", "7_7_Les_nuages_Thalweg.png", "7_8_Les_nuages_formes.png", "7_8_Les_nuages_legende.png", "8_Cartes_meteo_et_synthese.svg"] },
    { number: 11, title: "PERFORMANCE DRONE EN VOL", folder: "MODULE_11_PERFORMANCE_DRONE_EN_VOL", files: ["1_Le_cerveau_du_drone.svg", "2_Comment_fonctionnent_les_moteurs.svg", "3_La_nacelle_de_stabilisation.svg", "4_Les_drones_a_rotor.svg", "5_Voilure_fixe_et_hybrides.svg", "6_Charge_utile_et_centre_de_gravite.svg", "7_Les_batteries_du_drone.svg", "8_Configurations_serie_et_parallele.svg", "9_Synthese.svg"] },
    { number: 12, title: "ATTENUATION DES RISQUES AU SOL", folder: "MODULE_12_ATTENUATION_DES_RISQUES_AU_SOL", files: ["2_Reglementation_OPEN_A2.svg", "5_Reduire_les_risques_en_vol.svg", "6_Evaluer_la_distance.svg", "7_Les_modes_de_vol.svg", "8_Synthese.svg"] }
  ];

  const button = document.createElement("button");
  button.type = "button";
  button.className = "tab-button";
  button.dataset.tab = "trainingTab";
  button.textContent = "Formation A1-A3";
  nav.appendChild(button);

  const section = document.createElement("section");
  section.id = "trainingTab";
  section.className = "tab-content";
  section.setAttribute("aria-labelledby", "trainingTitle");

  const moduleCards = modules.map(module => {
    const figures = module.files.map(file => {
      const title = file
        .replace(/\.[^.]+$/, "")
        .replace(/^\d+(?:_\d+)?_/, "")
        .replaceAll("_", " ")
        .replaceAll("-", " ");
      const svgFile = file.toLowerCase().endsWith(".svg") ? file : file;
      const pngFile = file.replace(/\.[^.]+$/, ".png");
      const src = `${module.folder}/${encodeURIComponent(svgFile)}`;
      const pngSrc = `${module.folder}/${encodeURIComponent(pngFile)}`;
      return `<figure class="training-illustration">
        <img src="${src}" data-png-src="${pngSrc}" alt="Module ${module.number} — ${title}" loading="lazy" tabindex="0" role="button" aria-haspopup="dialog" title="Cliquer pour agrandir">
        <figcaption>${title}</figcaption>
      </figure>`;
    }).join("");

    return `<details class="card training-module" ${module.number === 1 ? "open" : ""}>
      <summary><span>Module ${module.number}</span><strong>${module.title}</strong><span class="training-count">${module.files.length} support${module.files.length > 1 ? "s" : ""}</span></summary>
      <div class="training-gallery">${figures}</div>
    </details>`;
  }).join("");

  section.innerHTML = `
    <div class="training-header">
      <h2 id="trainingTitle">Formation A1-A3</h2>
      <p>Supports de formation classés par module. Ouvrez un module pour afficher ses documents. Cliquez sur une image pour l'agrandir.</p>
    </div>
    <div class="training-modules">${moduleCards}</div>`;
  tabReference.insertAdjacentElement("afterend", section);

  const imageDialog = document.createElement("dialog");
  imageDialog.className = "training-image-dialog";
  imageDialog.setAttribute("aria-label", "Image agrandie");
  imageDialog.innerHTML = `
    <div class="training-image-dialog-bar">
      <p class="training-image-dialog-caption"></p>
      <button type="button" class="training-image-dialog-close" aria-label="Fermer l'image agrandie">Fermer ✕</button>
    </div>
    <div class="training-image-dialog-loader" aria-live="polite">Chargement…</div>
    <img class="training-image-dialog-img" alt="">`;
  document.body.appendChild(imageDialog);

  const enlargedImage = imageDialog.querySelector(".training-image-dialog-img");
  const imageLoader = imageDialog.querySelector(".training-image-dialog-loader");
  const imageCaption = imageDialog.querySelector(".training-image-dialog-caption");
  const closeButton = imageDialog.querySelector(".training-image-dialog-close");
  let imageOpener = null;

  function afficherDansLaFenetre(source, image) {
    enlargedImage.hidden = false;
    imageLoader.hidden = true;
    enlargedImage.src = source;
    enlargedImage.alt = image.alt;
  }

  function agrandirImage(image) {
    imageOpener = image;
    imageCaption.textContent = image.closest("figure")?.querySelector("figcaption")?.textContent || image.alt;
    enlargedImage.hidden = true;
    imageLoader.hidden = false;

    const pngSource = image.dataset.pngSrc;
    if (!pngSource) {
      afficherDansLaFenetre(image.src, image);
    } else {
      const png = new Image();
      png.onload = () => afficherDansLaFenetre(pngSource, image);
      png.onerror = () => afficherDansLaFenetre(image.src, image);
      png.src = pngSource;
    }

    imageDialog.showModal();
    closeButton.focus();
  }

  section.addEventListener("click", event => {
    const image = event.target.closest(".training-illustration img");
    if (image) agrandirImage(image);
  });

  section.addEventListener("keydown", event => {
    const image = event.target.closest(".training-illustration img");
    if (image && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      agrandirImage(image);
    }
  });

  closeButton.addEventListener("click", () => imageDialog.close());
  imageDialog.addEventListener("click", event => {
    if (event.target === imageDialog) imageDialog.close();
  });
  imageDialog.addEventListener("close", () => {
    enlargedImage.removeAttribute("src");
    if (imageOpener) imageOpener.focus();
    imageOpener = null;
  });

  const style = document.createElement("style");
  style.textContent = `
    .training-header { padding: 1.2rem; margin-bottom: 1rem; border-radius: 10px; color: #fff; background: linear-gradient(135deg, #1e3a8a, #2563eb); }
    .training-header h2 { margin: 0 0 .35rem; }
    .training-header p { margin: 0; }
    .training-modules { display: grid; gap: 1rem; }
    .training-module { margin: 0; }
    .training-module summary { display: flex; flex-wrap: wrap; align-items: baseline; gap: .6rem; cursor: pointer; color: #1e3a8a; font-size: 1.1rem; }
    .training-module summary span:first-child { font-weight: 800; }
    .training-count { margin-left: auto; color: #64748b; font-size: .85rem; font-weight: 600; }
    .training-gallery { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr)); gap: 1rem; margin-top: 1rem; }
    .training-illustration { min-width: 0; margin: 0; padding: .6rem; border: 1px solid #cbd5e1; border-radius: 8px; background: #f8fafc; }
    .training-illustration img { display: block; width: 100%; height: auto; border-radius: 5px; cursor: zoom-in; }
    .training-illustration img:focus-visible { outline: 3px solid #2563eb; outline-offset: 3px; }
    .training-illustration figcaption { padding: .5rem .2rem .1rem; color: #1e3a8a; font-weight: 700; }
    dialog.training-image-dialog { width: fit-content; max-width: 96vw; max-height: 96vh; max-height: 96dvh; padding: .75rem; border: 0; border-radius: 12px; background: #fff; box-shadow: 0 12px 48px rgba(0,0,0,.35); }
    dialog.training-image-dialog::backdrop { background: rgba(15, 23, 42, .82); }
    .training-image-dialog-bar { display: flex; align-items: center; justify-content: space-between; gap: 1rem; margin-bottom: .5rem; }
    .training-image-dialog-caption { margin: 0; color: #1e3a8a; font-weight: 700; }
    .training-image-dialog-close { flex: 0 0 auto; padding: .45rem .8rem; }
    .training-image-dialog-loader { min-width: 240px; padding: 2rem; color: #64748b; text-align: center; }
    .training-image-dialog-img { display: block; max-width: 92vw; max-height: calc(96vh - 5rem); max-height: calc(96dvh - 5rem); width: auto; height: auto; object-fit: contain; }
    .training-image-dialog-img[hidden] { display: none; }
    @media (max-width: 600px) { .training-module summary { font-size: 1rem; } .training-count { margin-left: 0; } dialog.training-image-dialog { padding: .5rem; } .training-image-dialog-bar { align-items: flex-start; } }
  `;
  document.head.appendChild(style);

  button.addEventListener("click", () => {
    document.querySelectorAll(".tab-button").forEach(tab => tab.classList.toggle("active", tab === button));
    document.querySelectorAll(".tab-content").forEach(content => content.classList.toggle("active", content === section));
  });
})();
