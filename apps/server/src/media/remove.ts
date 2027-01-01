/**
 * Suppression d'images : la fiche de l'image dans l'arbre et, si on le demande,
 * le fichier lui-même. La fiche se retrouve par l'historique ; un fichier effacé
 * ne se retrouve que dans une sauvegarde.
 */
import type { DatabaseSync } from "node:sqlite";
import { existsSync, readdirSync, rmdirSync, rmSync, statSync } from "node:fs";
import path from "node:path";
import { insideFolder } from "../backup/service.ts";
import { beforeErase } from "../backup/set-aside.ts";
import { deleteRow, updateRow } from "../tree/write.ts";

/** Retire des images de l'arbre, là où elles servent aussi ; renvoie les chemins de leurs fichiers. */
export function removeMedia(db: DatabaseSync, ids: string[]): string[] {
  const paths: string[] = [];
  for (const id of new Set(ids)) {
    const row = db.prepare("SELECT path FROM media WHERE id = ? AND deleted_at IS NULL").get(id);
    if (!row) continue;
    for (const p of db.prepare("SELECT id FROM persons WHERE portrait_media_id = ? AND deleted_at IS NULL").all(id)) updateRow(db, "persons", String(p.id), { portrait_media_id: null });
    for (const l of db.prepare("SELECT id FROM media_links WHERE media_id = ? AND deleted_at IS NULL").all(id)) deleteRow(db, "media_links", String(l.id));
    deleteRow(db, "media", id);
    paths.push(String(row.path));
  }
  return paths;
}

const inUse = (db: DatabaseSync, relative: string) => Boolean(db.prepare("SELECT 1 FROM media WHERE path = ? AND deleted_at IS NULL").get(relative));

/** Efface des fichiers dont plus aucune image de l'arbre ne se sert ; renvoie le nombre de fichiers effacés. */
export function eraseFiles(db: DatabaseSync, mediaDir: string, paths: string[]): number {
  let erased = 0;
  for (const relative of new Set(paths)) {
    if (inUse(db, relative)) continue;
    try {
      const file = insideFolder(mediaDir, relative);
      if (!existsSync(file) || !statSync(file).isFile()) continue;
      beforeErase(mediaDir, file);
      rmSync(file);
      erased++;
      // Un dossier devenu vide ne sert plus à rien.
      const folder = path.dirname(file);
      if (path.resolve(folder) !== path.resolve(mediaDir) && readdirSync(folder).length === 0) rmdirSync(folder);
    } catch {
      // Chemin refusé ou fichier occupé : il reste, et l'écran Ménage le montrera.
    }
  }
  return erased;
}

export interface LooseFile {
  path: string;
  size: number;
}
/** Fichiers du dossier des médias qui n'appartiennent à aucune image de l'arbre (dossiers cachés et vignettes Synology écartés). */
export function looseFiles(db: DatabaseSync, mediaDir: string): LooseFile[] {
  if (!existsSync(mediaDir)) return [];
  const known = new Set((db.prepare("SELECT path FROM media WHERE deleted_at IS NULL").all() as { path: string }[]).map((r) => r.path.normalize("NFC")));
  const out: LooseFile[] = [];
  const walk = (folder: string, prefix: string) => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      if (/^[.@#]/.test(entry.name) || entry.name === "Thumbs.db") continue;
      const relative = prefix + entry.name;
      if (entry.isDirectory()) walk(path.join(folder, entry.name), `${relative}/`);
      else if (entry.isFile() && !known.has(relative.normalize("NFC"))) out.push({ path: relative, size: statSync(path.join(folder, entry.name)).size });
    }
  };
  walk(mediaDir, "");
  return out;
}
