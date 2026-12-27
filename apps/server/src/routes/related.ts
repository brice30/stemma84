/**
 * Couples apparentés, croisements entre branches et naissances multiples, sous
 * /api/related (lecture pour tous, depuis la copie expurgée pour un lecteur).
 *
 *   GET  /marks          ce qu'il faut pour les repères des écrans : unions apparentées et
 *                        leur degré, croisements, naissances multiples, personnes issues
 *                        d'un couple apparenté
 *   GET  /couples        les couples apparentés : lien, degrés, ancêtres, coefficient,
 *                        date et lieu de l'union, et tous les chemins
 *   GET  /couples/:id    un seul couple (identifiant de l'union), pour le schéma
 *   GET  /crossings      les croisements avec l'individu principal (ou ?root=…)
 *   GET  /births         les naissances multiples (écartées comprises) et leurs statistiques
 *   GET  /persons/:id/birth   la naissance multiple d'une personne, ou null (pour sa fiche)
 *   POST /births         { members, status } confirme (confirmed), écarte (dismissed) ou
 *                        rend à la détection (detected) ; propriétaire et éditeurs
 *
 * Les calculs sont dans persons/related.ts et persons/births.ts.
 */
import type { FastifyPluginAsync } from "fastify";
import type { DatabaseSync } from "node:sqlite";
import { coupleKinshipName, dyadicFraction, multipleBirthName, placeShortLabel, rootKinshipName } from "@stemma84/core";
import type { Store } from "../db/store.ts";
import { UNION } from "../persons/record.ts";
import { birthStats, multipleBirths, setMultipleBirth, type MultipleBirth } from "../persons/births.ts";
import { ancestorDistances, relations, type Crossing, type RelatedCouple, type RootKinship } from "../persons/related.ts";
import { edit } from "./edit.ts";
import { readPreferences } from "./preferences.ts";

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));

export interface PersonBrief {
  id: string;
  given: string;
  surname: string;
  sex: string;
  years: string;
}

/** Noms et années, lus à la demande et une seule fois par personne. */
function briefs(db: DatabaseSync) {
  const { graph } = relations(db);
  const events = db.prepare(
    "SELECT type, date_sort FROM events WHERE person_id = ? AND type IN ('BIRT','CHR','BAPM','DEAT','BURI','CREM') AND date_sort IS NOT NULL AND deleted_at IS NULL ORDER BY type IN ('BIRT','DEAT') DESC",
  );
  const people: Record<string, PersonBrief> = {};
  const add = (id: string) => {
    if (people[id]) return people[id];
    const p = graph.persons.get(id)!;
    const rows = events.all(id) as Row[];
    const year = (types: string[]) => str(rows.find((r) => types.includes(String(r.type)))?.date_sort)?.slice(0, 4).replace(/^0+/, "") ?? null;
    const [b, d] = [year(["BIRT", "CHR", "BAPM"]), year(["DEAT", "BURI", "CREM"])];
    return (people[id] = { id, given: p.given, surname: p.surname, sex: p.sex, years: b || d ? `${b ?? "?"} – ${d ?? ""}`.trim() : "" });
  };
  return { people, add };
}

/** Date et lieu de l'union : le mariage, sinon le PACS, le contrat… */
function unionPlaces(db: DatabaseSync) {
  const query = db.prepare(
    `SELECT e.type, e.date_sort, p.name, p.department_code, p.country FROM events e LEFT JOIN places p ON p.id = e.place_id
     WHERE e.family_id = ? AND e.deleted_at IS NULL AND e.type IN (${UNION.map(() => "?").join(",")})`,
  );
  return (familyId: string) => {
    const rows = (query.all(familyId, ...UNION) as Row[]).sort((a, b) => UNION.indexOf(String(a.type)) - UNION.indexOf(String(b.type)));
    const year = Number(String(rows.find((r) => r.date_sort)?.date_sort ?? "").slice(0, 4)) || null;
    const place = rows.find((r) => r.name);
    return {
      year,
      place: place ? placeShortLabel({ name: String(place.name), departmentCode: str(place.department_code) ?? undefined, country: str(place.country) ?? undefined }) : null,
    };
  };
}

/** « 3 » ou « du 2e au 3e degré » : le degré canonique, et l'autre branche si elle est plus courte. */
const degreesOf = (up: number, down: number) => ({ civil: up + down, canonical: Math.max(up, down), canonicalOther: up === down ? null : Math.min(up, down) });

function coupleView(db: DatabaseSync, c: RelatedCouple, add: (id: string) => PersonBrief, union: ReturnType<typeof unionPlaces>) {
  const { graph } = relations(db);
  const near = c.links[0]!;
  const senior = near.up <= near.down ? c.a : c.b;
  for (const id of [c.a, c.b, ...c.links.flatMap((l) => [...l.ancestors, ...l.pathA, ...l.pathB])]) add(id);
  return {
    familyId: c.familyId,
    a: c.a,
    b: c.b,
    /** Le lien en clair, en français ; l'écran le nomme dans sa langue. */
    kinship: coupleKinshipName(near.up, near.down, near.half, graph.persons.get(senior)!.sex),
    seniorSex: graph.persons.get(senior)!.sex,
    up: near.up,
    down: near.down,
    half: near.half,
    ...degreesOf(near.up, near.down),
    coefficient: c.coefficient,
    coefficientText: dyadicFraction(c.coefficient),
    ...union(c.familyId),
    links: c.links.map((l) => ({ ...l, ...degreesOf(l.up, l.down) })),
    truncated: c.truncated,
    children: graph.children.get(c.familyId)?.length ?? 0,
  };
}

