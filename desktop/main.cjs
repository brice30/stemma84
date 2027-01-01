/**
 * Application Windows de Stemma84 : une fenêtre (Electron) sur le même serveur
 * que celui du NAS, lancé ici sur les données de ce PC.
 * Voir docs/application-windows.md et docs/installation-windows.md.
 *
 * Deux façons de travailler, choisies à l'installation (linked.cjs) :
 * - seul : l'arbre est sur ce PC ;
 * - relié à un serveur : la fenêtre montre le serveur, comme un navigateur, et la
 *   copie de ce PC est tenue à jour derrière. Sans connexion, on continue sur la
 *   copie ; au retour, les modifications partent et la fenêtre revient au serveur.
 *
 * - Le serveur tourne dans un processus à part (utilityProcess), sur un port libre
 *   de 127.0.0.1 : rien n'est joignable depuis le réseau.
 * - Les données sont dans %APPDATA%\Stemma84\donnees (base, images, sauvegardes),
 *   le journal du serveur dans donnees\stemma84.log.
 * - Fermer la fenêtre arrête proprement le serveur (sauvegarde en cours terminée).
 */
const { app, BrowserWindow, Menu, dialog, net: webNet, session, shell, utilityProcess } = require("electron");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const crypto = require("node:crypto");
const { answers, exchange, nextStep, readMode, treeAt } = require("./linked.cjs");
const { isDue, isNewer, latestRelease } = require("./update.cjs");

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

/** Ressources livrées avec l'application : serveur, interface, catalogues. */
const resources = app.isPackaged ? process.resourcesPath : path.join(__dirname, "build");
const dataDir = path.join(app.getPath("userData"), "donnees");
const logFile = path.join(dataDir, "stemma84.log");
/** Chemin du dernier arbre ouvert (« /arbres/cousins/ »), rouvert au prochain lancement. */
const lastTreeFile = path.join(app.getPath("userData"), "dernier-arbre.txt");
/** « alone » ou « server » : écrit par l'installateur, changé par le menu Fichier. */
const modeFile = path.join(app.getPath("userData"), "mode.txt");
let mode = readMode(modeFile);
/** Secret donné au serveur de ce PC, pour lui demander les échanges sans être connecté dans la fenêtre. */
const desktopToken = crypto.randomBytes(32).toString("hex");
const TREE_PATH = /^\/arbres\/[a-z0-9-]+(?=\/|$)/;

/** Recherche de mise à jour : { auto, lastCheck, skipped }. */
const updateFile = path.join(app.getPath("userData"), "mise-a-jour.json");
/** Adresse ouverte par le bouton de Réglages → À propos : elle ne mène à aucune page. */
const UPDATE_LINK = "stemma84:mise-a-jour";

let server = null;
let window = null;
let origin = "";
let quitting = false;
let again = false;

/** Langue des menus et des messages : celle de Windows, puis celle choisie dans l'application. */
let language = null;
const tr = (fr, en) => ((language ??= app.getLocale().startsWith("fr") ? "fr" : "en") === "fr" ? fr : en);

/** Un port libre de 127.0.0.1, choisi par le système. */
function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

