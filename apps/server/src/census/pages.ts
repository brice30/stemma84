/**
 * Les pages d'un foyer de recensement proposé par l'IA. Un ménage commence souvent en
 * bas d'une page et finit en haut de la suivante : l'IA dit lesquelles (champ « pages »
 * de enter_census, dans l'ordre), et chacune est cherchée ici, du plus sûr au moins sûr :
 *
 *   1. l'image désignée (mediaId), ou le fichier désigné du dossier d'import (file) ;
 *   2. une image de l'acte déjà dans l'arbre, de la même vue, sinon sans vue connue ;
 *   3. la même page, apportée par un autre foyer ;
 *   4. un fichier du dossier d'import de la même cote et de la même vue ;
 *   5. son adresse directe (url), à télécharger quand l'utilisateur le demande.
 *
 * Sinon elle manque, et l'écran le dit. Rien n'est rangé avant l'enregistrement.
 */
import type { DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";
import path from "node:path";
import { compactCallNumber, fold, MAX_ACT_PAGES, suggestImportFiles, UNSURE_REASONS, viewFromFileName, viewNumbers, type ImportCandidate } from "@stemma84/core";
import { withRegisterPages } from "./register-pages.ts";
import { imageUrl } from "../media/remote-image.ts";
import { Invalid, text, type Body } from "../routes/edit.ts";
import { sourceImages } from "../routes/media.ts";
import { cleanImportPath, importPath, listImportFiles } from "../routes/media-import.ts";

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));

export interface ProposedPage {
  view: string | null;
  mediaId: string | null;
  file: string | null;
  url: string | null;
}
/** Les pages que l'IA déclare, relues ; vide si elle n'en dit rien. `db` : vérifie aussi que l'image désignée existe (elle a pu être supprimée depuis). */
export function proposedPages(body: Body, db?: DatabaseSync): ProposedPage[] {
  if (body.pages === undefined || body.pages === null) return [];
  if (!Array.isArray(body.pages) || body.pages.length === 0 || body.pages.length > MAX_ACT_PAGES) throw new Invalid("census_pages");
  const pages = (body.pages as Body[]).map((p): ProposedPage => {
    if (!p || typeof p !== "object" || Object.keys(p).some((k) => !["view", "mediaId", "file", "url"].includes(k))) throw new Invalid("census_pages");
    const view = text(typeof p.view === "number" ? String(p.view) : p.view, 100);
    const [mediaId, file, url] = [text(p.mediaId, 100), text(p.file, 500), text(p.url, 2000)];
    if (!view && !mediaId && !file && !url) throw new Invalid("census_pages");
    if (mediaId && db && !db.prepare("SELECT 1 FROM media WHERE id = ? AND source_id IS NOT NULL AND deleted_at IS NULL").get(mediaId)) throw new Invalid("image_not_found");
    return { view, mediaId, file: file && cleanImportPath(file), url: url && imageUrl(url).href };
  });
  // Deux fois la même page : l'IA s'est trompée, autant le lui dire.
  const said = pages.map((p) => p.mediaId ?? p.file ?? p.url ?? `vue ${p.view}`);
  if (new Set(said).size !== said.length) throw new Invalid("census_pages");
  return pages;
}

const yearOf = (date: unknown) => /\d{4}/.exec(String(date ?? ""))?.[0] ?? null;

interface TreeImage {
  id: string;
  sha256: string;
  fileName: string;
  mimeType: string;
  view: string | null;
  title: string | null;
}
interface Register {
  repositoryId: string | null;
  callNumber: string | null;
  view: string | null;
}
/**
 * La page de la liste, quand un autre foyer l'a déjà apportée dans l'arbre : même dépôt,
 * même cote, même vue. Une cote couvre souvent plusieurs années et plusieurs communes,
 * dont les vues recommencent à 1 : l'année doit être la même, et la commune aussi.
 */
function pageInTree(db: DatabaseSync, body: Body, { repositoryId, callNumber, view }: Register): TreeImage[] {
  const call = compactCallNumber(callNumber);
  const views = viewNumbers(view);
  const year = yearOf(body.date);
  if (!call || !views.size || !year) return [];
  const placeId = text(body.placeId, 100);
  const name = placeId ? (db.prepare("SELECT name FROM places WHERE id = ?").get(placeId)?.name as string | undefined) : text(body.placeName, 200);
  const places = db.prepare(
    `SELECT p.name FROM citations c JOIN events e ON e.id = c.event_id AND e.type = 'CENS' AND e.deleted_at IS NULL JOIN places p ON p.id = e.place_id
     WHERE c.source_id = ?1 AND c.deleted_at IS NULL
     UNION SELECT p.name FROM census_households h JOIN places p ON p.id = h.place_id WHERE h.source_id = ?1 AND h.deleted_at IS NULL`,
  );
  const rows = db
    .prepare(
      `SELECT m.id, m.sha256, m.path, m.original_name, m.mime_type, COALESCE(m.view, s.view) AS view, s.id AS source_id, s.title, s.call_number, s.repository_id, s.document_date_gedcom
       FROM media m JOIN sources s ON s.id = m.source_id AND s.deleted_at IS NULL
       WHERE m.deleted_at IS NULL AND s.kind = 'census' AND s.call_number IS NOT NULL ORDER BY s.title, m.position`,
    )
    .all() as Row[];
  const seen = new Set<string>();
  return rows
    .filter((r) => {
      if (compactCallNumber(String(r.call_number)) !== call || yearOf(r.document_date_gedcom) !== year) return false;
      if (repositoryId && r.repository_id && r.repository_id !== repositoryId) return false;
      if (![...viewNumbers(str(r.view) ?? viewFromFileName(String(r.original_name ?? "")))].some((v) => views.has(v))) return false;
      const known = places.all(String(r.source_id)) as { name: string }[];
      if (name && known.length && !known.some((p) => fold(p.name) === fold(name))) return false;
      // La même page rangée avec plusieurs foyers : une fois suffit.
      return !seen.has(String(r.sha256)) && Boolean(seen.add(String(r.sha256)));
    })
    .slice(0, 6)
    .map((r) => ({ id: String(r.id), sha256: String(r.sha256), fileName: path.basename(String(r.path)), mimeType: String(r.mime_type), view: str(r.view), title: String(r.title) }));
}

