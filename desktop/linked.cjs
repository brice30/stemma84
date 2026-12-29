/**
 * Application Windows reliée à un serveur (choix de l'installation, ou menu
 * Fichier → Mode de travail). La fenêtre montre le serveur lui-même ; la copie
 * de ce PC est tenue à jour derrière, et prend le relais sans connexion.
 *
 * Ici : le mode choisi, et ce qu'il faut faire selon que le serveur répond ou
 * non. Les fenêtres et les questions sont dans main.cjs, l'échange lui-même
 * dans apps/server/src/sync/client.ts.
 */
const fs = require("node:fs");

const MODES = ["alone", "server"];

/** « server », « alone », ou null si rien n'a été choisi. Le fichier est écrit par l'installateur (installer.nsh). */
function readMode(file) {
  try {
    const mode = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "").trim();
    return MODES.includes(mode) ? mode : null;
  } catch {
    return null;
  }
}

/** L'arbre relié que montre une adresse du serveur (« https://…/arbres/cousins/ »), ou undefined. */
function treeAt(trees, url) {
  let shown;
  try {
    const { origin, pathname } = new URL(url);
    shown = origin + (/^\/arbres\/[a-z0-9-]+(?=\/|$)/.exec(pathname)?.[0] ?? "");
  } catch {
    return undefined;
  }
  return trees.find((tree) => tree.server === shown);
}

/** Un serveur Stemma84 répond-il à cette adresse ? */
async function answers(fetcher, server) {
  try {
    const response = await fetcher(`${server}/api/health`, { cache: "no-store", signal: AbortSignal.timeout(6000) });
    return response.ok && (await response.json()).status === "ok";
  } catch {
    return false;
  }
}

/** Une coupure d'un instant ne compte pas : deux essais manqués de suite. */
const MISSES = 2;

/**
 * Que faire, à chaque vérification ?
 *   where   « server » ou « copy » : ce que montre la fenêtre
 *   online  le serveur répond
 *   misses  essais manqués de suite
 *   quiet   déjà demandé, et répondu « plus tard » : on attend que la connexion change
 */
function nextStep({ where, online, misses, quiet }) {
  if (where === "server") {
    if (online) return "exchange";
    return misses >= MISSES && !quiet ? "offer-copy" : null;
  }
  return online && !quiet ? "offer-server" : null;
}

/**
 * Échange de l'arbre avec le serveur, par le serveur de ce PC (call), jusqu'au bout ou jusqu'à la limite.
 * Rend { error, state, finished }. L'arbre du serveur remplacé (restauration, import) est recopié
 * de lui-même, sauf si des modifications d'ici seraient perdues.
 */
async function exchange(call, limitMs = Infinity, pause = 500) {
  const end = Date.now() + limitMs;
  const settled = async () => {
    for (;;) {
      const state = await call("GET", "");
      if (!state.job?.running) return state;
      if (Date.now() > end) return null;
      await new Promise((r) => setTimeout(r, pause));
    }
  };
  const unfinished = { error: null, state: null, finished: false };
  if (!(await settled())) return unfinished;
  await call("POST", "/run");
  let state = await settled();
  if (state?.job?.error === "server_replaced" && state.pending === 0) {
    await call("POST", "/recopy");
    state = await settled();
  }
  return state ? { error: state.job?.error ?? null, state, finished: true } : unfinished;
}

module.exports = { MODES, readMode, treeAt, answers, nextStep, exchange };