async function waitForServer(url, seconds = 60) {
  for (let i = 0; i < seconds * 4; i++) {
    try {
      const response = await fetch(`${url}/api/health`);
      if (response.ok) return;
    } catch {
      // Pas encore prêt.
    }
    if (!server) throw new Error(tr("Le serveur s'est arrêté au démarrage.", "The server stopped while starting."));
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(tr("Le serveur ne répond pas.", "The server does not answer."));
}

async function startServer() {
  fs.mkdirSync(dataDir, { recursive: true });
  const port = await freePort();
  const log = fs.createWriteStream(logFile, { flags: "a" });
  log.write(`\n--- ${new Date().toISOString()} : démarrage de Stemma84 ${app.getVersion()}\n`);
  server = utilityProcess.fork(path.join(resources, "server", "index.mjs"), [], {
    serviceName: "Stemma84 serveur",
    stdio: "pipe",
    env: {
      ...process.env,
      NODE_ENV: "production",
      STEMMA_HOST: "127.0.0.1",
      STEMMA_PORT: String(port),
      STEMMA_DATA_DIR: dataDir,
      STEMMA_WEB_DIR: path.join(resources, "web"),
      STEMMA_CATALOGUES: path.join(resources, "catalogues.db"),
      STEMMA_MIGRATIONS_DIR: path.join(resources, "server", "migrations"),
      STEMMA_VERSION: app.getVersion(),
      STEMMA_DESKTOP: "1",
      STEMMA_DESKTOP_MODE: mode ?? "alone",
      STEMMA_DESKTOP_TOKEN: desktopToken,
    },
  });
  server.stdout?.pipe(log);
  server.stderr?.pipe(log);
  server.on("exit", (code) => {
    server = null;
    if (!quitting) {
      dialog.showErrorBox(
        "Stemma84",
        tr(`Le serveur de l'application s'est arrêté (code ${code}).\n\nJournal : ${logFile}`, `The application's server stopped (code ${code}).\n\nLog: ${logFile}`),
      );
      app.quit();
    }
  });
  origin = `http://127.0.0.1:${port}`;
  // Seule sur ce PC, l'application ouvre l'arbre sans mot de passe : elle joint son secret à cette
  // seule demande, et seulement si elle vient de ses propres pages (apps/server/src/routes/auth.ts).
  session.defaultSession.webRequest.onBeforeSendHeaders({ urls: [`${origin}/*`] }, (details, done) => {
    const ours = details.method === "POST" && new URL(details.url).pathname.endsWith("/api/auth/open") && details.frame?.url.startsWith(`${origin}/`);
    done(ours ? { requestHeaders: { ...details.requestHeaders, "x-stemma-desktop": desktopToken } } : {});
  });
  await waitForServer(origin);
}

function createWindow() {
  window = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    title: "Stemma84",
    show: false,
    autoHideMenuBar: false,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  window.once("ready-to-show", () => window.show());
  // Images et PDF des actes : dans une fenêtre de l'application. Sites extérieurs : dans le navigateur.
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url === UPDATE_LINK) void checkForUpdate(true);
    if (isOurs(url)) return { action: "allow" };
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event, url) => {
    if (!isOurs(url) && !url.startsWith("file:")) {
      event.preventDefault();
      if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    }
  });
  window.webContents.on("did-navigate", (_event, url) => {
    if (!origin || !isOurs(url)) return;
    // Sur le serveur, l'arbre de ce PC qui en est la copie.
    const tree = where === "server" ? treeAt(linkedTrees, url)?.path : `${TREE_PATH.exec(new URL(url).pathname)?.[0] ?? ""}/`;
    if (tree) fs.writeFile(lastTreeFile, tree, () => {});
  });
  // En mode relié, le titre dit toujours où l'on travaille.
  window.on("page-title-updated", (event) => {
    if (mode !== "server") return;
    event.preventDefault();
    showPlace();
  });
  // La langue se choisit dans l'application (Réglages → Affichage) : les menus la suivent.
  window.webContents.on("did-finish-load", async () => {
    if (!origin || !window || !isOurs(window.webContents.getURL())) return;
    const chosen = await window.webContents.executeJavaScript("document.documentElement.lang").catch(() => "");
    if ((chosen === "fr" || chosen === "en") && chosen !== language) {
      language = chosen;
      buildMenu();
    }
  });
  window.loadFile(path.join(__dirname, "loading.html"), { hash: tr("fr", "en") });
}

function lastTree() {
  try {
    const tree = TREE_PATH.exec(fs.readFileSync(lastTreeFile, "utf8"))?.[0];
    return tree ? `${tree}/` : "/";
  } catch {
    return "/";
  }
}

// ---------------------------------------------------------------------------
// Relié à un serveur
// ---------------------------------------------------------------------------

