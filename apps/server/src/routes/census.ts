/**
 * Recensements par foyer, sous /api/census.
 *
 *   GET  /?q=&commune=&placeId=&year=&personId=&sort=   les foyers recensés, saisis ici ou fiche par fiche,
 *                           et les recensements de l'arbre dont le foyer reste à saisir ;
 *                           placeId : une commune exacte (« none » : sans commune) ; sort : HOUSEHOLD_SORTS
 *   GET  /missing?personId= recensements où cette personne devait figurer, absents de l'arbre
 *   GET  /household?key=    un foyer, comparé au recensement précédent choisi
 *   GET  /proposal/:id      un foyer proposé par l'IA, pour ouvrir la page préremplie ; pages :
 *                           ses images, déjà dans l'arbre, dans le dossier d'import, à
 *                           télécharger ou manquantes (census/pages.ts)
 *   GET  /edit?key=        un foyer enregistré, pour le rouvrir dans le même écran (acts/household-edit.ts) ; saisi fiche par
 *                           fiche, il y devient un foyer
 *   GET  /queue             les foyers proposés à vérifier, famille par famille (census/queue.ts)
 *   POST /suggest           personnes ressemblantes par ligne, celles qui sont sûres (acts/sure.ts), leur famille proche (acts/close-kin.ts), et
 *                           foyers précédents possibles
 *   POST /preview           ce qui serait créé ou modifié, les liens à cocher, la comparaison
 *   POST /        {…saisie, fingerprint, file? | images?, proposalId? | householdId?}   enregistre tout, en une révision ;
 *                           householdId : corrige ce foyer
 *   GET  /:id/removal       ce que supprimer ce foyer retirerait, pour la confirmation (census/delete.ts)
 *   DELETE /:id             supprime le foyer et ses lignes seulement ; l'IA le propose (delete_household)
 *
 * Écrire : propriétaire et éditeurs de tout l'arbre. L'IA n'écrit pas ici : elle propose
 * (enter_census, routes/proposals.ts), et seul l'enregistrement depuis cette page l'accepte.
 *
 * L'IA lit une copie sans les personnes vivantes ni privées, quel que soit le compte :
 * un ménage récent nomme des gens sans fiche, dont rien ne dit s'ils vivent encore.
 */
import type { FastifyPluginAsync, FastifyRequest } from "fastify";
import type { DatabaseSync } from "node:sqlite";
import { parseDateInput, type Preferences } from "@stemma84/core";
import { audit } from "../auth/audit.ts";
import { requireRole } from "../auth/guard.ts";
import type { Store } from "../db/store.ts";
import type { ImageJobs } from "../media/image-jobs.ts";
import { applyHousehold, householdSummary, readHousehold, readMember, settleKin, type HouseholdEntry } from "../acts/household.ts";
import { householdToEdit, sourceHasHousehold } from "../acts/household-edit.ts";
import { RepeatedEntries } from "../acts/repeated.ts";
import { closeKin } from "../acts/close-kin.ts";
import { sureRecords } from "../acts/sure.ts";
import { suggestPeople, type Named } from "../acts/matching.ts";
import { previewHousehold } from "../acts/preview.ts";
import { deleteHousehold, householdRemoval } from "../census/delete.ts";
import { compareHouseholds, householdOf, HOUSEHOLD_SORTS, memberName, missingCensuses, previousCandidates, readHouseholds, searchHouseholds, sortHouseholds, type Household, type Member } from "../census/households.ts";
import { proposedPages, resolvePages } from "../census/pages.ts";
import { censusQueue } from "../census/queue.ts";
import { readerDatabase, SHOWS_NOTHING_MORE } from "../privacy/reader-view.ts";
import { currentRevisionId, exists } from "../tree/write.ts";
import { Changed, clearImported, PAGES_LIMIT, placeLabel, readPages, refuse, storePages } from "./act-entry.ts";
import { edit, Invalid, text, type Body } from "./edit.ts";
import { readPreferences } from "./preferences.ts";
import { openProposals, orderProposals } from "./proposal-order.ts";

type Row = Record<string, unknown>;
const MAX_LISTED = 200;

/** Champs d'une ligne proposée par l'IA. */
const MEMBER_FIELDS = ["given", "surname", "sex", "age", "birthYear", "occupation", "relation", "personId", "doubt"];

/**
 * Un foyer proposé par l'IA (champs de l'opération enter_census), mis sous la forme de la
 * saisie. Les fiches qu'elle croit reconnaître (personId) ne sont pas choisies : la page
 * les montrera comme des pistes.
 */
