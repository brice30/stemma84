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

const config = loadConfig();
const store = new Store(path.join(config.dataDir, "stemma84.db"));
let log: (message: string) => void = console.log;
const backups = new BackupService(store, config, (message) => log(message));
const app = await buildApp({ config, store, backups });
log = (message) => app.log.info(message);

if (!config.trustProxy && config.host !== "127.0.0.1") {
  app.log.warn("STEMMA_TRUST_PROXY is not set: if the server is reached through a reverse proxy, set it to the proxy's address.");
}

// Stop cleanly when Docker or the user stops the server: let a running backup
// finish, then close the database.
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, async () => {
    await app.close();
    await backups.stop();
    store.close();
    process.exit(0);
  });
}

backups.start();
await app.listen({ port: config.port, host: config.host });
