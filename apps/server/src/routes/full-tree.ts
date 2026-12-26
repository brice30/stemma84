/**
 * Tous les individus de l'arbre et ce qui les relie, pour l'affichage
 * « Affichage complet » de l'écran Arbre :
 *
 *   GET /api/tree/full -> {refId, people, families: [{id, partners, children, marriageYear, marriagePlace}]}
 *
 * La disposition est faite par l'écran (apps/web/src/tree/fullTree.ts).
 */
import type { FastifyPluginAsync } from "fastify";
import { shortYear } from "@stemma84/core";
import type { Store } from "../db/store.ts";
import { UNION } from "../persons/record.ts";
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

export const fullTreeRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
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
