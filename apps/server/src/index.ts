/**
 * Entry point: reads the configuration, opens the database, starts the daily
 * backup and listens. Run with `npm run dev:server` (development) or
 * `node src/index.ts`. Node.js 24 runs TypeScript files directly, so there is
 * no build step.
 */
import path from "node:path";
import { loadConfig } from "./config.ts";
import { Store } from "./db/store.ts";
import { BackupService } from "./backup/service.ts";
import { buildApp } from "./app.ts";
import { copyBeforeUpgrade, rememberVersion } from "./db/before-upgrade.ts";
import { SERVER_VERSION } from "./routes/health.ts";
import { mkdirSync } from "node:fs";

const config = loadConfig();
// Nouvelle version : copie de la base avant que les migrations ne la modifient.
mkdirSync(config.dataDir, { recursive: true });
const copy = copyBeforeUpgrade(config.dataDir, SERVER_VERSION);
if (copy) console.log(`Nouvelle version ${SERVER_VERSION} : base copiée dans ${copy}`);
const store = new Store(path.join(config.dataDir, "stemma84.db"));
let log: (message: string) => void = console.log;
const backups = new BackupService(store, config, (message) => log(message));
const app = await buildApp({ config, store, backups });
log = (message) => app.log.info(message);

if (!config.trustProxy && config.host !== "127.0.0.1") {
  app.log.warn("STEMMA_TRUST_PROXY is not set: if the server is reached through a reverse proxy, set it to the proxy's address.");
}

// Arrêt propre quand Docker ou l'utilisateur arrête le serveur : on laisse finir
// une sauvegarde en cours, puis on ferme la base. Quoi qu'il arrive (erreur,
// connexion qui ne se ferme pas), le serveur quitte au bout de STOP_LIMIT_MS :
// Docker attend 10 secondes avant de tuer le conteneur, on part avant.
const STOP_LIMIT_MS = 8000;
let stopping = false;
async function stop(signal: string): Promise<void> {
  if (stopping) return;
  stopping = true;
  app.log.info(`${signal} reçu : arrêt du serveur.`);
  setTimeout(() => {
    app.log.warn("Arrêt trop long : fin forcée.");
    process.exit(1);
  }, STOP_LIMIT_MS).unref();
  try {
    await app.close();
  } catch (error) {
    app.log.error(error, "Erreur à la fermeture du serveur web.");
  }
  try {
    await backups.stop();
  } catch (error) {
    app.log.error(error, "Erreur à l'arrêt des sauvegardes.");
  }
  try {
    store.close();
  } catch (error) {
    app.log.error(error, "Erreur à la fermeture de la base.");
  }
  process.exit(0);
}
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => void stop(signal));
// Application Windows : la fenêtre qui se ferme demande un arrêt propre (Windows n'envoie pas SIGTERM).
const parentPort = (process as unknown as { parentPort?: { on(event: "message", listener: (e: { data: unknown }) => void): void } }).parentPort;
parentPort?.on("message", (e) => {
  if (e.data === "stop") void stop("Fermeture de l'application");
});

backups.start();
await app.listen({ port: config.port, host: config.host });
rememberVersion(config.dataDir, SERVER_VERSION);
