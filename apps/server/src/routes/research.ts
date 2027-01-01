/**
 * Recherches à faire et corrections : les deux tableaux de suivi du généalogiste.
 *
 *   GET    /api/research              toutes les recherches, avec la personne ou le couple
 *   POST   /api/research              nouvelle recherche {personId | familyId, ...} -> {id}   (éditeurs)
 *   PATCH  /api/research/:id                                                               (éditeurs)
 *   DELETE /api/research/:id                                                               (éditeurs)
 *   POST   /api/research/bulk         {ids, status?, priority?, delete?} plusieurs recherches d'un coup
 *                                     -> {count, revisionId} (revisionId, pour une suppression : à annuler
 *                                     par POST /api/revisions/:id/undo)
 *   POST   /api/research/delete       {ids} supprime ces recherches, sans rien d'autre : l'événement, la
 *                                     source et les citations restent (opération MCP delete_research)
 *                                     -> {count, revisionId}
 *   POST   /api/research/purge        {statuses?, olderThanDays?, dryRun?} supprime les recherches
 *                                     terminées (trouvées, introuvables) ; voir purge()
 *                                     -> {count, revisionId}                                (éditeurs)
 *   POST   /api/research/generate     {dryRun?} crée une recherche pour chaque acte sans source
 *                                     (naissance, baptême, mariage, décès…) qui n'en a pas déjà
 *                                     une -> {count}. Un acte qui a une source n'en reçoit jamais :
 *                                     une recherche trouvée puis supprimée ne revient pas   (éditeurs)
 *   POST   /api/research/reconcile    {dryRun?, ids?} rattrapage : les recherches ouvertes dont l'acte a
 *                                     déjà une source, à fermer (« trouvées »). dryRun : la liste
 *                                     seule ; sinon, une sauvegarde d'abord, puis la fermeture,
 *                                     de celles de ids seulement si la liste est donnée
 *                                     -> {items, doubtful, linked}                          (éditeurs)
 *   GET    /api/research/leads        pistes de recherches et de corrections pour l'assistant IA
 *                                     (actes sans source, personnes sans parents, couples sans
 *                                     enfant, sources sans image ou liées à rien), voir leads()
 *   GET    /api/corrections           toutes les corrections
 *   GET    /api/corrections/missing   décès et naissances qui manquent forcément (persons/vital-events.ts),
 *                                     sauf ceux qu'on a écartés (check_ignored)          (éditeurs)
 *   POST   /api/corrections/missing   {type: DEAT | BIRT, personIds} ajoute ces événements, vides  (éditeurs)
 *   POST   /api/corrections           nouvelle correction {problem, personId | familyId | eventId, ...} -> {id}
 *   PATCH  /api/corrections/:id
 *   DELETE /api/corrections/:id
 *   POST   /api/corrections/close     {corrections: [{id, status: found | not_found, note}]} l'IA clôt des
 *                                     corrections, sans proposition à accepter (outil MCP close_corrections)
 *                                     -> {results: [{id, result}], revisionId}    (jeton « propositions »)
 *   POST   /api/corrections/reopen    {corrections: [{id, note}]} l'IA les remet à faire ; même réponse
 *   POST   /api/corrections/:id/undo  défait ce que l'IA a changé à cette correction (tout le lot
 *                                     s'annule depuis l'historique)                          (éditeurs)
 *   POST   /api/corrections/bulk      {ids, status?, delete?}
 *   POST   /api/corrections/purge     {statuses?, olderThanDays?, dryRun?} supprime les corrections
 *                                     terminées (corrigées, sans suite)
 *
 * Les colonnes des recherches reprennent celles du tableur de suivi (voir
 * docs/modele-de-donnees.md). Génération et numéro Sosa sont calculés, pas saisis.
 *
 * Une recherche peut viser un acte (eventId) : elle se ferme seule quand cet
 * acte reçoit une source citée, et se rouvre quand la source est retirée
 * (research/auto.ts). Aucune recherche n'est supprimée par ces règles.
 */
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import type { DatabaseSync } from "node:sqlite";
import { dateSortKey, DOCUMENT_WORDS, linkSuggestion, longDate } from "@stemma84/core";
import type { Store } from "../db/store.ts";
import type { BackupService } from "../backup/service.ts";
import { requireRole, treeSeenBy } from "../auth/guard.ts";
import { reconcile } from "../research/auto.ts";
import { addVitalEvent, missingVitals } from "../persons/vital-events.ts";
import { currentRevisionId, deleteRow, exists, insertRow, updateRow, type Values } from "../tree/write.ts";
import { edit, has, Invalid, text, type Body } from "./edit.ts";

