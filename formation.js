/* Onglet Formation A1-A3 — modules prêts à compléter progressivement. */
(() => {
  const nav = document.querySelector(".tabs");
  const tabReference = document.getElementById("dronesTab");
  if (!nav || !tabReference) return;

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

  const moduleOneImages = [
    ["1_Conscience_situationnelle.svg", "La conscience situationnelle"],
    ["2_Environnement_de_vol.svg", "L'environnement de vol"],
    ["3_Etat_du_pilote_a_distance.svg", "L'état du pilote à distance"],
    ["4_VLOS_et_Hauteur_max.svg", "VLOS et hauteur maximale"],
    ["5_Marchandises_dangereuses.svg", "Marchandises dangereuses"],
    ["6_Checklist_Pre-vol.svg", "La checklist pré-vol"],
    ["7_Pendant_le_vol_La_vigilance.svg", "Pendant le vol : la vigilance"],
    ["8_Apres_le_vol_et_maintenance.svg", "Après le vol et maintenance"],
    ["9_Synthese.svg", "Synthèse — à retenir"]
  ];

  const imagesMarkup = moduleOneImages.map(([src, title]) => `
    <figure class="training-illustration">
      <img src="${src}" alt="${title}" loading="lazy">
      <figcaption>${title}</figcaption>
    </figure>`).join("");

  const futureModules = Array.from({ length: 11 }, (_, index) => {
    const number = index + 2;
    return `<article class="card training-module training-placeholder">
      <h3>Module ${number}</h3>
      <p>Contenu à venir.</p>
    </article>`;
  }).join("");

  section.innerHTML = `
    <header class="training-header">
      <h2 id="trainingTitle">Formation A1-A3</h2>
      <p>Parcours de formation — les modules 2 à 12 pourront être ajoutés au fur et à mesure.</p>
    </header>
    <div class="training-modules">
      <details class="card training-module" open>
        <summary><span>Module 1</span><strong>SECURITE AERIENNE</strong></summary>
        <p class="training-intro">Supports visuels du module 1.</p>
        <div class="training-gallery">${imagesMarkup}</div>
      </details>
      ${futureModules}
    </div>`;

  tabReference.insertAdjacentElement("afterend", section);

  const style = document.createElement("style");
  style.textContent = `
    .training-header { padding: 1.2rem; margin-bottom: 1rem; border-radius: 10px; color: #fff; background: linear-gradient(135deg, #1e3a8a, #2563eb); }
    .training-header h2 { margin: 0 0 .35rem; }
    .training-header p { margin: 0; }
    .training-modules { display: grid; gap: 1rem; }
    .training-module { margin: 0; }
    .training-module summary { display: flex; flex-wrap: wrap; align-items: baseline; gap: .6rem; cursor: pointer; color: #1e3a8a; font-size: 1.1rem; }
    .training-module summary span { font-weight: 800; }
    .training-intro { color: #64748b; }
    .training-gallery { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr)); gap: 1rem; }
    .training-illustration { margin: 0; padding: .6rem; border: 1px solid #cbd5e1; border-radius: 8px; background: #f8fafc; }
    .training-illustration img { display: block; width: 100%; height: auto; border-radius: 5px; }
    .training-illustration figcaption { padding: .5rem .2rem .1rem; color: #1e3a8a; font-weight: 700; }
    .training-placeholder { padding: 1rem; }
    .training-placeholder h3 { margin: 0; color: #1e3a8a; }
    .training-placeholder p { margin-bottom: 0; color: #64748b; }
    @media (max-width: 600px) { .training-module summary { font-size: 1rem; } }
  `;
  document.head.appendChild(style);

  button.addEventListener("click", () => {
    document.querySelectorAll(".tab-button").forEach(tab => tab.classList.toggle("active", tab === button));
    document.querySelectorAll(".tab-content").forEach(content => content.classList.toggle("active", content === section));
  });
})();