/** Ce que montre la fenêtre : « server », ou « copy » (les données de ce PC). */
let where = "copy";
/** Arbres de ce PC qui sont la copie d'un arbre du serveur : { path, server }. */
let linkedTrees = [];
let misses = 0;
/** Question déjà posée et remise à plus tard : on n'y revient que si la connexion change. */
let quiet = false;
let wasOnline = null;
/** Une question, un échange ou un passage à la fois. */
let working = false;
let lastExchange = 0;
/** Une copie qui n'est plus à jour n'est signalée qu'une fois par raison. */
let reported = "";
const EXCHANGE_EVERY = 60 * 1000;
const CHECK_EVERY = 15 * 1000;

const remoteFetch = (url, options) => webNet.fetch(url, options);
const say = (options) => dialog.showMessageBox(window, { type: "info", title: "Stemma84", noLink: true, ...options });

/** Une page de ce PC, ou du serveur auquel il est relié. */
const isOurs = (url) => url.startsWith(`${origin}/`) || (where === "server" && linkedTrees.some((tree) => url.startsWith(`${new URL(tree.server).origin}/`)));

function showPlace() {
  if (!window || window.isDestroyed()) return;
  const host = linkedTrees.length ? new URL(lastLinked().server).host : "";
  window.setTitle(where === "server" ? `Stemma84 — ${host}` : linkedTrees.length ? tr("Stemma84 — copie de ce PC", "Stemma84 — this PC's copy") : "Stemma84");
}

/** Demande au serveur de ce PC (lire l'état, échanger, recopier), pour un de ses arbres. */
const callCopy = (treePath) => async (method, action) => {
  const response = await fetch(`${origin}${treePath}api/desktop/sync${action}`, { method, headers: { "x-stemma-desktop": desktopToken } });
  // 409 : un échange tourne déjà, il suffit de l'attendre.
  if (!response.ok && response.status !== 409) throw new Error(`HTTP ${response.status}`);
  return response.json();
};

/** Relit les arbres reliés : un arbre compte dès que sa première copie est complète. */
async function readLinkedTrees() {
  let folders = [];
  try {
    folders = fs.readdirSync(path.join(dataDir, "arbres")).filter((name) => TREE_PATH.test(`/arbres/${name}`));
  } catch {
    // Pas d'autre arbre.
  }
  const found = [];
  for (const treePath of ["/", ...folders.map((name) => `/arbres/${name}/`)]) {
    try {
      const state = await callCopy(treePath)("GET", "");
      const copying = state.job?.running && state.job.kind === "copy";
      if (state.connected && state.lastSyncAt && !copying) found.push({ path: treePath, server: state.server });
    } catch {
      // Pas encore de compte sur ce PC, ou arbre qui ne s'ouvre pas.
    }
  }
  linkedTrees = found;
}

/** Pourquoi la copie de ce PC n'est plus tenue à jour (codes de sync/client.ts). */
const problemText = (error) =>
  ({
    bad_key: tr("Le serveur ne reconnaît plus ce PC : il a été retiré de la liste des portables. Reliez-le de nouveau dans Réglages → Synchronisation.", "The server no longer recognises this PC: it was removed from the list of laptops. Link it again in Settings → Synchronisation."),
    forbidden: tr("Le compte qui a relié ce PC n'a plus le droit de modifier l'arbre.", "The account that linked this PC may no longer change the tree."),
    server_too_old: tr("Le serveur est trop ancien : mettez-le à jour.", "The server is too old: update it."),
    server_replaced: tr("L'arbre du serveur a été remplacé (sauvegarde restaurée ou import), alors que des modifications de ce PC n'étaient pas encore envoyées.", "The server's tree was replaced (backup restored or import) while some changes made on this PC had not been sent."),
    local_replaced: tr("L'arbre de ce PC a été remplacé (sauvegarde restaurée ou import) : il ne peut plus être échangé tel quel.", "The tree on this PC was replaced (backup restored or import): it can no longer be exchanged as it is."),
  })[error] ?? tr("L'échange avec le serveur a échoué.", "The exchange with the server failed.");