export const TASK_STATUSES = ["todo", "in_progress", "found", "not_found"] as const;

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));

/** Nom d'une personne : « DUPONT Jean Pierre ». */
function personName(db: DatabaseSync, id: string | null): string {
  if (!id) return "";
  const n = db.prepare("SELECT given, surname FROM person_names WHERE person_id = ? AND deleted_at IS NULL ORDER BY position LIMIT 1").get(id) as
    | { given: string | null; surname: string | null }
    | undefined;
  return n ? [n.surname?.toUpperCase(), n.given].filter(Boolean).join(" ") : "";
}

/** De qui il s'agit : une personne, ou les deux membres d'un couple. */
function subject(db: DatabaseSync, personId: string | null, familyId: string | null) {
  if (personId) {
    const p = db.prepare("SELECT sosa FROM persons WHERE id = ?").get(personId) as { sosa: number | null } | undefined;
    return { people: [{ id: personId, name: personName(db, personId) }], sosa: p?.sosa ?? null };
  }
  if (familyId) {
    const f = db.prepare("SELECT partner1_id, partner2_id FROM families WHERE id = ?").get(familyId) as Record<string, string | null> | undefined;
    const ids = [f?.partner1_id ?? null, f?.partner2_id ?? null].filter((x): x is string => Boolean(x));
    return { people: ids.map((id) => ({ id, name: personName(db, id) })), sosa: null };
  }
  return { people: [], sosa: null };
}

const integer = (v: unknown, min: number, max: number): number | null => {
  if (v === null) return null;
  if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max) throw new Invalid();
  return v;
};
const status = (v: unknown): string => {
  if (typeof v !== "string" || !(TASK_STATUSES as readonly string[]).includes(v)) throw new Invalid();
  return v;
};

/** Une personne ou un couple, existant ; un seul des deux. */
function owner(db: DatabaseSync, body: Body, v: Values): void {
  const personId = text(body.personId, 100);
  const familyId = text(body.familyId, 100);
  if (Boolean(personId) === Boolean(familyId)) throw new Invalid();
  if (personId && !exists(db, "persons", personId)) throw new Invalid("not_found");
  if (familyId && !exists(db, "families", familyId)) throw new Invalid("not_found");
  v.person_id = personId;
  v.family_id = familyId;
}

