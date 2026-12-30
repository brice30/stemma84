/**
 * Témoins et voisins qui reviennent : des pistes, rien de plus.
 *
 *   GET /api/entourage[?personId=…]
 *
 *   - witnesses : une personne témoin, parrain, marraine ou déclarant dans au
 *     moins deux actes d'un même foyer (un couple, ses actes et ceux de ses
 *     enfants), sans en faire partie. L'officiant est écarté : le maire ou le
 *     curé reviendraient partout. Un seul acte suffit quand cette personne porte
 *     le nom d'un des conjoints, ou une de ses variantes, sans lui être liée
 *     dans l'arbre (sameName).
 *   - neighbours : des personnes de foyers différents à la même commune et à la
 *     même adresse (naissances, décès, recensements, résidences). Les mariages
 *     et les baptêmes sont écartés (mairie, église), comme les adresses qui
 *     désignent un lieu public.
 *
 * Aucun lien de parenté n'est déduit ni proposé. `linked` dit seulement que
 * l'arbre relie déjà les personnes.
 */
import type { FastifyPluginAsync } from "fastify";
import type { DatabaseSync } from "node:sqlite";
import { fold, longDate } from "@stemma84/core";
import type { Store } from "../db/store.ts";
import { surnameVariants } from "../persons/surnames.ts";
import { kinship } from "./kinship.ts";

const ROLES = ["witness", "godfather", "godmother", "declarant"];
const HOME_TYPES = ["BIRT", "DEAT", "CENS", "RESI"];
/** Une « adresse » qui est un lieu public ne rapproche personne. */
const PUBLIC_PLACE = /\b(mairie|maison commune|hotel de ville|hopital|hospice|eglise|clinique|maternite|prison|caserne)\b/;
const MAX_LEADS = 300;

type Row = Record<string, string | null>;
export interface EntourageAct {
  eventId: string;
  type: string;
  label: string | null;
  date: string | null;
  dateSort: string | null;
  /** De qui est l'acte. */
  people: { id: string; name: string }[];
  /** Pour un témoin : son rôle. */
  role?: string;
}
export interface WitnessLead {
  person: { id: string; name: string };
  family: { id: string; name: string }[];
  linked: boolean;
  /** Porte le nom d'un des conjoints, ou une variante confirmée. */
  sameName: boolean;
  acts: EntourageAct[];
}
export interface NeighbourLead {
  place: string;
  detail: string;
  people: { id: string; name: string }[];
  linked: boolean;
  acts: EntourageAct[];
}