/** Des modifications d'ici attendent peut-être : c'est à l'utilisateur de choisir, sur la copie. */
const needsChoice = (error) => error === "server_replaced" || error === "local_replaced";

/** Échange tous les arbres reliés. Rend la première erreur qui n'est pas une simple coupure. */
async function exchangeAll(limitMs) {
  lastExchange = Date.now();
  let problem = null;
  for (const tree of linkedTrees) {
    try {
      const { error } = await exchange(callCopy(tree.path), limitMs);
      if (error && error !== "offline") problem ??= error;
    } catch {
      problem ??= "failed";
    }
  }
  if (!problem) reported = "";
  return problem;
}

async function report(problem) {
  if (!problem || problem === reported || gone()) return;
  reported = problem;
  await say({ type: "warning", message: tr("La copie de ce PC n'est plus à jour.", "This PC's copy is no longer up to date."), detail: problemText(problem) });
}

const lastLinked = () => linkedTrees.find((tree) => tree.path === lastTree()) ?? linkedTrees[0];

async function openCopy() {
  const treePath = where === "server" ? (treeAt(linkedTrees, window.webContents.getURL())?.path ?? lastTree()) : lastTree();
  where = "copy";
  await load(origin + treePath);
  showPlace();
}

/** Envoie d'abord ce qui a été fait ici, puis ouvre le serveur. */
async function openServer() {
  const tree = lastLinked();
  const problem = await exchangeAll(20 * 1000);
  if (gone()) return;
  if (needsChoice(problem)) {
    quiet = true;
    if (where === "server" || !window.webContents.getURL().startsWith(origin)) await openCopy();
    await say({
      type: "warning",
      message: tr("Il faut choisir quel arbre garder.", "You need to choose which tree to keep."),
      detail: `${problemText(problem)}\n\n${tr("Vous restez sur la copie de ce PC. Réglages → Synchronisation permet de recopier l'arbre du serveur ; le menu Fichier ramène au serveur.", "You stay on this PC's copy. Settings → Synchronisation lets you copy the server's tree again; the File menu takes you back to the server.")}`,
    });
    return;
  }
  where = "server";
  if (!(await load(`${tree.server}/`))) {
    await openCopy();
    return;
  }
  showPlace();
  void report(problem);
}

/** Vrai si la page s'est ouverte. Une redirection interrompt le chargement sans être un échec. */
async function load(url) {
  try {
    await window.loadURL(url);
    return true;
  } catch (error) {
    return error.code === "ERR_ABORTED";
  }
}

/** Toutes les quinze secondes : le serveur répond-il, et que faire ? */
async function watchServer() {
  if (mode !== "server" || working || gone()) return;
  working = true;
  try {
    const before = linkedTrees.length;
    await readLinkedTrees();
    if (!linkedTrees.length || gone()) return;
    const online = await answers(remoteFetch, lastLinked().server);
    misses = online ? 0 : misses + 1;
    if (online !== wasOnline) quiet = false;
    wasOnline = online;
    if (gone()) return;
    // La première copie vient de finir : rien n'a encore été saisi ici.
    if (!before && online && where === "copy") {
      buildMenu();
      return void (await openServer());
    }
    const step = nextStep({ where, online, misses, quiet });
    if (step === "exchange" && Date.now() - lastExchange >= EXCHANGE_EVERY) await report(await exchangeAll(10 * 60 * 1000));
    if (step === "offer-copy") {
      const { response } = await say({
        type: "warning",
        message: tr("Le serveur ne répond plus.", "The server no longer answers."),
        detail: tr("Vous pouvez continuer sur la copie de ce PC : vos modifications partiront vers le serveur dès qu'il répondra.\n\nCe que vous étiez en train de taper sans l'avoir enregistré sera perdu : copiez-le d'abord si besoin.", "You can carry on with this PC's copy: your changes will be sent to the server as soon as it answers.\n\nWhatever you were typing and had not saved will be lost: copy it first if needed."),
        buttons: [tr("Continuer sur la copie", "Carry on with the copy"), tr("Attendre", "Wait")],
        defaultId: 0,
        cancelId: 1,
      });
      if (gone()) return;
      if (response === 0) await openCopy();
      else quiet = true;
    }
    if (step === "offer-server") {
      const { response } = await say({
        message: tr("Le serveur répond de nouveau.", "The server answers again."),
        detail: tr("Envoyer vos modifications et reprendre sur le serveur ? Enregistrez d'abord ce que vous êtes en train de taper.", "Send your changes and carry on with the server? First save whatever you are typing."),
        buttons: [tr("Reprendre sur le serveur", "Carry on with the server"), tr("Plus tard", "Later")],
        defaultId: 0,
        cancelId: 1,
      });
      if (gone()) return;
      if (response === 0) await openServer();
      else quiet = true;
    }
  } catch {
    // Réessayé dans quinze secondes.
  } finally {
    working = false;
  }
}