/** Une page telle que l'écran de saisie l'ouvre. */
export type FoundPage = { view: string | null; /** Rangée avec le foyer, sauf si l'utilisateur l'écarte. */ kept: boolean } & (
  | { state: "own" | "tree"; id: string; fileName: string; mimeType: string; title: string | null }
  | { state: "import"; path: string }
  | { state: "missing"; url: string | null }
);

export function resolvePages(db: DatabaseSync, importDir: string, body: Body): FoundPage[] {
  const declared = proposedPages(body);
  const sourceId = text(body.sourceId, 100);
  // Un autre foyer de la même page aura sa propre source : les images y sont copiées.
  const state = body.otherHousehold === true ? ("tree" as const) : ("own" as const);
  const source = sourceId ? (db.prepare("SELECT title, repository_id, call_number, view FROM sources WHERE id = ?").get(sourceId) as Row | undefined) : undefined;
  const given = (body.newSource ?? {}) as Body;
  const register = { repositoryId: source ? str(source.repository_id) : text(given.repositoryId, 100), callNumber: source ? str(source.call_number) : text(given.callNumber, 200) };
  const newRepository = (given.newRepository ?? {}) as Body;
  const department = register.repositoryId ? str(db.prepare("SELECT department_code FROM repositories WHERE id = ?").get(register.repositoryId)?.department_code) : text(newRepository.departmentCode, 10);
  const images = sourceId ? sourceImages(db, sourceId) : [];
  const image = db.prepare("SELECT m.id, m.sha256, m.path, m.mime_type, m.view, s.title FROM media m JOIN sources s ON s.id = m.source_id WHERE m.id = ? AND m.deleted_at IS NULL");
  const read = (id: string): TreeImage | null => {
    const m = image.get(id) as Row | undefined;
    return m ? { id, sha256: String(m.sha256), fileName: path.basename(String(m.path)), mimeType: String(m.mime_type), view: str(m.view), title: str(m.title) } : null;
  };
  // Seule image de l'acte : c'est la vue que dit la source.
  const own = images.map((i) => ({ ...read(i.id)!, view: i.view ?? viewFromFileName(i.originalName ?? "") ?? (images.length === 1 ? str(source?.view) : null) }));
  const shown = (m: TreeImage, as: "own" | "tree", kept = true): FoundPage => ({ state: as, id: m.id, fileName: m.fileName, mimeType: m.mimeType, title: m.title, view: m.view, kept });

  if (declared.length === 0) {
    if (sourceId) return own.map((m, i) => shown(m, state, state === "own" || i === own.length - 1));
    // Une source « vues 12-13 » : la première image trouvée pour chaque vue.
    const view = text(given.view, 100);
    const found = pageInTree(db, body, { ...register, view });
    const kept = new Set<string>();
    for (const v of viewNumbers(view)) {
      const m = found.find((x) => viewNumbers(x.view).has(v));
      if (m) kept.add(m.id);
    }
    return found.map((m, i) => shown(m, "tree", kept.size ? kept.has(m.id) : i === 0));
  }

  const used = new Set<string>();
  /** Vues des doubles pages déjà prises : une seule image montre alors deux des pages déclarées. */
  const covered = new Set<number>();
  const take = (m: TreeImage | null | undefined, view: string | null): FoundPage | null => {
    if (!m || used.has(m.sha256)) return null;
    used.add(m.sha256);
    const views = viewNumbers(m.view);
    if (views.size > 1) for (const v of views) covered.add(v);
    const mine = own.some((o) => o.id === m.id);
    return { ...shown(m, mine ? state : "tree"), view: m.view ?? view };
  };
  let folder: ImportCandidate[] | null = null;
  const waiting = (view: string | null, url: string | null) => {
    folder ??= withRegisterPages(db, listImportFiles(importDir).filter((f) => f.size > 0));
    return suggestImportFiles(folder.filter((f) => !used.has(f.path)), { callNumber: register.callNumber, view, url, date: str(body.date), department, census: true }).find((s) => !UNSURE_REASONS.includes(s.reason))?.path;
  };
  const inFolder = (file: string | null | undefined, view: string | null): FoundPage | null => {
    if (!file || used.has(file) || !existsSync(importPath(importDir, file))) return null;
    used.add(file);
    return { state: "import", path: file, view, kept: true };
  };
  const pages: FoundPage[] = [];
  for (const { view, mediaId, file, url } of declared) {
    const views = viewNumbers(view);
    if (!mediaId && !file && views.size && [...views].every((v) => covered.has(v))) continue;
    const same = own.find((m) => !used.has(m.sha256) && [...viewNumbers(m.view)].some((v) => views.has(v)));
    pages.push(
      take(mediaId ? read(mediaId) : null, view) ??
        inFolder(file, view) ??
        take(same ?? own.find((m) => !used.has(m.sha256) && !m.view), view) ??
        take(pageInTree(db, body, { ...register, view }).find((m) => !used.has(m.sha256)), view) ??
        inFolder(waiting(view, url), view) ?? { state: "missing", url, view, kept: true },
    );
  }
  // Les autres images de l'acte restent les siennes.
  return [...pages, ...own.filter((m) => !used.has(m.sha256)).map((m) => shown(m, state, state === "own"))];
}