export function entourage(db: DatabaseSync, only: string | null = null): { witnesses: WitnessLead[]; neighbours: NeighbourLead[] } {
  const all = (sql: string) => db.prepare(sql).all() as Row[];
  const names = new Map<string, string>();
  for (const n of all("SELECT person_id AS id, given, surname FROM person_names WHERE deleted_at IS NULL ORDER BY position DESC"))
    names.set(n.id!, [n.surname?.toUpperCase(), n.given].filter(Boolean).join(" ") || "?");
  const variants = surnameVariants(db);
  const surnames = new Map(all("SELECT person_id AS id, surname FROM person_names WHERE deleted_at IS NULL AND position = 0").map((n) => [n.id!, variants.key(n.surname ?? "")]));
  const alive = new Set(all("SELECT id FROM persons WHERE deleted_at IS NULL").map((p) => p.id!));
  const person = (id: string) => ({ id, name: names.get(id) ?? "?" });

  const families = new Map<string, { partners: string[]; children: string[] }>();
  for (const f of all("SELECT id, partner1_id AS a, partner2_id AS b FROM families WHERE deleted_at IS NULL ORDER BY created_at, rowid"))
    families.set(f.id!, { partners: [f.a, f.b].filter((p): p is string => Boolean(p) && alive.has(p!)), children: [] });
  for (const c of all("SELECT family_id AS f, child_id AS c FROM family_children WHERE deleted_at IS NULL"))
    if (alive.has(c.c!)) families.get(c.f!)?.children.push(c.c!);

  const events = all(
    `SELECT e.id, e.type, e.label, e.person_id, e.family_id, e.date_gedcom, e.date_sort, e.place_id, e.place_detail, p.name AS place_name
     FROM events e LEFT JOIN places p ON p.id = e.place_id WHERE e.deleted_at IS NULL`,
  ).filter((e) => (e.person_id ? alive.has(e.person_id) : families.has(e.family_id ?? "")));
  const actOf = (e: Row): EntourageAct => ({
    eventId: e.id!,
    type: e.type!,
    label: e.label ?? null,
    date: longDate(e.date_gedcom ?? null) ?? e.date_gedcom ?? null,
    dateSort: e.date_sort ?? null,
    people: (e.person_id ? [e.person_id] : families.get(e.family_id!)!.partners).map(person),
  });
  const byDate = (a: EntourageAct, b: EntourageAct) => (a.dateSort ?? "9999").localeCompare(b.dateSort ?? "9999");
  /** L'arbre relie-t-il déjà ces deux personnes ? */
  const related = new Map<string, boolean>();
  const linked = (a: string, b: string) => {
    const key = a < b ? `${a} ${b}` : `${b} ${a}`;
    if (!related.has(key)) related.set(key, kinship(db, a, b).kind !== "none");
    return related.get(key)!;
  };

  // --- Témoins qui reviennent dans un même foyer.
  const participants = new Map<string, Row[]>();
  for (const p of all("SELECT event_id, person_id, role FROM event_participants WHERE deleted_at IS NULL"))
    if (ROLES.includes(p.role!) && alive.has(p.person_id!)) participants.set(p.event_id!, [...(participants.get(p.event_id!) ?? []), p]);
  const byOwner = new Map<string, Row[]>();
  for (const e of events) {
    const key = e.person_id ?? e.family_id!;
    byOwner.set(key, [...(byOwner.get(key) ?? []), e]);
  }
  const witnesses: WitnessLead[] = [];
  for (const [familyId, f] of families) {
    const household = new Set([...f.partners, ...f.children]);
    // Les actes du foyer : ceux du couple, des enfants, et des parents hormis leur propre naissance.
    const acts = [
      ...(byOwner.get(familyId) ?? []),
      ...f.children.flatMap((c) => byOwner.get(c) ?? []),
      ...f.partners.flatMap((p) => (byOwner.get(p) ?? []).filter((e) => !["BIRT", "BAPM", "CHR"].includes(e.type!))),
    ];
    const found = new Map<string, Map<string, EntourageAct>>();
    for (const e of acts)
      for (const p of participants.get(e.id!) ?? []) {
        if (household.has(p.person_id!)) continue;
        const mine = found.get(p.person_id!) ?? new Map<string, EntourageAct>();
        mine.set(e.id!, { ...actOf(e), role: p.role! });
        found.set(p.person_id!, mine);
      }
    for (const [id, mine] of found) {
      if (only && id !== only && !household.has(only)) continue;
      const sameName = Boolean(surnames.get(id)) && f.partners.some((p) => surnames.get(p) === surnames.get(id));
      if (mine.size < 2 && !sameName) continue;
      const known = f.partners.some((p) => linked(id, p));
      if (mine.size < 2 && known) continue;
      witnesses.push({ person: person(id), family: f.partners.map(person), linked: known, sameName, acts: [...mine.values()].sort(byDate) });
    }
  }

  // --- Voisins : la même adresse pour des foyers différents.
  const sameHome = (a: string, b: string) => [...families.values()].some((f) => [a, b].every((x) => f.partners.includes(x) || f.children.includes(x)));
  const places = new Map<string, Row[]>();
  for (const e of events) {
    if (!e.person_id || !e.place_id || !HOME_TYPES.includes(e.type!)) continue;
    const detail = fold(e.place_detail ?? "").replace(/[-'’,.\s]+/g, " ").trim();
    if (!detail || PUBLIC_PLACE.test(detail)) continue;
    const key = `${e.place_id} ${detail}`;
    places.set(key, [...(places.get(key) ?? []), e]);
  }
  const neighbours: NeighbourLead[] = [];
  for (const list of places.values()) {
    const people = [...new Set(list.map((e) => e.person_id!))];
    // Des personnes d'au moins deux foyers : sinon c'est une famille chez elle.
    if (!people.some((a) => people.some((b) => a !== b && !sameHome(a, b)))) continue;
    if (only && !people.includes(only)) continue;
    const strangers = people.flatMap((a, i) => people.slice(i + 1).filter((b) => !sameHome(a, b)).map((b) => [a, b] as const));
    neighbours.push({
      place: list[0]!.place_name!,
      detail: list[0]!.place_detail!,
      people: people.map(person),
      // Entre foyers : « déjà liés » seulement si l'arbre les relie tous.
      linked: people.length <= 12 && strangers.every(([a, b]) => linked(a, b)),
      acts: list.map(actOf).sort(byDate),
    });
  }

  // Les plus répétées d'abord, les pistes encore inconnues de l'arbre avant les autres.
  const order = (a: { linked: boolean; acts: unknown[] }, b: { linked: boolean; acts: unknown[] }) => Number(a.linked) - Number(b.linked) || b.acts.length - a.acts.length;
  return { witnesses: witnesses.sort(order).slice(0, MAX_LEADS), neighbours: neighbours.sort(order).slice(0, MAX_LEADS) };
}

export const entourageRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    app.get<{ Querystring: { personId?: string } }>("/", async (request) => entourage(store.db, request.query.personId ?? null));
  };