/** Menu Fichier : passer à la copie avant de partir, ou revenir au serveur. */
async function switchPlace(target) {
  if (working || gone()) return;
  working = true;
  try {
    await readLinkedTrees();
    if (!linkedTrees.length) {
      await say({ message: tr("Ce PC n'est pas encore relié.", "This PC is not linked yet."), detail: tr("Connectez-vous d'abord au serveur : Réglages → Synchronisation.", "Sign in to the server first: Settings → Synchronisation.") });
    } else if (target === "copy") {
      const problem = await exchangeAll(60 * 1000);
      if (gone()) return;
      await openCopy();
      quiet = true;
      await report(problem);
    } else if (await answers(remoteFetch, lastLinked().server)) {
      await openServer();
    } else {
      await say({ type: "warning", message: tr("Le serveur ne répond pas.", "The server does not answer.") });
    }
  } finally {
    working = false;
  }
}

/** Choix du mode après l'installation : l'application redémarre. Aucune donnée n'est effacée. */
async function chooseMode() {
  const { response } = await say({
    type: "question",
    message: tr("Comment voulez-vous travailler ?", "How do you want to work?"),
    detail: tr(
      "Seul sur ce PC : l'arbre est ici, sans serveur ni Internet.\n\nRelié à mon serveur : vous travaillez sur l'arbre du serveur, comme dans le navigateur. Sans connexion, vous continuez sur une copie, envoyée au retour.",
      "On this PC only: the tree is here, without a server or the Internet.\n\nLinked to my server: you work on the server's tree, as in the browser. Without a connection, you carry on with a copy, sent when it is back.",
    ),
    buttons: [tr("Seul sur ce PC", "On this PC only"), tr("Relié à mon serveur", "Linked to my server")],
    defaultId: mode === "server" ? 1 : 0,
    cancelId: -1,
  });
  return response === 0 ? "alone" : response === 1 ? "server" : null;
}
async function changeMode() {
  const chosen = await chooseMode();
  if (!chosen || chosen === (mode ?? "alone")) return;
  fs.writeFileSync(modeFile, chosen);
  app.relaunch();
  app.quit();
}

function updateSettings() {
  try {
    return JSON.parse(fs.readFileSync(updateFile, "utf8")) ?? {};
  } catch {
    return {};
  }
}

function saveUpdateSettings(changes) {
  try {
    fs.writeFileSync(updateFile, JSON.stringify({ ...updateSettings(), ...changes }));
  } catch {
    // Sans ce fichier, on vérifie simplement à chaque lancement.
  }
}

let checking = false;
/** Fenêtre fermée pendant la vérification : plus rien à afficher. */
const gone = () => quitting || !window || window.isDestroyed();

/**
 * Cherche une nouvelle version. À la demande (asked), la réponse est toujours donnée ;
 * sinon on ne dit quelque chose que s'il y a du nouveau, et jamais une erreur (hors ligne).
 */