function taskValues(body: Body, db?: DatabaseSync): Values {
  const v: Values = {};
  if (has(body, "eventId")) {
    const eventId = text(body.eventId, 100);
    if (eventId && db && !exists(db, "events", eventId)) throw new Invalid("not_found");
    v.event_id = eventId;
  }
  if (has(body, "repositoryId")) {
    const repositoryId = text(body.repositoryId, 100);
    if (repositoryId && db && !exists(db, "repositories", repositoryId)) throw new Invalid("not_found");
    v.repository_id = repositoryId;
  }
  for (const [key, column, max] of [
    ["eventType", "event_type", 10],
    ["expectedDate", "expected_date", 100],
    ["departmentCode", "department_code", 3],
    ["whereToSearch", "where_to_search", 500],
    ["register", "register", 300],
    ["estimatedView", "estimated_view", 100],
    ["landmark", "landmark", 500],
    ["toCompare", "to_compare", 2000],
    ["origin", "origin", 500],
    ["foundCallNumber", "found_call_number", 200],
    ["notes", "notes", 20000],
  ] as const) {
    if (has(body, key)) v[column] = text(body[key], max);
  }
  if (has(body, "url")) {
    v.url = text(body.url, 2000);
    if (v.url && !/^https?:\/\//i.test(String(v.url))) throw new Invalid("bad_url");
  }
  if (has(body, "priority")) v.priority = integer(body.priority, 1, 5) ?? 3;
  if (has(body, "registerReliability")) v.register_reliability = integer(body.registerReliability, 0, 3);
  if (has(body, "status")) v.status = status(body.status);
  if (has(body, "isPrivate")) {
    if (typeof body.isPrivate !== "boolean") throw new Invalid();
    v.is_private = body.isPrivate ? 1 : 0;
  }
  return v;
}

/** Longueur de la note d'une correction. */
const NOTE_MAX = 1000;

function correctionValues(body: Body): Values {
  const v: Values = {};
  if (has(body, "problem")) {
    const problem = text(body.problem, 4000);
    if (!problem) throw new Invalid("problem_required");
    v.problem = problem;
  }
  for (const [key, column, max] of [
    ["subject", "subject", 300],
    ["proposedFix", "proposed_fix", 4000],
    ["reference", "reference", 1000],
    ["checkedOn", "checked_on", 300],
    ["note", "note", NOTE_MAX],
  ] as const) {
    if (has(body, key)) v[column] = text(body[key], max);
  }
  if (has(body, "status")) v.status = status(body.status);
  return v;
}

/** Actes sans aucune source qui n'ont pas encore de recherche (quel que soit son état). */
function unsourcedActs(db: DatabaseSync): Row[] {
  const types = Object.keys(DOCUMENT_WORDS);
  return db
    .prepare(
      `SELECT e.id, e.type, e.person_id, e.family_id, e.date_gedcom, e.place_detail, p.id AS place_id, p.name AS place_name, p.department_code
       FROM events e LEFT JOIN places p ON p.id = e.place_id
       WHERE e.deleted_at IS NULL AND e.research_state <> 'done' AND e.type IN (${types.map(() => "?").join(",")})
         AND (e.person_id IS NULL OR EXISTS (SELECT 1 FROM persons x WHERE x.id = e.person_id AND x.deleted_at IS NULL))
         AND (e.family_id IS NULL OR EXISTS (SELECT 1 FROM families x WHERE x.id = e.family_id AND x.deleted_at IS NULL))
         AND NOT EXISTS (SELECT 1 FROM citations c WHERE c.event_id = e.id AND c.deleted_at IS NULL)
         AND NOT EXISTS (SELECT 1 FROM research_tasks r WHERE r.deleted_at IS NULL AND r.event_type = e.type
                         AND (r.person_id = e.person_id OR r.family_id = e.family_id))
       ORDER BY e.date_sort`,
    )
    .all(...types) as Row[];
}

/** Au plus autant de pistes par liste : l'assistant demande la suite en corrigeant les premières. */
const LEADS_MAX = 200;

/**
 * Pistes pour l'assistant IA (outil MCP find_leads) : ce qu'il peut proposer de
 * chercher ou de corriger. Rien n'est créé ici ; l'assistant lit, vérifie dans
 * les actes et fait ses propositions, que l'utilisateur accepte ou non.
 *   - research.unsourcedActs : actes sans source ni recherche (comme « Actualiser ») ;
 *   - research.withoutParents : personnes sans parents dont un acte transcrit est
 *     cité : les parents y sont souvent nommés ;
 *   - research.couplesWithoutChildren : couples sans enfant : un enfant peut être
 *     nommé dans un acte de l'arbre (parrain, témoin, déclarant…) ;
 *   - corrections.sourcesWithoutImage : sources sans image de l'acte ;
 *   - corrections.sourcesNotCited : sources liées à aucune personne ni aucun acte ;
 *   - corrections.linkClues : sources dont le lien (permalien) donne une cote ou
 *     une vue absente ou différente de celle saisie (core/archive-link.ts).
 * Chaque liste donne son total et au plus LEADS_MAX lignes.
 */
function leads(db: DatabaseSync) {
  const cut = <T>(list: T[]) => ({ total: list.length, items: list.slice(0, LEADS_MAX) });
  const acts = unsourcedActs(db).map((e) => ({
    eventId: String(e.id),
    act: DOCUMENT_WORDS[String(e.type)] ?? String(e.type),
    people: subject(db, str(e.person_id), str(e.family_id)).people,
    date: longDate(str(e.date_gedcom)) ?? str(e.date_gedcom),
    place: [str(e.place_name), str(e.place_detail)].filter(Boolean).join(", ") || null,
  }));
  // Sources transcrites citées pour une personne (sur elle ou sur un de ses événements).
  const transcribedOf = db.prepare(
    `SELECT DISTINCT s.id, s.title FROM sources s JOIN citations c ON c.source_id = s.id AND c.deleted_at IS NULL
       LEFT JOIN events e ON e.id = c.event_id AND e.deleted_at IS NULL
     WHERE s.deleted_at IS NULL AND COALESCE(s.transcription, '') <> '' AND (c.person_id = ? OR e.person_id = ?)
     LIMIT 5`,
  );
  const withoutParents = (
    db
      .prepare(
        `SELECT p.id FROM persons p
         WHERE p.deleted_at IS NULL
           AND NOT EXISTS (SELECT 1 FROM family_children fc JOIN families f ON f.id = fc.family_id AND f.deleted_at IS NULL
                           WHERE fc.child_id = p.id AND fc.deleted_at IS NULL)
         ORDER BY p.sosa IS NULL, p.sosa`,
      )
      .all() as Row[]
  )
    .map((p) => ({ id: String(p.id), sources: transcribedOf.all(String(p.id), String(p.id)) as Row[] }))
    .filter((p) => p.sources.length > 0)
    .map((p) => ({ personId: p.id, name: personName(db, p.id), sourcesToRead: p.sources.map((s) => ({ id: String(s.id), title: String(s.title) })) }));
  const childless = (
    db
      .prepare(
        `SELECT f.id FROM families f
         WHERE f.deleted_at IS NULL AND f.partner1_id IS NOT NULL AND f.partner2_id IS NOT NULL
           AND NOT EXISTS (SELECT 1 FROM family_children fc WHERE fc.family_id = f.id AND fc.deleted_at IS NULL)
         ORDER BY f.created_at`,
      )
      .all() as Row[]
  ).map((f) => ({ familyId: String(f.id), people: subject(db, null, String(f.id)).people }));
  const sourceRows = db
    .prepare(
      `SELECT s.id, s.title, s.call_number, s.view, s.url,
              (SELECT COUNT(*) FROM citations c WHERE c.source_id = s.id AND c.deleted_at IS NULL) AS citations,
              (SELECT COUNT(*) FROM media m WHERE m.source_id = s.id AND m.deleted_at IS NULL) AS images
       FROM sources s WHERE s.deleted_at IS NULL ORDER BY s.title COLLATE NOCASE`,
    )
    .all() as Row[];
  const source = (s: Row) => ({ sourceId: String(s.id), title: String(s.title), callNumber: str(s.call_number), view: str(s.view), url: str(s.url) });
  return {
    research: {
      unsourcedActs: cut(acts),
      withoutParents: cut(withoutParents),
      couplesWithoutChildren: cut(childless),
    },
    corrections: {
      sourcesWithoutImage: cut(sourceRows.filter((s) => Number(s.images) === 0 && Number(s.citations) > 0).map(source)),
      sourcesNotCited: cut(sourceRows.filter((s) => Number(s.citations) === 0).map(source)),
      linkClues: cut(
        sourceRows.flatMap((s) => {
          const fromLink = linkSuggestion({ url: str(s.url), callNumber: str(s.call_number), view: str(s.view) });
          return fromLink ? [{ ...source(s), fromLink: { callNumber: fromLink.callNumber ?? null, view: fromLink.view ?? null } }] : [];
        }),
      ),
    },
  };
}

type WithId = { Params: { id: string } };

/** Au plus autant de lignes modifiées d'un coup (un tableau entier, jamais plus). */
const BULK_MAX = 5000;

/**
 * Supprime ces lignes, en une seule révision de l'historique. `revisionId`
 * la désigne, pour proposer « Annuler » aussitôt (null si rien n'a été supprimé).
 */
function deleteAll(db: DatabaseSync, table: "research_tasks" | "corrections", ids: string[]): { count: number; revisionId: string | null } {
  let count = 0;
  for (const id of ids) if (deleteRow(db, table, id)) count++;
  return { count, revisionId: currentRevisionId() };
}

/**
 * Action groupée : la même modification (ou la suppression) sur chaque ligne
 * choisie, en une seule transaction. Chaque ligne passe par updateRow / deleteRow,
 * donc garde son historique et son entrée au journal comme une modification à la main.
 */
function bulk(db: DatabaseSync, table: "research_tasks" | "corrections", body: Body, values: (body: Body) => Values, update: typeof updateRow = updateRow): { count: number; revisionId?: string | null } {
  const ids = body.ids;
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > BULK_MAX || !ids.every((id) => typeof id === "string" && id.length > 0 && id.length <= 100)) {
    throw new Invalid("invalid");
  }
  const unique = [...new Set(ids as string[])];
  if (body.delete === true) return deleteAll(db, table, unique);
  const { ids: _ids, delete: _delete, ...rest } = body;
  const v = values(rest);
  if (Object.keys(v).length === 0) throw new Invalid("invalid");
  let count = 0;
  for (const id of unique) if (update(db, table, id, v)) count++;
  return { count };
}

