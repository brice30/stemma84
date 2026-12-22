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
    if (!server) throw new Error("Le serveur s'est arrêté au démarrage.");
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("Le serveur ne répond pas.");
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
      dialog.showErrorBox("Stemma84", `Le serveur de l'application s'est arrêté (code ${code}).\n\nJournal : ${logFile}`);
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
  window.loadFile(path.join(__dirname, "loading.html"));
}

function buildMenu() {
  const template = [
    {
      label: "Fichier",
      submenu: [
        { label: "Ouvrir le dossier des données", click: () => void shell.openPath(dataDir) },
        { label: "Ouvrir le journal", click: () => void shell.openPath(logFile) },
        { type: "separator" },
        { label: "Quitter", role: "quit" },
      ],
    },
    {
      label: "Édition",
      submenu: [
        { label: "Annuler", role: "undo" },
        { label: "Rétablir", role: "redo" },
        { type: "separator" },
        { label: "Couper", role: "cut" },
        { label: "Copier", role: "copy" },
        { label: "Coller", role: "paste" },
        { label: "Tout sélectionner", role: "selectAll" },
      ],
    },
    {
      label: "Affichage",
      submenu: [
        { label: "Recharger", role: "reload" },
        { type: "separator" },
        { label: "Taille réelle", role: "resetZoom" },
        { label: "Zoom avant", role: "zoomIn" },
        { label: "Zoom arrière", role: "zoomOut" },
        { type: "separator" },
        { label: "Plein écran", role: "togglefullscreen" },
      ],
    },
    {
      label: "Aide",
      submenu: [
        { label: "Documentation en ligne", click: () => void shell.openExternal("https://github.com/brice30/stemma84/tree/main/docs") },
        {
          label: "À propos de Stemma84",
          click: () =>
            void dialog.showMessageBox(window, {
              type: "info",
              title: "Stemma84",
              message: `Stemma84 ${app.getVersion()}`,
              detail: `Logiciel de généalogie libre (licence AGPL-3.0).\n\nDonnées : ${dataDir}`,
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
    dialog.showErrorBox("Stemma84", `L'application n'a pas pu démarrer : ${error.message}\n\nJournal : ${logFile}`);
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
