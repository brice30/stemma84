/**
 * Downloads the public reference files and builds catalogues/catalogues.db.
 *
 *   npm run catalogues -w @stemma84/server            (download if needed, then build)
 *   npm run catalogues -w @stemma84/server -- --refresh   (download again)
 *
 * Downloads are kept in catalogues/.cache (not committed). The resulting
 * database is not committed either: the Docker image builds it, and a
 * developer runs this script once. See docs/catalogues.md.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SOURCES, buildCatalogues, readZip } from "../src/catalogues/build.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "catalogues");
const cache = join(root, ".cache");
const outFile = process.env.STEMMA_CATALOGUES ?? join(root, "catalogues.db");
const refresh = process.argv.includes("--refresh");

async function download(key: keyof typeof SOURCES): Promise<Buffer> {
  const { url } = SOURCES[key];
  const file = join(cache, url.split("/").pop()!);
  if (refresh || !existsSync(file)) {
    console.log(`Downloading ${url}`);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
    writeFileSync(file, Buffer.from(await response.arrayBuffer()));
  }
  return readFileSync(file);
}

mkdirSync(cache, { recursive: true });
const [cog, givenNames, postalCodes] = await Promise.all([
  download("cog"),
  download("givenNames"),
  download("postalCodes"),
]);
rmSync(outFile, { force: true });
mkdirSync(dirname(outFile), { recursive: true });
const report = buildCatalogues(outFile, {
  cog: readZip(cog),
  givenNames: readZip(givenNames),
  postalCodes: postalCodes.toString("utf8"),
  occupations: readFileSync(join(root, "metiers.txt"), "utf8"),
});
console.log(`Built ${outFile}`, report);