export function relatedCouples(db: DatabaseSync) {
  const { people, add } = briefs(db);
  const union = unionPlaces(db);
  const couples = [...relations(db).couples.values()].map((c) => coupleView(db, c, add, union));
  couples.sort((x, y) => x.civil - y.civil || (x.year ?? 9999) - (y.year ?? 9999));
  return { couples, people };
}

export function crossingsOf(db: DatabaseSync, rootId: string | null) {
  const { people, add } = briefs(db);
  const union = unionPlaces(db);
  const { graph } = relations(db);
  const kin = (k: RootKinship, id: string) => {
    if (k.via) add(k.via);
    if (k.peer) add(k.peer);
    return { ...k, kinship: rootKinshipName(k.up, k.down, k.half, graph.persons.get(id)!.sex, k.peer && graph.persons.get(k.peer)!.sex) };
  };
  const view = (c: Crossing) => {
    add(c.a);
    add(c.b);
    return { familyId: c.familyId, a: c.a, b: c.b, kinA: kin(c.kinA, c.a), kinB: kin(c.kinB, c.b), ...union(c.familyId) };
  };
  const crossings = rootId ? relations(db).crossings(rootId).map(view) : [];
  if (rootId && graph.persons.has(rootId)) add(rootId);
  return { rootId, crossings, people };
}

export function birthsView(db: DatabaseSync, rootId: string | null) {
  const { people, add } = briefs(db);
  const { graph } = relations(db);
  const births = multipleBirths(db);
  const view = (b: MultipleBirth) => {
    const f = graph.families.get(b.familyId)!;
    const members = b.members.map(add);
    const parents = [f.p1, f.p2].filter((x): x is string => x !== null);
    parents.forEach(add);
    return { ...b, name: multipleBirthName(members.map((m) => m.sex)), parents };
  };
  const list = births.map(view);
  const year = (b: { members: string[] }) => Number(people[b.members[0]!]!.years.slice(0, 4)) || 9999;
  list.sort((x, y) => year(x) - year(y));
  return { births: list, stats: birthStats(db, births, rootId), people };
}

/** Résumé pour le tableau de bord (et tree_overview de l'accès IA). */
export function relatedSummary(db: DatabaseSync, rootId: string | null) {
  const couples = [...relations(db).couples.values()];
  const byDegree = new Map<number, number>();
  for (const c of couples) byDegree.set(c.links[0]!.up + c.links[0]!.down, (byDegree.get(c.links[0]!.up + c.links[0]!.down) ?? 0) + 1);
  return {
    couples: couples.length,
    byCivilDegree: [...byDegree].map(([degree, count]) => ({ degree, count })).sort((a, b) => a.degree - b.degree),
    crossings: rootId ? relations(db).crossings(rootId).length : 0,
    multipleBirths: birthStats(db, multipleBirths(db), rootId),
  };
}

export const relatedRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    /** L'individu principal choisi, comme au tableau de bord ; sans lui, ni croisement ni « ×2 ». */
    const root = () => {
      const id = readPreferences(store).general.rootPersonId;
      return id && relations(store.db).graph.persons.has(id) ? id : null;
    };

    app.get("/marks", async () => {
      const db = store.db;
      const rel = relations(db);
      const rootId = root();
      const couples: Record<string, number> = {};
      const relatedSpouses = new Set<string>();
      const fromRelated = new Set<string>();
      for (const c of rel.couples.values()) {
        couples[c.familyId] = c.links[0]!.up + c.links[0]!.down;
        relatedSpouses.add(c.a).add(c.b);
        for (const child of rel.graph.children.get(c.familyId) ?? []) fromRelated.add(child);
      }
      const births = multipleBirths(db)
        .filter((b) => b.status !== "dismissed")
        .map((b) => ({ members: b.members, status: b.status, sexes: b.members.map((id) => rel.graph.persons.get(id)!.sex) }));
      // Combien de fois chaque ancêtre de l'individu principal figure dans son ascendance (1 : non cité).
      const repeats: Record<string, number> = {};
      if (rootId && rel.graph.persons.has(rootId)) {
        const times = new Map([[rootId, 1]]);
        const byRank = [...ancestorDistances(rel.graph, rootId).keys()].sort((a, b) => rel.graph.rank.get(b)! - rel.graph.rank.get(a)!);
        for (const id of byRank) for (const p of rel.graph.parents.get(id)!) times.set(p, (times.get(p) ?? 0) + times.get(id)!);
        for (const [id, n] of times) if (n > 1) repeats[id] = n;
      }
      return {
        rootId,
        couples,
        crossings: rootId ? rel.crossings(rootId).map((c) => c.familyId) : [],
        relatedSpouses: [...relatedSpouses],
        fromRelated: [...fromRelated],
        births,
        repeats,
      };
    });

    app.get("/couples", async () => relatedCouples(store.db));

    app.get<{ Params: { id: string } }>("/couples/:id", async (request, reply) => {
      const db = store.db;
      const couple = relations(db).couples.get(request.params.id);
      if (!couple) return reply.code(404).send({ error: "not_found" });
      const { people, add } = briefs(db);
      return { couple: coupleView(db, couple, add, unionPlaces(db)), people };
    });

    app.get<{ Querystring: { root?: string } }>("/crossings", async (request) => crossingsOf(store.db, request.query.root || root()));

    app.get("/births", async () => birthsView(store.db, root()));

    app.get<{ Params: { id: string } }>("/persons/:id/birth", async (request) => {
      const db = store.db;
      const birth = multipleBirths(db).find((b) => b.members.includes(request.params.id));
      if (!birth) return { birth: null };
      const { add } = briefs(db);
      return { birth: { members: birth.members.map(add), status: birth.status, detected: birth.detected } };
    });

    app.post("/births", async (request, reply) => edit(store, request, reply, (db, body) => setMultipleBirth(db, body.members, body.status)));
  };