/** Statuts « terminés », les seuls qu'une purge supprime. */
const DONE_STATUSES = ["found", "not_found"];

/**
 * Purge des anciennes lignes : supprime les recherches ou corrections dont le
 * statut est terminé (« statuses », parmi found et not_found ; les deux par
 * défaut) et qui n'ont pas changé depuis « olderThanDays » jours (0 ou absent :
 * toutes). Une ligne à faire ou en cours n'est jamais touchée. « dryRun » :
 * compte et donne les identifiants (pour les cocher dans le tableau), sans rien supprimer.
 * Les lignes supprimées le sont comme une à une
 * (corbeille de la synchronisation, journal des modifications).
 */
function purge(db: DatabaseSync, table: "research_tasks" | "corrections", body: Body): { count: number; ids?: string[]; revisionId?: string | null } {
  const statuses = body.statuses === undefined ? DONE_STATUSES : body.statuses;
  if (!Array.isArray(statuses) || statuses.length === 0 || !statuses.every((v) => DONE_STATUSES.includes(v as string))) throw new Invalid("invalid");
  const days = body.olderThanDays === undefined || body.olderThanDays === null ? 0 : Number(body.olderThanDays);
  if (!Number.isInteger(days) || days < 0 || days > 36500) throw new Invalid("invalid");
  const before = days > 0 ? new Date(Date.now() - days * 86_400_000).toISOString() : null;
  const ids = (
    db
      .prepare(`SELECT id FROM ${table} WHERE deleted_at IS NULL AND status IN (${statuses.map(() => "?").join(", ")})${before ? " AND updated_at < ?" : ""}`)
      .all(...(statuses as string[]), ...(before ? [before] : [])) as { id: string }[]
  ).map((r) => r.id);
  if (body.dryRun === true) return { count: ids.length, ids };
  return deleteAll(db, table, ids);
}

