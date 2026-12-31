/**
 * Mode clair ou sombre : automatique (celui de l'appareil), ou toujours le même.
 * Retenu sur cet appareil. Le mode en cours est posé sur <html data-theme>, que
 * styles.css suit ; public/theme.js le pose une première fois avant l'affichage.
 */
export const THEMES = ["auto", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

const KEY = "stemma84.theme";

export function readTheme(): Theme {
  try {
    const saved = localStorage.getItem(KEY);
    return THEMES.find((theme) => theme === saved) ?? "auto";
  } catch {
    return "auto";
  }
}

export function shownTheme(theme: Theme, deviceDark: boolean): "light" | "dark" {
  return theme === "auto" ? (deviceDark ? "dark" : "light") : theme;
}

const device = () => window.matchMedia("(prefers-color-scheme: dark)");

function apply(theme: Theme): void {
  document.documentElement.dataset.theme = shownTheme(theme, device().matches);
}

export function saveTheme(theme: Theme): void {
  localStorage.setItem(KEY, theme);
  apply(theme);
}

/** Suit l'appareil en mode automatique, et le choix fait dans un autre onglet. */
export function followTheme(): void {
  apply(readTheme());
  device().addEventListener("change", () => apply(readTheme()));
  window.addEventListener("storage", (e) => {
    if (e.key === KEY || e.key === null) apply(readTheme());
  });
}
