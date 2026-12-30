/**
 * Sources, repositories (archives) and citations.
 *
 *   GET    /api/sources                list, with repository, number of citations and of images,
 *                                      and whether it has a transcription or notes
 *   GET    /api/sources/:id            one source, with what cites it
 *   GET    /api/sources/:id/named      personnes de l'arbre que la transcription semble nommer
 *   POST   /api/sources                new source -> {id}            (editors)
 *   PATCH  /api/sources/:id                                          (editors)
 *   DELETE /api/sources/:id            with its citations           (editors)
 *   (images of a source: see routes/media.ts)
 *   GET    /api/repositories           with the number of sources of each
 *   POST   /api/repositories           new repository -> {id}        (editors) ; un dépôt du même
 *                                      nom (et du même département) existe déjà : son id, sans doublon
 *   PATCH  /api/repositories/:id       name, kind, departmentCode, website, email (editors)
 *   DELETE /api/repositories/:id       seulement s'il n'a plus de source (editors)
 *   POST   /api/repositories/:id/merge {into} ses sources passent dans l'autre dépôt, puis il est
 *                                      supprimé (deux fiches pour les mêmes archives) (editors)
 *
 * Une source peut aussi désigner un dépôt pas encore créé : newRepository
 * {name, kind, departmentCode} dans POST /api/sources, PATCH /api/sources/:id
 * ou newSource de POST /api/citations. Le dépôt est créé avec la source, ou
 * repris s'il existe déjà (même nom, même département) : une proposition de
 * l'IA peut ainsi nommer un dépôt que l'arbre n'a pas encore.
 *   POST   /api/citations              cites a source, existing {sourceId} or
 *                                      new {newSource}, on an event, a person or
 *                                      a couple -> {id, sourceId}   (editors)
 *   PATCH  /api/citations/:id          quality, evidence, note       (editors)
 *   DELETE /api/citations/:id                                        (editors)
 */
import type { FastifyPluginAsync } from "fastify";
import type { DatabaseSync } from "node:sqlite";
import { dateSortKey, EVIDENCE_KINDS, fold, imageOrderIssue, longDate, parseDateInput, PRESS_GENRES, repositoryCode, SOURCE_KINDS, type Preferences } from "@stemma84/core";
import type { Store } from "../db/store.ts";
import { searchTexts } from "../sources/text-search.ts";
import { deleteRow, exists, insertRow, updateRow, type Values } from "../tree/write.ts";
import { treeSeenBy } from "../auth/guard.ts";
import { edit, has, Invalid, text, type Body } from "./edit.ts";
import { recentSince } from "../persons/tree-figures.ts";
import { duplicateRefusal, originOf } from "../sources/duplicates.ts";
import { mentionsOfSource, namedInTranscription } from "../persons/mentions.ts";
import { deedOf, deleteDeed } from "../deeds/deeds.ts";
import { actType, standardTitleOf } from "../sources/titles.ts";
import { pageSuggestions, samePage, sourceImages } from "./media.ts";

const NATURES = ["original", "copy", "index", "transcription", "other"];
const REPOSITORY_KINDS = ["AD", "AM", "AN", "SHD", "press", "private", "online", "other"];

const level = (v: unknown): number => {
  if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > 3) throw new Invalid();
  return v;
};
const oneOf = (v: unknown, list: readonly string[]): string => {
  if (typeof v !== "string" || !list.includes(v)) throw new Invalid();
  return v;
};