/** Une action groupée ne change que le statut et la priorité : rien d'autre n'est accepté. */
const only = (body: Body, keys: string[]): Body => Object.fromEntries(Object.entries(body).filter(([k]) => keys.includes(k)));

export const researchRoutes =
  (store: Store, backups?: BackupService): FastifyPluginAsync =>
  async (app) => {
    app.get("/", async () => {
      const db = store.db;
      // Le dépôt choisi ; sinon les Archives départementales du département, si l'arbre les connaît.
      const repositories = db.prepare("SELECT id, name, kind, department_code FROM repositories WHERE deleted_at IS NULL ORDER BY created_at").all() as Row[];
      const repositoryOf = (id: string | null, department: string | null) => {
        const found = repositories.find((x) => x.id === id) ?? repositories.find((x) => x.kind === "AD" && department !== null && x.department_code === department);
        return found ? { id: String(found.id), name: String(found.name) } : null;
      };
      return (
        db
          .prepare(
            `SELECT r.*, s.title AS result_source_title, p.name AS place_name, p.department_code AS place_department,
                    e.date_gedcom AS event_date
             FROM research_tasks r LEFT JOIN sources s ON s.id = r.result_source_id AND s.deleted_at IS NULL
               LEFT JOIN places p ON p.id = r.place_id
               LEFT JOIN events e ON e.id = r.event_id AND e.deleted_at IS NULL
             WHERE r.deleted_at IS NULL AND (r.person_id IS NULL OR EXISTS (SELECT 1 FROM persons x WHERE x.id = r.person_id AND x.deleted_at IS NULL))
             ORDER BY r.priority, r.created_at`,
          )
          .all() as Row[]
      ).map((r) => {
        const who = subject(db, str(r.person_id), str(r.family_id));
        // La date attendue, ou à défaut celle de l'acte visé : sert aux filtres (« trop récent »).
        const expected = str(r.expected_date) ?? str(r.event_date);
        return {
          eventId: str(r.event_id),
          repositoryId: str(r.repository_id),
          repository: repositoryOf(str(r.repository_id), str(r.department_code) ?? str(r.place_department)),
          commune: str(r.place_name) ?? str(r.where_to_search),
          id: String(r.id),
          priority: Number(r.priority),
          personId: str(r.person_id),
          familyId: str(r.family_id),
          people: who.people,
          sosa: who.sosa,
          eventType: str(r.event_type),
          expectedDate: expected,
          expectedDateText: longDate(expected) ?? expected,
          expectedDateSort: expected ? dateSortKey(expected) : null,
          departmentCode: str(r.department_code) ?? str(r.place_department),
          whereToSearch: str(r.where_to_search) ?? str(r.place_name),
          register: str(r.register),
          estimatedView: str(r.estimated_view),
          registerReliability: r.register_reliability === null ? null : Number(r.register_reliability),
          landmark: str(r.landmark),
          url: str(r.url),
          toCompare: str(r.to_compare),
          origin: str(r.origin),
          status: String(r.status),
          foundCallNumber: str(r.found_call_number),
          resultSourceId: str(r.result_source_title) === null ? null : str(r.result_source_id),
          resultSourceTitle: str(r.result_source_title),
          notes: str(r.notes),
          isPrivate: r.is_private === 1,
          createdAt: String(r.created_at),
          updatedAt: String(r.updated_at),
        };
      });
    });

    app.get("/leads", async () => leads(store.db));

    app.post("/", async (request, reply) =>
      edit(store, request, reply, (db, body) => {
        const v = taskValues(body, db);
        owner(db, body, v);
        return { id: insertRow(db, "research_tasks", { origin: "Saisie", ...v }) };
      }),
    );
    app.patch<WithId>("/:id", async (request, reply) =>
      edit(store, request, reply, (db, body) => updateRow(db, "research_tasks", request.params.id, taskValues(body, db)) && { ok: true }),
    );
    app.delete<WithId>("/:id", async (request, reply) => edit(store, request, reply, (db) => deleteRow(db, "research_tasks", request.params.id) && { ok: true }));

    app.post("/purge", async (request, reply) => edit(store, request, reply, (db, body) => purge(db, "research_tasks", body)));
    app.post("/bulk", async (request, reply) =>
      edit(store, request, reply, (db, body) => bulk(db, "research_tasks", body, (b) => taskValues(only(b, ["status", "priority"])))),
    );

    app.post("/delete", async (request, reply) =>
      edit(store, request, reply, (db, body) => {
        const result = bulk(db, "research_tasks", { ids: body.ids, delete: true }, () => ({}));
        // Plus aucune de ces recherches n'existe (déjà supprimées) : on le dit.
        return result.count > 0 && result;
      }),
    );

    app.post<{ Body: { dryRun?: boolean; ids?: unknown } }>("/reconcile", async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return;
      const named = (r: ReturnType<typeof reconcile>) => ({
        ...r,
        items: r.items.map((i) => ({
          ...i,
          people: subject(store.db, i.personId, i.familyId).people,
          eventDateText: longDate(i.eventDate) ?? i.eventDate,
          expectedDateText: longDate(i.expectedDate) ?? i.expectedDate,
        })),
      });
      if (request.body?.dryRun !== false) return named(reconcile(store.db, false));
      const ids = request.body.ids;
      if (ids !== undefined && (!Array.isArray(ids) || ids.length === 0 || !ids.every((x) => typeof x === "string"))) return reply.code(400).send({ error: "invalid" });
      // Beaucoup de recherches changent d'un coup : une sauvegarde d'abord.
      if (backups) await backups.beforeOperation("Avant le rattrapage des recherches", { userId: request.user!.id, username: request.user!.username });
      return edit(store, request, reply, (db) => named(reconcile(db, true, ids && new Set(ids as string[]))));
    });

    app.post("/generate", async (request, reply) =>
      edit(store, request, reply, (db, body) => {
        const acts = unsourcedActs(db);
        if (body.dryRun === true) return { count: acts.length };
        for (const e of acts) {
          insertRow(db, "research_tasks", {
            priority: 3,
            person_id: str(e.person_id),
            family_id: str(e.family_id),
            event_id: String(e.id),
            event_type: String(e.type),
            expected_date: str(e.date_gedcom),
            place_id: str(e.place_id),
            department_code: str(e.department_code),
            where_to_search: [str(e.place_name), str(e.place_detail)].filter(Boolean).join(", ") || null,
            origin: "Acte sans source",
            status: "todo",
          });
        }
        return { count: acts.length };
      }),
    );
  };

