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
const { app, BrowserWindow, Menu, dialog, shell, utilityProcess } = require("electron");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

/** Ressources livrées avec l'application : serveur, interface, catalogues. */
const resources = app.isPackaged ? process.resourcesPath : path.join(__dirname, "build");
const dataDir = path.join(app.getPath("userData"), "donnees");
const logFile = path.join(dataDir, "stemma84.log");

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
        {
          label: tr("À propos de Stemma84", "About Stemma84"),
          click: () =>
            void dialog.showMessageBox(window, {
              type: "info",
              title: "Stemma84",
              message: `Stemma84 ${app.getVersion()}`,
              detail: tr(`Logiciel de généalogie libre (licence AGPL-3.0).\n\nDonnées : ${dataDir}`, `Free genealogy software (AGPL-3.0 licence).\n\nData: ${dataDir}`),
            }),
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
    await window.loadURL(origin);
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
