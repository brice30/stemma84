/**
 * Prépare ce que l'application Windows embarque, dans desktop/build :
 *   server/index.mjs   le serveur de Stemma84 en un seul fichier (esbuild)
 *   server/image-worker.mjs  le processus à part qui traite les images (media/image-jobs.ts)
 *   server/node_modules/     sharp et ce qu'il lui faut (module natif : il ne va pas dans le fichier unique)
 *   server/migrations  les migrations de la base
 *   web/               l'interface déjà construite (npm run build -w @stemma84/web)
 *   catalogues.db      les catalogues de référence (npm run catalogues -w @stemma84/server)
 *
 * Lancé par « npm run bundle » (et donc par « npm run dist »), depuis desktop/.
 */
import { build } from "esbuild";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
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
  entryPoints: {
    index: path.join(root, "apps", "server", "src", "index.ts"),
    "image-worker": path.join(root, "apps", "server", "src", "media", "image-worker.ts"),
  },
  outdir: path.join(out, "server"),
  outExtension: { ".js": ".mjs" },
  bundle: true,
  platform: "node",
  target: "node24",
  format: "esm",
  sourcemap: false,
  legalComments: "eof",
  // Les dépendances écrites en CommonJS appellent require() : on le leur donne.
  banner: { js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);" },
  // Module natif (traitement des images) : chargé depuis server/node_modules, copié plus bas.
  external: ["sharp"],
  logLevel: "info",
});

// sharp, ses dépendances et sa bibliothèque compilée pour cette machine (Windows x64), tels qu'installés.
const copied = new Set();
function copyPackage(name, from) {
  if (copied.has(name)) return;
  // Comme Node : dans node_modules à côté, puis dans les dossiers parents (certains paquets ne laissent pas lire leur package.json par require).
  let manifest = null;
  for (let dir = path.dirname(from); ; dir = path.dirname(dir)) {
    const candidate = path.join(dir, "node_modules", name, "package.json");
    if (existsSync(candidate)) {
      manifest = candidate;
      break;
    }
    if (path.dirname(dir) === dir) break;
  }
  if (!manifest) return; // dépendance facultative d'une autre machine (Linux, macOS…)
  copied.add(name);
  const dir = path.dirname(manifest);
  cpSync(dir, path.join(out, "server", "node_modules", name), { recursive: true });
  const pkg = JSON.parse(readFileSync(manifest, "utf8"));
  for (const dep of [...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.optionalDependencies ?? {})]) copyPackage(dep, manifest);
}
copyPackage("sharp", path.join(root, "apps", "server", "package.json"));
if (!copied.has("@img/sharp-win32-x64") && process.platform === "win32") console.warn("Attention : @img/sharp-win32-x64 introuvable, les images seront traitées en JavaScript pur.");

cpSync(path.join(root, "apps", "server", "src", "db", "migrations"), path.join(out, "server", "migrations"), { recursive: true });
cpSync(web, path.join(out, "web"), { recursive: true });
cpSync(catalogues, path.join(out, "catalogues.db"));
console.log(`Prêt : ${out}`);