/** Une personne change le statut : il n'est plus celui que l'IA avait donné. */
const updateCorrection: typeof updateRow = (db, table, id, v) => {
  const now = db.prepare("SELECT status FROM corrections WHERE id = ? AND deleted_at IS NULL").get(id) as Row | undefined;
  return updateRow(db, table, id, now && v.status !== undefined && v.status !== now.status ? { ...v, status_by: null, status_at: null } : v);
};

/** Au plus autant de corrections closes ou remises à faire par appel de l'IA. */
const AI_STATUS_MAX = 500;
/** Nom des révisions de l'IA dans l'historique : l'écran les traduit (HistoryScreen.tsx). */
const AI_REVISION = { close: "close_corrections", reopen: "reopen_corrections" } as const;

/**
 * L'IA clôt des corrections ou les remet à faire. Chaque ligne est traitée à part :
 *   closed / reopened, already_closed / already_open (rien ne change), not_found, ou invalid
 *   (note vide ou trop longue, statut inconnu). Seuls le statut, la note et la date de
 * vérification changent. Le tout forme une seule révision, au nom du jeton.
 */
function aiStatus(store: Store, request: FastifyRequest, reply: FastifyReply, move: keyof typeof AI_REVISION) {
  if (request.tokenScope !== "propose") return reply.code(403).send({ error: "forbidden" });
  const lines = (request.body as Body | undefined)?.corrections;
  if (!Array.isArray(lines) || lines.length === 0 || lines.length > AI_STATUS_MAX) return reply.code(400).send({ error: "invalid" });
  // Compte limité à une branche : une correction d'ailleurs est introuvable, sans bloquer les autres.
  const seen = treeSeenBy(request, store);
  const visible = new Set((seen.prepare("SELECT id FROM corrections WHERE deleted_at IS NULL").all() as Row[]).map((r) => String(r.id)));
  request.body = {};
  const token = store.realDb.prepare("SELECT name FROM api_tokens WHERE id = ?").get(request.tokenId ?? "") as { name: string } | undefined;
  const by = token?.name ?? "IA";
  const now = new Date();
  // Le jour d'ici, pas celui de Greenwich : « 2027-01-31 ».
  const today = now.toLocaleDateString("sv-SE");
  return edit(
    store,
    request,
    reply,
    (db) => {
      const read = db.prepare("SELECT status, status_at FROM corrections WHERE id = ? AND deleted_at IS NULL");
      const results = lines.map((line: unknown) => {
        const { id, status: wanted, note: sent } = (line && typeof line === "object" ? line : {}) as Body;
        const answer = (result: string) => ({ id: typeof id === "string" ? id : null, result });
        const note = typeof sent === "string" ? sent.trim() : "";
        if (typeof id !== "string" || !note || note.length > NOTE_MAX || (move === "close" && !DONE_STATUSES.includes(wanted as string))) return answer("invalid");
        const row = visible.has(id) ? (read.get(id) as Row | undefined) : undefined;
        if (!row) return answer("not_found");
        const closed = DONE_STATUSES.includes(String(row.status));
        const signed = { note, status_by: by, status_at: now.toISOString() };
        if (move === "close") {
          if (closed) return answer("already_closed");
          updateRow(db, "corrections", id, { ...signed, status: wanted as string, checked_on: today });
          return answer("closed");
        }
        if (!closed) return answer("already_open");
        // La vérification notée par l'IA ne vaut plus ; celle écrite par l'utilisateur reste.
        updateRow(db, "corrections", id, { ...signed, status: "todo", ...(row.status_at ? { checked_on: null } : {}) });
        return answer("reopened");
      });
      return { results, revisionId: currentRevisionId() };
    },
    { username: by, summary: AI_REVISION[move] },
  );
}