export function proposedHousehold(db: DatabaseSync, body: Body, prefs: Preferences): HouseholdEntry {
  const members = Array.isArray(body.members) ? (body.members as Body[]) : [];
  for (const m of members) {
    if (!m || typeof m !== "object") throw new Invalid();
    if (Object.keys(m).some((k) => !MEMBER_FIELDS.includes(k))) throw new Invalid("census_member_fields");
    const id = text(m.personId, 100);
    if (id && !exists(db, "persons", id)) throw new Invalid("person_not_found");
    text(m.doubt, 500);
  }
  const sourceId = text(body.sourceId, 100);
  const other = body.otherHousehold === true;
  if (sourceId && !exists(db, "sources", sourceId)) throw new Invalid("source_not_found");
  if (sourceId && !other && db.prepare("SELECT 1 FROM census_households WHERE source_id = ? AND deleted_at IS NULL").get(sourceId)) throw new Invalid("census_exists");
  if (!sourceId && (other || !body.newSource)) throw new Invalid("census_source_required");
  proposedPages(body, db);
  const { placeId, placeName, placeDepartment, placeCountry, placeDetail } = body;
  return readHousehold(
    {
      date: body.date,
      place: { placeId, placeName, placeDepartment, placeCountry, placeDetail },
      notes: body.notes,
      source: sourceId && !other ? { id: sourceId } : { new: body.newSource ?? {} },
      members: members.map(({ personId: _hint, doubt: _doubt, ...m }) => m),
    },
    prefs,
  );
}

/** La commune proposée, écrite comme dans le champ de l'écran (« Vienne (38) »). */
function proposedPlace(db: DatabaseSync, body: Body): string | null {
  const id = text(body.placeId, 100);
  if (id) return placeLabel(db, id);
  const name = text(body.placeName, 200);
  const where = text(body.placeDepartment, 20) ?? text(body.placeCountry, 100);
  return name && where ? `${name} (${where})` : name;
}

