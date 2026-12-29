/**
 * Entry point: reads the configuration, opens the family trees, listens and
 * starts the daily backups. Run with `npm run dev:server` (development) or
 * `node src/index.ts`. Node.js 24 runs TypeScript files directly, so there is
 * no build step.
 */
import { loadConfig } from "./config.ts";
import { TreeHost } from "./trees/host.ts";

const config = loadConfig();
// Tous les arbres du serveur : le premier, dans le dossier de données, et ceux de arbres/.
const trees = await TreeHost.start(config);
const { app } = trees.main;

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
    await trees.close();
  } catch (error) {
    app.log.error(error, "Erreur à la fermeture des arbres.");
  }
  process.exit(0);
}
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => void stop(signal));
// Application Windows : la fenêtre qui se ferme demande un arrêt propre (Windows n'envoie pas SIGTERM).
const parentPort = (process as unknown as { parentPort?: { on(event: "message", listener: (e: { data: unknown }) => void): void } }).parentPort;
parentPort?.on("message", (e) => {
  if (e.data === "stop") void stop("Fermeture de l'application");
});

await app.listen({ port: config.port, host: config.host });
trees.started();