/** Champs d'un dépôt d'archives, tels que tapés ; `creating` : le nom est obligatoire. */
function repositoryValues(body: Body, creating: boolean): Values {
  const v: Values = {};
  if (creating || has(body, "name")) {
    const name = text(body.name, 300);
    if (!name) throw new Invalid("name_required");
    v.name = name;
  }
  if (has(body, "kind")) v.kind = oneOf(body.kind, REPOSITORY_KINDS);
  else if (creating) v.kind = "other";
  if (has(body, "departmentCode")) {
    const code = text(body.departmentCode, 3);
    if (code && !/^(\d{2}|2[AB]|97\d)$/i.test(code)) throw new Invalid("bad_department");
    v.department_code = code ? code.toUpperCase() : null;
  }
  if (has(body, "website")) {
    const website = text(body.website, 2000);
    if (website && !/^https?:\/\//i.test(website)) throw new Invalid("bad_url");
    v.website = website;
  }
  if (has(body, "email")) {
    const email = text(body.email, 300);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Invalid("bad_email");
    v.email = email;
  }
  return v;
}

/**
 * Le dépôt de ce nom (et de ce département, quand il est donné), ou un
 * nouveau dépôt : jamais deux fiches pour les mêmes archives.
 */
export function findOrCreateRepository(db: DatabaseSync, body: Body): string {
  const v = repositoryValues(body, true);
  const same = (db.prepare("SELECT id, name, department_code FROM repositories WHERE deleted_at IS NULL").all() as Record<string, string | null>[]).find(
    (r) => fold(r.name ?? "").trim() === fold(String(v.name)).trim() && (!v.department_code || !r.department_code || r.department_code === v.department_code),
  );
  return same ? same.id! : insertRow(db, "repositories", v);
}

function sourceValues(db: DatabaseSync, body: Body, prefs: Preferences): Values {
  const v: Values = {};
  // Un dépôt nommé mais pas encore dans l'arbre : créé avec la source (voir l'en-tête).
  if (!has(body, "repositoryId") || !body.repositoryId) {
    const fresh = body.newRepository;
    if (fresh && typeof fresh === "object" && !Array.isArray(fresh) && (fresh as Body).name) v.repository_id = findOrCreateRepository(db, fresh as Body);
  }
  if (has(body, "title")) {
    const title = text(body.title, 300);
    if (!title) throw new Invalid("title_required");
    v.title = title;
  }
  if (has(body, "kind")) v.kind = oneOf(body.kind, SOURCE_KINDS);
  // Titre automatique (recalculé, voir sources/titles.ts) ou forcé à la main.
  if (has(body, "titleAuto")) {
    if (typeof body.titleAuto !== "boolean") throw new Invalid();
    v.title_auto = body.titleAuto ? 1 : 0;
  }
  if (has(body, "repositoryId")) {
    const id = text(body.repositoryId, 100);
    if (id && !exists(db, "repositories", id)) throw new Invalid("not_found");
    v.repository_id = id;
  }
  for (const [key, column, max] of [
    ["callNumber", "call_number", 100],
    ["view", "view", 100],
    ["recordNumber", "record_number", 100],
    ["url", "url", 2000],
    ["transcription", "transcription", 100000],
    ["document", "document", 300],
    ["author", "author", 300],
    ["classification", "classification", 200],
    ["notes", "notes", 20000],
    ["page", "page", 50],
    ["pressColumn", "press_column", 50],
  ] as const) {
    if (has(body, key)) v[column] = text(body[key], max);
  }
  if (has(body, "articleGenre")) v.article_genre = body.articleGenre === null || body.articleGenre === "" ? null : oneOf(body.articleGenre, PRESS_GENRES);
  if (has(body, "url") && v.url && !/^https?:\/\//i.test(String(v.url))) throw new Invalid("bad_url");
  if (has(body, "documentDate")) {
    const gedcom = parseDateInput(text(body.documentDate, 100) ?? "", prefs.entry.dateOrder);
    if (gedcom === null) throw new Invalid("date_unreadable");
    v.document_date_gedcom = gedcom || null;
    v.document_date_sort = gedcom ? dateSortKey(gedcom) : null;
  }
  if (has(body, "certainty")) v.certainty = level(body.certainty);
  if (has(body, "nature")) v.nature = oneOf(body.nature, NATURES);
  if (has(body, "isPrivate")) {
    if (typeof body.isPrivate !== "boolean") throw new Invalid();
    v.is_private = body.isPrivate ? 1 : 0;
  }
  return v;
}

export function createSource(db: DatabaseSync, body: Body, prefs: Preferences): string {
  const v = sourceValues(db, body, prefs);
  if (!v.title) throw new Invalid("title_required");
  return insertRow(db, "sources", v);
}

function citationValues(body: Body): Values {
  const v: Values = {};
  if (has(body, "quality")) v.quality = level(body.quality);
  if (has(body, "evidence")) v.evidence = oneOf(body.evidence, EVIDENCE_KINDS);
  if (has(body, "note")) v.note = text(body.note, 4000);
  return v;
}

/** Name of a person for the "cited by" list: "Jean Pierre DUPONT". */
function personName(db: DatabaseSync, id: string | null): string {
  if (!id) return "";
  const n = db.prepare("SELECT given, surname FROM person_names WHERE person_id = ? AND position = 0 AND deleted_at IS NULL").get(id);
  return n ? `${n.given} ${n.surname}`.trim() : "";
}

/** Le ménage saisi d'après une source part avec elle ; les événements des fiches restent. */
function deleteHousehold(db: DatabaseSync, id: string): void {
  for (const l of db.prepare("SELECT id FROM census_lines WHERE household_id = ? AND deleted_at IS NULL").all(id)) deleteRow(db, "census_lines", String(l.id));
  for (const h of db.prepare("SELECT id FROM census_households WHERE previous_id = ? AND deleted_at IS NULL").all(id)) updateRow(db, "census_households", String(h.id), { previous_id: null });
  deleteRow(db, "census_households", id);
}

export function deleteSource(db: DatabaseSync, id: string): boolean {
  if (!exists(db, "sources", id)) return false;
  for (const c of db.prepare("SELECT id FROM citations WHERE source_id = ? AND deleted_at IS NULL").all(id)) deleteRow(db, "citations", String(c.id));
  for (const m of db.prepare("SELECT id FROM media WHERE source_id = ? AND deleted_at IS NULL").all(id)) updateRow(db, "media", String(m.id), { source_id: null });
  for (const h of db.prepare("SELECT id FROM census_households WHERE source_id = ? AND deleted_at IS NULL").all(id)) deleteHousehold(db, String(h.id));
  deleteDeed(db, id);
  return deleteRow(db, "sources", id);
}

type WithId = { Params: { id: string } };

export const sourceRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    app.get("/", async () =>
      (
        store.db
          .prepare(
            `SELECT s.id, s.title, s.kind, s.call_number, s.is_private, (s.created_at >= ?) AS recent, r.name AS repository, r.kind AS repository_kind, r.department_code,
                    (SELECT COUNT(*) FROM citations c WHERE c.source_id = s.id AND c.deleted_at IS NULL) AS citations,
                    (SELECT COUNT(*) FROM media m WHERE m.source_id = s.id AND m.deleted_at IS NULL) AS images,
                    (s.transcription IS NOT NULL AND trim(s.transcription) <> '') AS has_transcription,
                    (s.notes IS NOT NULL AND trim(s.notes) <> '') AS has_notes
             FROM sources s LEFT JOIN repositories r ON r.id = s.repository_id
             WHERE s.deleted_at IS NULL ORDER BY s.title COLLATE NOCASE`,
          )
          .all(recentSince()) as Record<string, string | number | null>[]
      ).map((s) => ({
        id: String(s.id),
        title: String(s.title),
        kind: String(s.kind),
        actType: actType(store.db, String(s.id), String(s.kind)),
        callNumber: s.call_number === null ? null : String(s.call_number),
        repository: s.repository === null ? null : String(s.repository),
        repositoryCode: repositoryCode(s.repository_kind ? { name: String(s.repository), kind: s.repository_kind as never, departmentCode: (s.department_code as string) ?? undefined } : null),
        citations: Number(s.citations),
        images: Number(s.images),
        hasTranscription: s.has_transcription === 1,
        hasNotes: s.has_notes === 1,
        isPrivate: s.is_private === 1,
        recent: s.recent === 1,
      })),
    );

    app.get<{ Querystring: { q?: string; near?: string } }>("/search", async (request) => searchTexts(store.db, String(request.query.q ?? ""), request.query.near === "1"));

    app.get<WithId>("/:id", async (request, reply) => {
      const db = store.db;
      const s = db.prepare("SELECT * FROM sources WHERE id = ? AND deleted_at IS NULL").get(request.params.id);
      if (!s) return reply.code(404).send({ error: "not_found" });
      const str = (v: unknown) => (v === null || v === undefined ? null : String(v));
      const citations = (db.prepare("SELECT * FROM citations WHERE source_id = ? AND deleted_at IS NULL ORDER BY created_at, rowid").all(request.params.id) as Record<string, unknown>[]).map((c) => {
        // What is cited, and whose record to open.
        let event: Record<string, unknown> | undefined;
        if (c.event_id) event = db.prepare("SELECT type, label, date_gedcom, person_id, family_id FROM events WHERE id = ?").get(String(c.event_id)) as Record<string, unknown> | undefined;
        const familyId = str(event?.family_id ?? c.family_id);
        const family = familyId ? db.prepare("SELECT partner1_id, partner2_id FROM families WHERE id = ?").get(familyId) : undefined;
        const people = (familyId ? [str(family?.partner1_id), str(family?.partner2_id)] : [str(event?.person_id ?? c.person_id)]).filter((p): p is string => p !== null);
        return {
          id: String(c.id),
          quality: Number(c.quality),
          evidence: String(c.evidence),
          note: str(c.note),
          eventId: str(c.event_id),
          eventType: str(event?.type),
          eventLabel: str(event?.label),
          eventDate: longDate(str(event?.date_gedcom)),
          people: people.map((id) => ({ id, name: personName(db, id) })),
        };
      });
      return {
        id: String(s.id),
        kind: String(s.kind),
        title: String(s.title),
        titleAuto: s.title_auto === 1,
        titleOriginal: str(s.title_original),
        // Titre que donnerait la règle, pour l'afficher avant de revenir au titre automatique.
        standardTitle: standardTitleOf(db, String(s.id)),
        repositoryId: str(s.repository_id),
        repository: s.repository_id ? str(db.prepare("SELECT name FROM repositories WHERE id = ?").get(String(s.repository_id))?.name) : null,
        repositoryEmail: s.repository_id ? str(db.prepare("SELECT email FROM repositories WHERE id = ?").get(String(s.repository_id))?.email) : null,
        callNumber: str(s.call_number),
        view: str(s.view),
        recordNumber: str(s.record_number),
        documentDate: str(s.document_date_gedcom),
        documentDateText: longDate(str(s.document_date_gedcom)),
        url: str(s.url),
        transcription: str(s.transcription),
        certainty: Number(s.certainty),
        nature: String(s.nature),
        document: str(s.document),
        author: str(s.author),
        classification: str(s.classification),
        page: str(s.page),
        pressColumn: str(s.press_column),
        articleGenre: str(s.article_genre),
        isPrivate: s.is_private === 1,
        notes: str(s.notes),
        createdAt: String(s.created_at),
        // D'où elle vient, quand l'historique le dit : utile pour savoir laquelle de deux sources est le doublon.
        origin: originOf(db, String(s.id)),
        citations,
        // Personnes reliées à l'acte sans en être le sujet : témoins, parrains, déclarants…
        mentions: mentionsOfSource(db, request.params.id),
        // Acte notarié ou succession : ce qu'il dit, détaillé (écriture : routes/deeds.ts).
        deed: deedOf(db, request.params.id),
        // Images (ou PDF) de l'acte, dans leur ordre (recto puis verso, vues successives).
        images: (() => {
          const others = samePage(db, request.params.id);
          return sourceImages(db, request.params.id).map((m) => ({
            id: m.id,
            fileName: m.path.split("/").pop()!,
            originalName: m.originalName,
            mimeType: m.mimeType,
            view: m.view,
            // Les autres actes de la même page (le même fichier rangé dans d'autres sources).
            otherActs: others.get(m.id) ?? [],
          }));
        })(),
        // Pages déjà dans l'arbre pour la même cote et la même vue, à reprendre pour cet acte.
        pageSuggestions: pageSuggestions(db, request.params.id),
        // Ordre attendu d'après les noms de fichier quand il diffère de l'ordre actuel (sinon null).
        imageOrder: imageOrderIssue(sourceImages(db, request.params.id)),
      };
    });

    app.get<WithId>("/:id/named", async (request, reply) =>
      exists(store.db, "sources", request.params.id) ? namedInTranscription(store.db, request.params.id) : reply.code(404).send({ error: "not_found" }),
    );

    app.post("/", async (request, reply) => edit(store, request, reply, (db, body, prefs) => ({ id: createSource(db, body, prefs) })));
    app.patch<WithId>("/:id", async (request, reply) =>
      edit(store, request, reply, (db, body, prefs) => {
        // Un compte limité renvoie le titre qu'il voit, parfois sans un nom caché : celui de l'arbre ne change pas.
        const seen = request.user?.branch ? treeSeenBy(request, store).prepare("SELECT title FROM sources WHERE id = ?").get(request.params.id) : undefined;
        const values = sourceValues(db, body, prefs);
        if (seen && values.title === seen.title) delete values.title;
        return updateRow(db, "sources", request.params.id, values) && { ok: true };
      }),
    );
    // Supprime un acte en double, seulement s'il est vide (opération MCP delete_source) : { keepSourceId }.
    app.post<WithId>("/:id/delete-duplicate", async (request, reply) =>
      edit(store, request, reply, (db, body) => {
        const refusal = duplicateRefusal(db, request.params.id, body.keepSourceId);
        if (refusal) throw new Invalid(refusal.error);
        return deleteSource(db, request.params.id) && { ok: true };
      }),
    );
    app.delete<WithId>("/:id", async (request, reply) => edit(store, request, reply, (db) => deleteSource(db, request.params.id) && { ok: true }));
  };

export const repositoryRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    app.get("/", async () =>
      (
        store.db
          .prepare(
            `SELECT r.id, r.name, r.kind, r.department_code, r.website, r.email,
                    (SELECT COUNT(*) FROM sources s WHERE s.repository_id = r.id AND s.deleted_at IS NULL) AS sources
             FROM repositories r WHERE r.deleted_at IS NULL ORDER BY r.name COLLATE NOCASE`,
          )
          .all() as Record<string, string | null>[]
      ).map((r) => ({
        id: r.id!,
        name: r.name!,
        kind: r.kind!,
        departmentCode: r.department_code,
        website: r.website,
        email: r.email,
        sources: Number(r.sources),
        code: repositoryCode({ name: r.name!, kind: r.kind as never, departmentCode: r.department_code ?? undefined }),
      })),
    );
    app.post("/", async (request, reply) => edit(store, request, reply, (db, body) => ({ id: findOrCreateRepository(db, body) })));
    app.patch<WithId>("/:id", async (request, reply) =>
      edit(store, request, reply, (db, body) => {
        const values = repositoryValues(body, false);
        if (!updateRow(db, "repositories", request.params.id, values)) return false;
        return { ok: true };
      }),
    );
    app.delete<WithId>("/:id", async (request, reply) =>
      edit(store, request, reply, (db) => {
        if (!exists(db, "repositories", request.params.id)) return false;
        if (db.prepare("SELECT 1 FROM sources WHERE repository_id = ? AND deleted_at IS NULL LIMIT 1").get(request.params.id)) throw new Invalid("repository_used");
        return deleteRow(db, "repositories", request.params.id) && { ok: true };
      }),
    );
    app.post<WithId>("/:id/merge", async (request, reply) =>
      edit(store, request, reply, (db, body) => {
        const into = text(body.into, 100);
        if (!into || into === request.params.id || !exists(db, "repositories", into)) throw new Invalid("not_found");
        if (!exists(db, "repositories", request.params.id)) return false;
        const moved = db.prepare("SELECT id FROM sources WHERE repository_id = ? AND deleted_at IS NULL").all(request.params.id) as { id: string }[];
        for (const s of moved) updateRow(db, "sources", s.id, { repository_id: into });
        for (const r of db.prepare("SELECT id FROM research_tasks WHERE repository_id = ? AND deleted_at IS NULL").all(request.params.id) as { id: string }[]) {
          updateRow(db, "research_tasks", r.id, { repository_id: into });
        }
        deleteRow(db, "repositories", request.params.id);
        return { ok: true, moved: moved.length };
      }),
    );
  };