export const censusRoutes =
  (store: Store, mediaDir: string, importDir: string, images: ImageJobs): FastifyPluginAsync =>
  async (app) => {
    const repeated = new RepeatedEntries();
    /** L'arbre à lire : pour l'IA, sans les vivants ni les données privées. */
    const treeOf = (request: FastifyRequest): DatabaseSync => (request.tokenScope ? readerDatabase(store.realDb, SHOWS_NOTHING_MORE, request.user!.branch) : store.db);
    const detail = (db: DatabaseSync, list: Household[], h: Household) => {
      const before = householdOf(list, h.previous);
      return { ...h, comparison: before ? compareHouseholds(db, list, before, h) : null };
    };

    app.get<{ Querystring: { q?: string; commune?: string; placeId?: string; year?: string; personId?: string; sort?: string } }>("/", async (request) => {
      const db = treeOf(request);
      const { q, commune, placeId, year, personId } = request.query;
      const list = readHouseholds(db);
      const inPlace = (h: Household) => !placeId || (h.placeId ?? "none") === placeId;
      const inYear = (h: Household) => !Number(year) || h.year === Number(year);
      const sort = HOUSEHOLD_SORTS.find((s) => s === request.query.sort) ?? "year";
      const found = sortHouseholds(searchHouseholds(list, { text: q, commune, year: Number(year) || undefined, personId }).filter(inPlace), sort);
      /** Les communes de l'année choisie, avec leur nombre de foyers. */
      const communes = () => {
        const places = new Map<string, { id: string; name: string | null; count: number }>();
        for (const h of list.filter(inYear)) {
          const id = h.placeId ?? "none";
          const p = places.get(id) ?? { id, name: h.place, count: 0 };
          p.count++;
          places.set(id, p);
        }
        return [...places.values()].sort((a, b) => Number(a.name === null) - Number(b.name === null) || (a.name ?? "").localeCompare(b.name ?? "", "fr"));
      };
      const toEnter = db
        .prepare(
          `SELECT s.id, s.title, s.call_number, s.view, s.document_date_gedcom AS date, (SELECT COUNT(*) FROM media m WHERE m.source_id = s.id AND m.deleted_at IS NULL) AS images
           FROM sources s WHERE s.kind = 'census' AND s.deleted_at IS NULL
             AND NOT EXISTS (SELECT 1 FROM census_households h WHERE h.source_id = s.id AND h.deleted_at IS NULL) ORDER BY s.document_date_sort, s.title LIMIT ${MAX_LISTED}`,
        )
        .all() as Row[];
      return {
        total: found.length,
        // Pour les filtres de l'écran Recensements, chacun réduit par l'autre : jamais de choix vide. L'IA n'en a pas l'usage.
        ...(request.tokenScope ? {} : { years: [...new Set(list.filter(inPlace).map((h) => h.year))].sort((a, b) => a - b), communes: communes() }),
        households: found.slice(0, MAX_LISTED).map((h) => ({ key: h.key, date: h.date, year: h.year, place: h.place, placeDetail: h.placeDetail, sourceId: h.sourceId, sourceTitle: h.sourceTitle, members: h.members.map(memberName), hidden: h.hidden })),
        toEnter: toEnter.map((s) => ({ sourceId: String(s.id), title: String(s.title), callNumber: s.call_number, view: s.view, date: s.date, images: Number(s.images) })),
      };
    });

    app.get<{ Querystring: { personId?: string } }>("/missing", async (request, reply) => {
      const db = treeOf(request);
      const id = request.query.personId ?? "";
      if (!exists(db, "persons", id)) return reply.code(404).send({ error: "not_found" });
      const missing = missingCensuses(db, id);
      return { birthKnown: missing !== null, missing: missing ?? [] };
    });

    app.get<{ Querystring: { key?: string } }>("/household", async (request, reply) => {
      const db = treeOf(request);
      const list = readHouseholds(db);
      const key = request.query.key ?? "";
      // Un événement CENS d'une fiche ouvre le ménage où il est.
      const h = householdOf(list, key);
      if (!h) return reply.code(404).send({ error: "not_found" });
      if (request.tokenScope || request.user!.role === "reader") return detail(db, list, h);
      // Pour « Modifier » : peut-il s'ouvrir, et comme un autre foyer de la même page ?
      return { ...detail(db, list, h), editable: householdToEdit(db, h.key) !== null, otherOfPage: !h.householdId && sourceHasHousehold(db, h.sourceId) };
    });

    app.get<{ Querystring: { key?: string } }>("/edit", async (request, reply) => {
      if (request.tokenScope) return reply.code(403).send({ error: "forbidden" });
      if (!requireRole(request, reply, "owner", "editor")) return reply;
      if (request.user!.branch) return reply.code(403).send({ error: "forbidden" });
      return householdToEdit(store.realDb, request.query.key ?? "") ?? reply.code(404).send({ error: "household_not_found" });
    });

    app.get("/queue", async (request, reply) => {
      if (request.tokenScope) return reply.code(403).send({ error: "forbidden" });
      if (!requireRole(request, reply, "owner", "editor")) return reply;
      if (request.user!.branch) return [];
      // Celles qui attendent une autre proposition ne s'ouvrent pas encore.
      return censusQueue(store.realDb, new Set(orderProposals(store.realDb, openProposals(store.realDb, null)).waitsFor.keys()));
    });

    app.get<{ Params: { id: string } }>("/proposal/:id", async (request, reply) => {
      if (request.tokenScope) return reply.code(403).send({ error: "forbidden" });
      if (!requireRole(request, reply, "owner", "editor")) return reply;
      const p = store.realDb.prepare("SELECT * FROM proposals WHERE id = ? AND operation = 'enter_census'").get(request.params.id) as Row | undefined;
      if (!p || request.user!.branch) return reply.code(404).send({ error: "not_found" });
      if (p.status !== "pending" && p.status !== "failed") return reply.code(409).send({ error: "already_decided" });
      const body = JSON.parse(String(p.body)) as Body;
      return { id: String(p.id), body, summary: String(p.summary), reason: String(p.reason), placeLabel: proposedPlace(store.realDb, body), pages: resolvePages(store.realDb, importDir, body), doubt: (p.doubt as string | null) ?? null };
    });

    app.get<{ Params: { id: string } }>("/:id/removal", async (request, reply) => {
      if (request.tokenScope) return reply.code(403).send({ error: "forbidden" });
      if (!requireRole(request, reply, "owner", "editor")) return reply;
      if (request.user!.branch) return reply.code(403).send({ error: "forbidden" });
      return householdRemoval(store.realDb, request.params.id) ?? reply.code(404).send({ error: "household_not_found" });
    });

    app.delete<{ Params: { id: string } }>("/:id", async (request, reply) =>
      edit(store, request, reply, (db) => {
        if (!deleteHousehold(db, request.params.id)) throw new Invalid("household_not_found");
        return { ok: true, revisionId: currentRevisionId() };
      }),
    );

    app.post("/suggest", async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return reply;
      const body = (request.body ?? {}) as Body;
      try {
        if (!Array.isArray(body.members) || body.members.length > 100) throw new Invalid();
        const order = readPreferences(store).entry.dateOrder;
        const db = store.realDb;
        const date = parseDateInput(text(body.date, 100) ?? "", order) || null;
        const named: Named[] = [];
        const members: Member[] = [];
        /** Lignes que l'IA dit mal lire. */
        const doubtful = new Set<string>();
        const typed = (body.members as Body[]).map((raw, i) => {
          // On tape encore : un âge ou une année pas finis ne comptent simplement pas.
          const year = Number(raw.birthYear);
          try {
            return readMember({ ...raw, birthYear: Number.isInteger(year) && year >= 1000 && year <= 2200 ? year : null }, i);
          } catch {
            return readMember({ ...raw, birthYear: null, age: null }, i);
          }
        });
        settleKin(typed);
        typed.forEach((m, i) => {
          const raw = (body.members as Body[])[i]!;
          named.push({ key: m.key, role: m.kind, personId: m.personId, surname: m.surname, given: m.given, sex: m.sex, age: m.age, birthDate: m.birthYear ? String(m.birthYear) : null, hintId: text(raw.hintId, 100) });
          members.push({ ...m, eventId: null });
          if (raw.doubtful === true) doubtful.add(m.key);
        });
        const suggestions = suggestPeople(db, "CENS", date, named);
        const place = (body.place ?? {}) as Body;
        const year = date ? Number(/\d{4}/.exec(date)?.[0] ?? NaN) : NaN;
        const previous = Number.isNaN(year)
          ? []
          : previousCandidates(readHouseholds(db), { date: date!, year, placeId: text(place.placeId, 100), placeName: text(place.placeName, 200), placeDetail: text(place.placeDetail, 200), members });
        const kin = closeKin(db, [...named.map((n) => n.personId).filter((id): id is string => id !== null), ...Object.values(suggestions).flatMap((list) => list.map((c) => c.id))]);
        return { suggestions, sure: sureRecords(db, date, named, suggestions, doubtful), previous, kin };
      } catch (error) {
        return refuse(reply, error);
      }
    });

    app.post("/preview", { bodyLimit: 1024 * 1024 }, async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return reply;
      try {
        const prefs = readPreferences(store);
        return previewHousehold(store.realDb, readHousehold((request.body ?? {}) as Body, prefs), prefs);
      } catch (error) {
        return refuse(reply, error);
      }
    });

    app.post("/", { bodyLimit: PAGES_LIMIT }, async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return reply;
      try {
        const prefs = readPreferences(store);
        const body = (request.body ?? {}) as Body;
        const entry = readHousehold(body, prefs);
        const proposalId = text(body.proposalId, 100);
        if (proposalId && entry.householdId) throw new Invalid();
        const hash = RepeatedEntries.hash(body);
        // Déjà enregistré (demande renvoyée) : un fichier d'import a pu quitter son dossier depuis.
        const done = repeated.find(store.realDb, request.user!.id, hash);
        if (done) return done;
        const pages = await readPages(images, importDir, body, entry);
        // À partir d'ici, plus aucune attente : l'arbre ne peut pas changer entre l'essai et l'enregistrement.
        const already = repeated.find(store.realDb, request.user!.id, hash);
        if (already) return already;
        const proposal = proposalId ? (store.realDb.prepare("SELECT id, summary, status FROM proposals WHERE id = ? AND operation = 'enter_census'").get(proposalId) as Row | undefined) : undefined;
        if (proposalId && !proposal) throw new Invalid("not_found");
        if (proposal && proposal.status !== "pending" && proposal.status !== "failed") throw new Invalid("already_decided");
        const preview = previewHousehold(store.realDb, entry, prefs);
        if (preview.fingerprint !== body.fingerprint) throw new Changed(preview);
        const result = await edit(
          store,
          request,
          reply,
          (db) => {
            const { personId, sourceId, householdId } = applyHousehold(db, entry, prefs);
            storePages(db, mediaDir, sourceId, pages);
            const saved = { personId, sourceId, householdId, revisionId: currentRevisionId() };
            if (proposal) {
              // Dans la même transaction : la proposition n'est acceptée que si tout est enregistré.
              db.prepare("UPDATE proposals SET status = 'accepted', decided_at = ?, decided_by = ?, result = ? WHERE id = ?").run(new Date().toISOString(), request.user!.username, JSON.stringify(saved), String(proposal.id));
              audit(db, { action: "proposal_accepted", userId: request.user!.id, username: request.user!.username, ip: request.ip, detail: { id: proposal.id, operation: "enter_census", summary: proposal.summary } });
            }
            return saved;
          },
          { kind: proposal ? "proposal" : "edit", summary: householdSummary(entry) },
        );
        if (!result || typeof result !== "object" || !("sourceId" in result)) return result;
        const kept = clearImported(store.realDb, importDir, pages);
        const answer = kept ? { ...result, importFileKept: true } : result;
        repeated.keep(store.realDb, request.user!.id, hash, answer);
        return answer;
      } catch (error) {
        return refuse(reply, error);
      }
    });
  };
