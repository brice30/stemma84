/**
 * Prépare ce que l'application Windows embarque, dans desktop/build :
 *   server/index.mjs   le serveur de Stemma84 en un seul fichier (esbuild)
 *   server/migrations  les migrations de la base
 *   web/               l'interface déjà construite (npm run build -w @stemma84/web)
 *   catalogues.db      les catalogues de référence (npm run catalogues -w @stemma84/server)
 *
 * Lancé par « npm run bundle » (et donc par « npm run dist »), depuis desktop/.
 */
import { build } from "esbuild";
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..", "..");
const out = path.resolve(here, "..", "build");

const web = path.join(root, "apps", "web", "dist");
const catalogues = path.join(root, "apps", "server", "catalogues", "catalogues.db");
for (const [file, how] of [
  [web, "npm run build -w @stemma84/web"],
  [catalogues, "npm run catalogues -w @stemma84/server"],
]) {
  if (!existsSync(file)) {
    console.error(`Manquant : ${file}\nÀ construire d'abord, à la racine du projet : ${how}`);
    process.exit(1);
  }
}

rmSync(out, { recursive: true, force: true });
mkdirSync(path.join(out, "server"), { recursive: true });

await build({
  entryPoints: [path.join(root, "apps", "server", "src", "index.ts")],
  outfile: path.join(out, "server", "index.mjs"),
  bundle: true,
  platform: "node",
  target: "node24",
  format: "esm",
  sourcemap: false,
  legalComments: "eof",
  // Les dépendances écrites en CommonJS appellent require() : on le leur donne.
  banner: { js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);" },
  logLevel: "info",
});

cpSync(path.join(root, "apps", "server", "src", "db", "migrations"), path.join(out, "server", "migrations"), { recursive: true });
cpSync(web, path.join(out, "web"), { recursive: true });
cpSync(catalogues, path.join(out, "catalogues.db"));
console.log(`Prêt : ${out}`);
