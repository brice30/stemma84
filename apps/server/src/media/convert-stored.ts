/**
 * Au démarrage du serveur : convertit en JPEG les images TIFF et BMP déjà
 * rangées dans l'arbre (ajoutées avant que Stemma84 ne les convertisse au
 * classement, voir decode.ts). Sans effet une fois fait.
 *
 * Pour chaque fichier :
 *   1. ses pages sont converties en JPEG et écrites à côté de lui (même nom,
 *      extension .jpg ; les pages suivantes d'un TIFF de plusieurs pages, à la
 *      suite) ;
 *   2. dans une seule transaction, chaque image qui utilisait ce fichier pointe
 *      vers le JPEG (chemin, type, empreinte, taille) ; une page suivante devient
 *      une nouvelle image de la même source, juste après la première ; les
 *      annotations restent sur la première page ;
 *   3. l'ancien fichier est supprimé (il reste dans les sauvegardes faites
 *      avant). Le renommage qui suit au démarrage donne aux pages leur nom.
 * Un fichier manquant ou illisible est laissé tel quel, sans bloquer le reste.
 *
 * Pas dans l'application Windows : elle reçoit les images converties par la
 * synchronisation ; convertir des deux côtés créerait des pages en double.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import type { DatabaseSync } from "node:sqlite";
import { withUniqueSuffix } from "@stemma84/core";
import { insideFolder } from "../backup/service.ts";
import { beforeErase } from "../backup/set-aside.ts";
import { insertRow, transaction, updateRow } from "../tree/write.ts";
import { setImageOrder, sourceImages } from "../routes/media.ts";
import { CONVERTED_TYPES, toStorable } from "./decode.ts";

interface Row {
  id: string;
  path: string;
  mime_type: string;
  source_id: string | null;
  original_name: string;
  view: string | null;
  is_private: number;
}

export function convertStoredImages(db: DatabaseSync, mediaDir: string): { converted: number; failed: number } {
  const types = [...CONVERTED_TYPES];
  const rows = db
    .prepare(`SELECT id, path, mime_type, source_id, original_name, view, is_private FROM media WHERE deleted_at IS NULL AND mime_type IN (${types.map(() => "?").join(", ")})`)
    .all(...types) as unknown as Row[];
  const byPath = new Map<string, Row[]>();
  for (const r of rows) (byPath.get(r.path) ?? byPath.set(r.path, []).get(r.path)!).push(r);

  let converted = 0;
  let failed = 0;
  for (const [relative, users] of byPath) {
    let file: string;
    try {
      file = insideFolder(mediaDir, relative);
    } catch {
      failed++;
      continue;
    }
    if (!existsSync(file)) {
      failed++;
      continue;
    }
    let pages: ReturnType<typeof toStorable>;
    try {
      pages = toStorable(readFileSync(file), users[0]!.mime_type);
    } catch {
      failed++;
      continue;
    }
    if (pages.length === 0) continue;

    // 1. Les JPEG à côté de l'original.
    const stem = relative.replace(/\.[^./]+$/, "");
    const written: string[] = [];
    const taken = (p: string) => written.includes(p) || existsSync(insideFolder(mediaDir, p));
    for (const [i, page] of pages.entries()) {
      const target = withUniqueSuffix(i === 0 ? `${stem}.jpg` : `${stem}_p${i + 1}.jpg`, taken);
      writeFileSync(insideFolder(mediaDir, target), page.data, { flag: "wx" });
      written.push(target);
    }
    // 2. La base, d'un seul coup.
    try {
      transaction(db, () => {
        const facts = (i: number) => ({
          path: written[i]!,
          mime_type: "image/jpeg",
          sha256: createHash("sha256").update(pages[i]!.data).digest("hex"),
          size_bytes: pages[i]!.data.length,
        });
        for (const user of users) {
          updateRow(db, "media", user.id, facts(0));
          if (!user.source_id || pages.length === 1) continue;
          const added = pages.slice(1).map((_, k) =>
            insertRow(db, "media", { ...facts(k + 1), original_name: user.original_name, source_id: user.source_id, view: user.view, is_private: user.is_private, position: 0 }),
          );
          const order = sourceImages(db, user.source_id).map((i) => i.id).filter((id) => !added.includes(id));
          const at = order.indexOf(user.id) + 1;
          setImageOrder(db, user.source_id, [...order.slice(0, at), ...added, ...order.slice(at)]);
        }
      });
    } catch {
      for (const p of written) {
        try {
          unlinkSync(insideFolder(mediaDir, p));
        } catch {
          // Déjà absent.
        }
      }
      failed++;
      continue;
    }
    // 3. L'ancien fichier n'a plus d'image.
    try {
      beforeErase(mediaDir, file);
      unlinkSync(file);
    } catch {
      // Gardé : sans conséquence, plus rien ne pointe vers lui.
    }
    converted++;
  }
  return { converted, failed };
}

/** Pour les journaux du serveur. */
export const convertedSummary = (r: { converted: number; failed: number }) =>
  `${r.converted} image(s) TIFF ou BMP converties en JPEG${r.failed ? `, ${r.failed} laissée(s) telle(s) quelle(s) (fichier manquant ou illisible)` : ""}`;
