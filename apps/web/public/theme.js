// Mode clair ou sombre posé avant le premier affichage, pour éviter un éclair blanc.
// Fichier à part : la page n'a pas le droit d'exécuter de script écrit en son sein.
// La suite (choix, mode automatique) est dans src/settings/theme.ts, même clé.
(function () {
  var choice = null;
  try {
    choice = localStorage.getItem("stemma84.theme");
  } catch (e) {
    // Stockage refusé : mode automatique.
  }
  var dark = choice === "dark" || (choice !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
})();