async function checkForUpdate(asked) {
  if (checking) return;
  checking = true;
  try {
    const current = app.getVersion();
    let release;
    try {
      release = await latestRelease((url, options) => webNet.fetch(url, options));
    } catch {
      if (asked && !gone())
        await say({
          type: "warning",
          message: tr("Impossible de vérifier.", "Could not check."),
          detail: tr("La page des versions ne répond pas. Vérifiez la connexion Internet, puis réessayez.", "The releases page does not answer. Check the Internet connection, then try again."),
        });
      return;
    }
    saveUpdateSettings({ lastCheck: Date.now() });
    if (gone()) return;
    if (!release || !isNewer(release.version, current)) {
      if (asked) await say({ message: tr("Stemma84 est à jour.", "Stemma84 is up to date."), detail: tr(`Version installée : ${current}`, `Installed version: ${current}`) });
      return;
    }
    if (!asked && updateSettings().skipped === release.version) return;
    const { response } = await say({
      message: tr(`Stemma84 ${release.version} est disponible.`, `Stemma84 ${release.version} is available.`),
      detail: tr(
        `Version installée : ${current}\n\nLe téléchargement s'ouvre dans votre navigateur. Fermez ensuite Stemma84 et lancez le fichier : vos arbres restent en place.`,
        `Installed version: ${current}\n\nThe download opens in your browser. Then close Stemma84 and run the file: your trees stay in place.`,
      ),
      buttons: [tr("Télécharger", "Download"), tr("Voir les nouveautés", "See what's new"), tr("Plus tard", "Later"), tr("Ignorer cette version", "Skip this version")],
      defaultId: 0,
      cancelId: 2,
    });
    if (response === 0) void shell.openExternal(release.download);
    if (response === 1) void shell.openExternal(release.page);
    if (response === 3) saveUpdateSettings({ skipped: release.version });
  } finally {
    checking = false;
  }
}

/** Comment aider le projet, dons compris (page du dépôt). */
const openSupport = () =>
  void shell.openExternal(tr("https://github.com/brice30/stemma84#participer-et-soutenir-le-projet", "https://github.com/brice30/stemma84/blob/main/README.en.md#contribute-and-support-the-project"));

