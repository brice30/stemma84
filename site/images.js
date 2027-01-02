/*
 * Une capture cliquée s'ouvre par-dessus la page, sans la quitter.
 * Fermeture : bouton, clic à côté, Échap, ou « retour » du navigateur.
 * Sans ce script, le lien ouvre simplement l'image.
 */
const viewer = document.querySelector("#viewer");
const area = viewer.querySelector(".area");
const image = viewer.querySelector("img");
const sizeButton = viewer.querySelector(".size");
const closeButton = viewer.querySelector(".close");

/** Vrai tant que l'image ouverte a son étape dans l'historique. */
let step = false;

function close() {
  if (viewer.open) viewer.close();
  if (!step) return;
  step = false;
  history.back();
}

/** Passe de l'image entière à la taille réelle, en gardant sous les yeux le point cliqué (0 à 1). */
function setLarge(large, x = 0.5, y = 0) {
  viewer.classList.toggle("large", large);
  sizeButton.textContent = large ? sizeButton.dataset.reduce : sizeButton.dataset.enlarge;
  if (!large) return;
  area.scrollLeft = image.offsetLeft + x * image.offsetWidth - area.clientWidth / 2;
  area.scrollTop = image.offsetTop + y * image.offsetHeight - area.clientHeight / 2;
}

for (const link of document.querySelectorAll("a.shot")) {
  link.addEventListener("click", (event) => {
    // Ctrl, Maj… : on laisse ouvrir un nouvel onglet, comme pour tout lien.
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const shot = link.querySelector("img");
    image.src = shot.currentSrc || link.href;
    image.alt = shot.alt;
    setLarge(false);
    // La barre de défilement disparaît : sa largeur est gardée, sinon la page bouge dessous.
    const root = document.documentElement;
    root.style.setProperty("--scrollbar", `${innerWidth - root.clientWidth}px`);
    viewer.showModal();
    closeButton.focus();
    // Une étape d'historique : « retour » ferme l'image au lieu de quitter la page.
    history.pushState(null, "");
    step = true;
  });
}

image.addEventListener("click", (event) => {
  const box = image.getBoundingClientRect();
  setLarge(!viewer.classList.contains("large"), (event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height);
});
sizeButton.addEventListener("click", () => setLarge(!viewer.classList.contains("large")));
closeButton.addEventListener("click", close);
area.addEventListener("click", (event) => {
  if (event.target === area) close();
});
// Échap. « close » peut arriver une seconde trop tard, une autre image déjà ouverte.
viewer.addEventListener("close", () => {
  if (!viewer.open) close();
});
addEventListener("popstate", () => {
  step = false;
  if (viewer.open) viewer.close();
});
