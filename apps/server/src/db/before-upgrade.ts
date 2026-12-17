/**
 * Copie de la base avant une nouvelle version.
 *
 * Une nouvelle version peut modifier la base au démarrage (migrations). Avant
 * de l'ouvrir, on compare la version qui a écrit la base (fichier
 * version.txt du dossier de données) à celle qui démarre ; si elles
 * diffèrent, on copie la base dans `avant-mise-a-jour/`, en gardant les trois
 * dernières copies. Les médias ne sont pas copiés : les mises à jour n'y
 * touchent pas. Pour revenir en arrière, on remet une copie à la place de
 * stemma84.db, serveur arrêté (voir docs/installation.md).
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

export const COPIES_FOLDER = "avant-mise-a-jour";
const KEEP = 3;

/** Copie la base si elle a été écrite par une autre version. Retourne le chemin de la copie, ou null. */
export function copyBeforeUpgrade(dataDir: string, version: string, now = new Date()): string | null {
  const database = path.join(dataDir, "stemma84.db");
  const marker = path.join(dataDir, "version.txt");
  const previous = existsSync(marker) ? readFileSync(marker, "utf8").trim() : "";
  if (!existsSync(database) || previous === version) return null;

  const folder = path.join(dataDir, COPIES_FOLDER);
  mkdirSync(folder, { recursive: true });
  const stamp = now.toISOString().slice(0, 19).replace(/[:T]/g, "-");
  // La date en tête : l'ordre alphabétique est l'ordre chronologique.
  const name = `${stamp}_stemma84_${previous || "ancienne"}.db`;
  copyFileSync(database, path.join(folder, name));
  // Journal d'écriture SQLite, s'il reste après un arrêt brutal.
  if (existsSync(`${database}-wal`)) copyFileSync(`${database}-wal`, path.join(folder, `${name}-wal`));

  const copies = readdirSync(folder).filter((f) => f.endsWith(".db")).sort();
  for (const old of copies.slice(0, Math.max(0, copies.length - KEEP))) {
    rmSync(path.join(folder, old), { force: true });
    rmSync(path.join(folder, `${old}-wal`), { force: true });
  }
  return path.join(folder, name);
}

/** Note la version qui écrit désormais la base (après un démarrage réussi). */
export function rememberVersion(dataDir: string, version: string): void {
  writeFileSync(path.join(dataDir, "version.txt"), `${version}\n`);
}