export const correctionRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    app.get("/", async (request) => {
      const db = store.db;
      return (
        db
          .prepare(
            `SELECT c.*, e.type AS event_type, e.person_id AS event_person, e.family_id AS event_family, e.date_gedcom AS event_date
             FROM corrections c LEFT JOIN events e ON e.id = c.event_id
             WHERE c.deleted_at IS NULL ORDER BY c.created_at`,
          )
          .all() as Row[]
      ).map((c) => {
        const who = subject(db, str(c.person_id) ?? str(c.event_person), str(c.family_id) ?? str(c.event_family));
        return {
          id: String(c.id),
          personId: str(c.person_id),
          familyId: str(c.family_id),
          eventId: str(c.event_id),
          eventType: str(c.event_type),
          eventDate: longDate(str(c.event_date)),
          people: who.people,
          sosa: who.sosa,
          subject: str(c.subject),
          problem: String(c.problem),
          proposedFix: str(c.proposed_fix),
          reference: str(c.reference),
          checkedOn: str(c.checked_on),
          note: str(c.note),
          // Le nom du jeton ne regarde pas les lecteurs.
          statusBy: request.user!.role === "reader" ? null : str(c.status_by),
          statusAt: str(c.status_at),
          status: String(c.status),
          createdAt: String(c.created_at),
          updatedAt: String(c.updated_at),
        };
      });
    });

    app.get("/missing", async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return;
      const db = store.db;
      const ignored = new Set((db.prepare("SELECT key FROM check_ignored").all() as Row[]).map((r) => String(r.key)));
      const found = missingVitals(db);
      const entry = (type: "DEAT" | "BIRT", personId: string) => ({ key: `missing:${type}:${personId}`, type, person: { id: personId, name: personName(db, personId) } });
      const all = [
        ...found.deaths.map(({ personId, evidence }) => ({
          ...entry("DEAT", personId),
          evidence: { ...evidence, date: longDate(evidence.date) ?? evidence.date, name: evidence.personId ? personName(db, evidence.personId) : null },
        })),
        ...found.births.map(({ personId }) => ({ ...entry("BIRT", personId), evidence: null })),
      ].sort((a, b) => a.person.name.localeCompare(b.person.name, "fr"));
      return { items: all.filter((i) => !ignored.has(i.key)), ignored: all.filter((i) => ignored.has(i.key)).map((i) => i.key) };
    });
    app.post("/missing", async (request, reply) =>
      edit(store, request, reply, (db, body, prefs) => {
        const { type, personIds } = body;
        if ((type !== "DEAT" && type !== "BIRT") || !Array.isArray(personIds)) throw new Invalid();
        // Relu ici : quelqu'un a pu compléter la fiche entre-temps.
        const found = missingVitals(db);
        const still = new Set((type === "DEAT" ? found.deaths : found.births).map((x) => x.personId));
        const ids = [...new Set(personIds)].filter((id): id is string => typeof id === "string" && still.has(id));
        for (const id of ids) addVitalEvent(db, id, type, prefs);
        return { count: ids.length };
      }),
    );

    app.post("/", async (request, reply) =>
      edit(store, request, reply, (db, body) => {
        const v = correctionValues(body);
        if (!v.problem) throw new Invalid("problem_required");
        const eventId = text(body.eventId, 100);
        if (eventId) {
          if (!exists(db, "events", eventId)) throw new Invalid("not_found");
          v.event_id = eventId;
        } else {
          owner(db, body, v);
        }
        return { id: insertRow(db, "corrections", v) };
      }),
    );
    app.patch<WithId>("/:id", async (request, reply) =>
      edit(store, request, reply, (db, body) => updateCorrection(db, "corrections", request.params.id, correctionValues(body)) && { ok: true }),
    );
    app.delete<WithId>("/:id", async (request, reply) => edit(store, request, reply, (db) => deleteRow(db, "corrections", request.params.id) && { ok: true }));
    app.post("/purge", async (request, reply) => edit(store, request, reply, (db, body) => purge(db, "corrections", body)));
    app.post("/bulk", async (request, reply) =>
      edit(store, request, reply, (db, body) => bulk(db, "corrections", body, (b) => correctionValues(only(b, ["status"])), updateCorrection)),
    );
    app.post("/close", async (request, reply) => aiStatus(store, request, reply, "close"));
    app.post("/reopen", async (request, reply) => aiStatus(store, request, reply, "reopen"));
    app.post<WithId>("/:id/undo", async (request, reply) =>
      edit(
        store,
        request,
        reply,
        (db) => {
          const { id } = request.params;
          const row = db.prepare("SELECT status_at FROM corrections WHERE id = ? AND deleted_at IS NULL").get(id) as Row | undefined;
          if (!row) return false;
          // Le premier changement qui porte cette signature : celui de l'IA, pas une annulation qui l'aurait remise.
          const change = row.status_at
            ? (db
                .prepare("SELECT previous FROM change_log WHERE table_name = 'corrections' AND row_id = ? AND json_extract(payload, '$.status_at') = ? ORDER BY seq LIMIT 1")
                .get(id, String(row.status_at)) as { previous: string | null } | undefined)
            : undefined;
          if (!change?.previous) throw new Invalid("undo_unavailable");
          updateRow(db, "corrections", id, JSON.parse(change.previous) as Values);
          return { ok: true };
        },
        { kind: "undo" },
      ),
    );
  };
