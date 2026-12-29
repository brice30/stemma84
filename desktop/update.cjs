/**
 * Recherche d'une nouvelle version sur la page des versions du dépôt GitHub.
 * Rien n'est envoyé (ni compte, ni arbre, ni numéro de version) : on lit seulement
 * le numéro de la dernière version publiée. Rien n'est téléchargé ni installé ici :
 * l'installateur s'ouvre dans le navigateur, à la demande.
 */
const REPOSITORY = "brice30/stemma84";
const LATEST_URL = `https://api.github.com/repos/${REPOSITORY}/releases/latest`;
const DAY = 24 * 60 * 60 * 1000;

/** « 0.31.0 » est-il plus récent que « 0.30.1 » ? Nombre par nombre : 0.10.0 vient après 0.9.0. */
function isNewer(candidate, current) {
  const [a, b] = [candidate, current].map((v) => v.split(".").map(Number));
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

/**
 * Dernière version dont l'installateur est prêt, ou null (la version paraît quelques
 * instants avant son fichier). Les adresses sont construites ici, jamais lues dans la réponse.
 */
function readRelease(release) {
  const version = /^v(\d+\.\d+\.\d+)$/.exec(release?.tag_name ?? "")?.[1];
  if (!version) return null;
  const file = `Stemma84-Setup-${version}.exe`;
  if (!release.assets?.some((asset) => asset.name === file && asset.state === "uploaded")) return null;
  const site = `https://github.com/${REPOSITORY}/releases`;
  return { version, download: `${site}/download/v${version}/${file}`, page: `${site}/tag/v${version}` };
}

async function latestRelease(fetcher = fetch) {
  const response = await fetcher(LATEST_URL, {
    headers: { Accept: "application/vnd.github+json", "User-Agent": "Stemma84" },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return readRelease(await response.json());
}

/** La vérification automatique : une fois par jour au plus, sauf si elle est coupée. */
const isDue = (settings, now = Date.now()) => settings.auto !== false && !(now - (settings.lastCheck ?? 0) < DAY && now >= (settings.lastCheck ?? 0));

module.exports = { isNewer, readRelease, latestRelease, isDue };