export const citationRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    app.post("/", async (request, reply) =>
      edit(store, request, reply, (db, body, prefs) => {
        const target: Values = { event_id: text(body.eventId, 100), person_id: text(body.personId, 100), family_id: text(body.familyId, 100) };
        const given = Object.entries(target).filter(([, v]) => v !== null);
        if (given.length !== 1) throw new Invalid();
        const [column, id] = given[0]!;
        if (!exists(db, column === "event_id" ? "events" : column === "person_id" ? "persons" : "families", String(id))) throw new Invalid("not_found");

        let sourceId = text(body.sourceId, 100);
        if (sourceId) {
          if (!exists(db, "sources", sourceId)) throw new Invalid("not_found");
        } else {
          if (typeof body.newSource !== "object" || body.newSource === null) throw new Invalid();
          sourceId = createSource(db, body.newSource as Body, prefs);
        }
        const values = { quality: 3, evidence: prefs.entry.citation.evidence, ...citationValues(body) };
        return { id: insertRow(db, "citations", { source_id: sourceId, ...target, ...values }), sourceId };
      }),
    );
    app.patch<WithId>("/:id", async (request, reply) => edit(store, request, reply, (db, body) => updateRow(db, "citations", request.params.id, citationValues(body)) && { ok: true }));
    app.delete<WithId>("/:id", async (request, reply) => edit(store, request, reply, (db) => deleteRow(db, "citations", request.params.id) && { ok: true }));
  };