function buildMenu() {
  const template = [
    {
      label: tr("Fichier", "File"),
      submenu: [
        ...(mode === "server"
          ? [
              { label: tr("Travailler sur le serveur", "Work on the server"), click: () => void switchPlace("server") },
              { label: tr("Travailler sur la copie de ce PC", "Work on this PC's copy"), click: () => void switchPlace("copy") },
            ]
          : []),
        { label: tr("Mode de travail…", "Working mode…"), click: () => void changeMode() },
        { type: "separator" },
        { label: tr("Ouvrir le dossier des données", "Open the data folder"), click: () => void shell.openPath(dataDir) },
        { label: tr("Ouvrir le journal", "Open the log"), click: () => void shell.openPath(logFile) },
        { type: "separator" },
        { label: tr("Quitter", "Quit"), role: "quit" },
      ],
    },
    {
      label: tr("Édition", "Edit"),
      submenu: [
        { label: tr("Annuler", "Undo"), role: "undo" },
        { label: tr("Rétablir", "Redo"), role: "redo" },
        { type: "separator" },
        { label: tr("Couper", "Cut"), role: "cut" },
        { label: tr("Copier", "Copy"), role: "copy" },
        { label: tr("Coller", "Paste"), role: "paste" },
        { label: tr("Tout sélectionner", "Select all"), role: "selectAll" },
      ],
    },
    {
      label: tr("Affichage", "View"),
      submenu: [
        { label: tr("Recharger", "Reload"), role: "reload" },
        { type: "separator" },
        { label: tr("Taille réelle", "Actual size"), role: "resetZoom" },
        { label: tr("Zoom avant", "Zoom in"), role: "zoomIn" },
        { label: tr("Zoom arrière", "Zoom out"), role: "zoomOut" },
        { type: "separator" },
        { label: tr("Plein écran", "Full screen"), role: "togglefullscreen" },
      ],
    },
    {
      label: tr("Aide", "Help"),
      submenu: [
        { label: tr("Documentation en ligne", "Online documentation"), click: () => void shell.openExternal(tr("https://github.com/brice30/stemma84/wiki", "https://github.com/brice30/stemma84/wiki/English")) },
        { type: "separator" },
        { label: tr("Rechercher une mise à jour…", "Check for updates…"), click: () => void checkForUpdate(true) },
        {
          label: tr("Vérifier chaque jour", "Check every day"),
          type: "checkbox",
          checked: updateSettings().auto !== false,
          click: (item) => saveUpdateSettings({ auto: item.checked }),
        },
        { type: "separator" },
        { label: tr("Participer ou soutenir le projet", "Take part or support the project"), click: openSupport },
        { type: "separator" },
        {
          label: tr("À propos de Stemma84", "About Stemma84"),
          click: () =>
            void dialog
              .showMessageBox(window, {
              type: "info",
              buttons: [tr("Fermer", "Close"), tr("Soutenir le projet", "Support the project")],
              defaultId: 0,
              cancelId: 0,
              noLink: true,
              title: "Stemma84",
              message: `Stemma84 ${app.getVersion()}`,
              detail: tr(`Logiciel de généalogie libre (licence AGPL-3.0).\n\nDonnées : ${dataDir}`, `Free genealogy software (AGPL-3.0 licence).\n\nData: ${dataDir}`),
              })
              .then(({ response }) => response === 1 && openSupport()),
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.on("second-instance", () => {
  // Relancée pendant qu'elle finit de se fermer (dernier échange) : elle repart aussitôt après.
  if (quitting) {
    if (!again) app.relaunch();
    again = true;
    return;
  }
  if (window) {
    if (window.isMinimized()) window.restore();
    window.focus();
  }
});

app.whenReady().then(async () => {
  buildMenu();
  createWindow();
  try {
    // Installé sans questions (/S) : le choix se fait au tout premier lancement.
    if (!mode && !fs.existsSync(path.join(dataDir, "stemma84.db"))) {
      mode = (await chooseMode()) ?? "alone";
      fs.mkdirSync(path.dirname(modeFile), { recursive: true });
      fs.writeFileSync(modeFile, mode);
      buildMenu();
    }
    await startServer();
    if (mode === "server") await readLinkedTrees();
    if (linkedTrees.length && (wasOnline = await answers(remoteFetch, lastLinked().server))) await openServer();
    else await window.loadURL(origin + lastTree());
    showPlace();
    setInterval(() => void watchServer(), CHECK_EVERY);
    // Au lancement, puis d'heure en heure si l'application reste ouverte : une fois par jour au plus.
    const automatic = () => isDue(updateSettings()) && void checkForUpdate(false);
    setTimeout(automatic, 5000);
    setInterval(automatic, 60 * 60 * 1000);
  } catch (error) {
    dialog.showErrorBox("Stemma84", tr(`L'application n'a pas pu démarrer : ${error.message}\n\nJournal : ${logFile}`, `The application could not start: ${error.message}\n\nLog: ${logFile}`));
    quitting = true;
    server?.kill();
    app.quit();
  }
});

app.on("window-all-closed", () => app.quit());

// Avant de quitter : arrêt propre du serveur (au plus 9 secondes, puis arrêt forcé).
app.on("before-quit", (event) => {
  if (!server || quitting) return;
  event.preventDefault();
  quitting = true;
  void leave(server);
});

/** Relié : la copie est mise à jour une dernière fois (30 secondes au plus), prête à partir sans connexion. */
async function leave(running) {
  for (const w of BrowserWindow.getAllWindows()) w.hide();
  if (mode === "server" && linkedTrees.length && (await answers(remoteFetch, linkedTrees[0].server))) await exchangeAll(30 * 1000);
  const force = setTimeout(() => running.kill(), 9000);
  running.once("exit", () => {
    clearTimeout(force);
    app.quit();
  });
  running.postMessage("stop");
}
