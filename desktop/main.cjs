/**
 * Application Windows de Stemma84 : une fenêtre (Electron) sur le même serveur
 * que celui du NAS, lancé ici sur une copie locale de l'arbre. On y travaille
 * hors ligne, puis Réglages → Synchronisation échange avec le serveur de
 * référence. Voir docs/application-windows.md.
 *
 * - Le serveur tourne dans un processus à part (utilityProcess), sur un port libre
 *   de 127.0.0.1 : rien n'est joignable depuis le réseau.
 * - Les données sont dans %APPDATA%\Stemma84\donnees (base, images, sauvegardes),
 *   le journal du serveur dans donnees\stemma84.log.
 * - Fermer la fenêtre arrête proprement le serveur (sauvegarde en cours terminée).
 */
const { app, BrowserWindow, Menu, dialog, net: webNet, shell, utilityProcess } = require("electron");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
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
const TREE_PATH = /^\/arbres\/[a-z0-9-]+(?=\/|$)/;

/** Recherche de mise à jour : { auto, lastCheck, skipped }. */
const updateFile = path.join(app.getPath("userData"), "mise-a-jour.json");
/** Adresse ouverte par le bouton de Réglages → À propos : elle ne mène à aucune page. */
const UPDATE_LINK = "stemma84:mise-a-jour";

let server = null;
let window = null;
let origin = "";
let quitting = false;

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
    if (url.startsWith(`${origin}/`)) return { action: "allow" };
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith(`${origin}/`) && !url.startsWith("file:")) {
      event.preventDefault();
      if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    }
  });
  window.webContents.on("did-navigate", (_event, url) => {
    if (!origin || !url.startsWith(`${origin}/`)) return;
    const tree = TREE_PATH.exec(new URL(url).pathname)?.[0];
    fs.writeFile(lastTreeFile, tree ? `${tree}/` : "/", () => {});
  });
  // La langue se choisit dans l'application (Réglages → Affichage) : les menus la suivent.
  window.webContents.on("did-finish-load", async () => {
    if (!window?.webContents.getURL().startsWith(`${origin}/`) || !origin) return;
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
    const say = (options) => dialog.showMessageBox(window, { type: "info", title: "Stemma84", noLink: true, ...options });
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
  if (window) {
    if (window.isMinimized()) window.restore();
    window.focus();
  }
});

app.whenReady().then(async () => {
  buildMenu();
  createWindow();
  try {
    await startServer();
    await window.loadURL(origin + lastTree());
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
  const running = server;
  const force = setTimeout(() => running.kill(), 9000);
  running.once("exit", () => {
    clearTimeout(force);
    app.quit();
  });
  running.postMessage("stop");
});
