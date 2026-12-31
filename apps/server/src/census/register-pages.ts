/**
 * La page de registre de chaque fichier du dossier d'import (core/register-pages.ts),
 * d'après ce que l'arbre attend : les recensements proposés par l'IA et les sources sans
 * image ; et d'après les pages déjà rangées, qui donnent le décalage exact.
 */
import type { DatabaseSync } from "node:sqlite";
import { registerPages, type ImportCandidate, type RegisterAct, type StoredPage } from "@stemma84/core";

type Row = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v) : null);

export function withRegisterPages<F extends { path: string }>(db: DatabaseSync, files: F[]): (F & ImportCandidate)[] {
  if (files.length === 0) return [];
  const acts: RegisterAct[] = [];
  const stored: StoredPage[] = [];
  const departments = new Map((db.prepare("SELECT id, department_code FROM repositories").all() as Row[]).map((r) => [String(r.id), str(r.department_code)]));
  for (const p of db.prepare("SELECT body FROM proposals WHERE operation = 'enter_census' AND status IN ('pending', 'failed')").all() as Row[]) {
    let body: Row;
    try {
      body = JSON.parse(String(p.body)) as Row;
    } catch {
      continue;
    }
    const source = body.newSource as Row | null | undefined;
    if (!source || typeof source !== "object") continue;
    const created = source.newRepository as Row | null | undefined;
    const act = { callNumber: str(source.callNumber), department: departments.get(String(source.repositoryId)) ?? str(created?.departmentCode) };
    acts.push({ ...act, view: str(source.view) });
    if (Array.isArray(body.pages)) for (const page of body.pages as Row[]) acts.push({ ...act, view: str(page?.view) });
  }
  // Seules les cotes qui disent une pièce sont concernées.
  for (const s of db
    .prepare(
      `SELECT s.call_number, s.view, s.repository_id, m.original_name, m.view AS image_view, COUNT(m.id) OVER (PARTITION BY s.id) AS images
       FROM sources s LEFT JOIN media m ON m.source_id = s.id AND m.deleted_at IS NULL WHERE s.deleted_at IS NULL AND s.call_number LIKE '%/%'`,
    )
    .all() as Row[]) {
    const act = { callNumber: str(s.call_number), department: departments.get(String(s.repository_id)) ?? null };
    if (!s.original_name) {
      if (Number(s.images) === 0) acts.push({ ...act, view: str(s.view) });
      continue;
    }
    // Une seule image : c'est la vue de l'acte. La vue d'une image peut n'être que le numéro lu dans son nom.
    const fileName = String(s.original_name);
    const view = Number(s.images) === 1 ? (str(s.view) ?? str(s.image_view)) : str(s.image_view);
    if (view && (Number(s.images) === 1 || !new RegExp(`(?<!\\d)0*${Number.parseInt(view, 10)}(?!\\d)[^\\d]*$`).test(fileName.replace(/\.[^.]*$/, "")))) stored.push({ ...act, view, fileName });
  }
  const pages = new Map(registerPages(files.map((f) => f.path), acts, stored).map(({ path, ...page }) => [path, page]));
  return files.map((f) => ({ ...f, page: pages.get(f.path) ?? null }));
}
