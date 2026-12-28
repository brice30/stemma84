/**
 * Tous les individus de l'arbre et ce qui les relie, pour l'affichage
 * « Affichage complet » de l'écran Arbre :
 *
 *   GET /api/tree/full -> {refId, people, families: [{id, partners, children, marriageYear, marriagePlace}]}
 *   GET /api/tree/details -> {personne: dates complètes, lieux, professions, unions, enfants, parents, photo}
 *     (ce que les vignettes montrent en plus quand on zoome, lu seulement à ce moment-là)
 *
 * La disposition est faite par l'écran (apps/web/src/tree/fullTree.ts).
 */
import type { FastifyPluginAsync } from "fastify";
import { longDate, shortYear } from "@stemma84/core";
import type { Store } from "../db/store.ts";
import { BIRTH, DEATH, UNION } from "../persons/record.ts";
import { first, loadTree, personOf, type CompactPerson } from "./compact.ts";
import { readPreferences } from "./preferences.ts";
import { defaultRoot } from "./tree.ts";

export interface FullFamily {
  id: string;
  partners: string[];
  children: string[];
  marriageYear: string | null;
  marriagePlace: string | null;
}

export interface PersonDetails {
  birth: string | null;
  birthPlace: string | null;
  death: string | null;
  deathPlace: string | null;
  age: { n: number; approx: boolean } | null;
  occupations: string[];
  unions: { partner: string; date: string | null }[];
  children: number;
  parents: string[];
  portraitId: string | null;
}

const dateOf = (e: { dateGedcom: string | null } | null) => (e?.dateGedcom ? longDate(e.dateGedcom, false) : null);

export function personDetails(db: Store["db"]): Record<string, PersonDetails> {
  const data = loadTree(db);
  const name = (id: string | null) => {
    const p = id ? data.persons.get(id) : undefined;
    return p ? [p.given, p.surname.toUpperCase()].filter(Boolean).join(" ") : "";
  };
  const occupations = new Map<string, string[]>();
  for (const e of db.prepare("SELECT person_id, label FROM events WHERE type = 'OCCU' AND deleted_at IS NULL AND label IS NOT NULL AND person_id IS NOT NULL ORDER BY date_sort IS NULL, date_sort, created_at").all()) {
    const list = occupations.get(String(e.person_id)) ?? [];
    const label = String(e.label).trim();
    if (label && !list.includes(label)) occupations.set(String(e.person_id), [...list, label]);
  }
  const portraits = new Map(db.prepare("SELECT id, portrait_media_id AS media FROM persons WHERE deleted_at IS NULL AND portrait_media_id IS NOT NULL").all().map((p) => [String(p.id), String(p.media)]));
  const out: Record<string, PersonDetails> = {};
  for (const id of data.persons.keys()) {
    const events = data.personEvents.get(id);
    const [birth, death] = [first(events, BIRTH), first(events, DEATH)];
    const { ageAtDeath, ageApprox } = personOf(data, id);
    const families = data.familiesOf.get(id) ?? [];
    const unions = families
      .map((f) => {
        const { p1, p2 } = data.families.get(f)!;
        const event = first(data.familyEvents.get(f), UNION);
        return { partner: name(p1 === id ? p2 : p1), date: dateOf(event), sort: event?.dateSort ?? "9999" };
      })
      .filter((u) => u.partner || u.date)
      .sort((a, b) => a.sort.localeCompare(b.sort))
      .map(({ partner, date }) => ({ partner, date }));
    const origin = data.families.get(data.parentFamily.get(id) ?? "");
    out[id] = {
      birth: dateOf(birth),
      birthPlace: birth?.place ?? null,
      death: dateOf(death),
      deathPlace: death?.place ?? null,
      age: ageAtDeath === null ? null : { n: ageAtDeath, approx: ageApprox },
      occupations: occupations.get(id) ?? [],
      unions,
      children: new Set(families.flatMap((f) => data.children.get(f) ?? [])).size,
      parents: origin ? [name(origin.p1), name(origin.p2)].filter(Boolean) : [],
      portraitId: portraits.get(id) ?? null,
    };
  }
  return out;
}

export const fullTreeRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    app.get("/details", async () => personDetails(store.db));

    app.get("/full", async () => {
      const data = loadTree(store.db);
      const people: Record<string, CompactPerson> = {};
      for (const id of data.persons.keys()) people[id] = personOf(data, id);
      const families: FullFamily[] = [];
      for (const [id, f] of data.families) {
        const partners = [f.p1, f.p2].filter((x): x is string => x !== null);
        const children = [...new Set(data.children.get(id) ?? [])];
        if (partners.length + children.length < 2) continue;
        const marriage = first(data.familyEvents.get(id), UNION);
        families.push({ id, partners, children, marriageYear: marriage?.dateGedcom ? shortYear(marriage.dateGedcom) : null, marriagePlace: marriage?.place ?? null });
      }
      return { refId: defaultRoot(store.db, readPreferences(store).general.rootPersonId) ?? null, people, families };
    });
  };
