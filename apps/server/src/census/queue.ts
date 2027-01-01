/**
 * Les foyers proposés par l'IA, dans l'ordre où les vérifier : famille par famille, dans
 * une même commune, de la plus ancienne année à la plus récente. Une fiche choisie ou
 * créée en 1881 est ainsi déjà là pour reconnaître les mêmes personnes en 1886.
 *
 * Deux foyers sont de la même famille quand l'IA y désigne une même fiche.
 */
import type { DatabaseSync } from "node:sqlite";
import { fold } from "@stemma84/core";

type Row = Record<string, unknown>;
type Body = Record<string, unknown>;

export interface QueuedHousehold {
  id: string;
  sourceId: string | null;
  other: boolean;
  year: number | null;
  place: string | null;
}

export function censusQueue(db: DatabaseSync, waiting: ReadonlySet<string>): QueuedHousehold[] {
  const rows = (db.prepare("SELECT id, body FROM proposals WHERE operation = 'enter_census' AND status IN ('pending', 'failed') ORDER BY created_at, rowid").all() as Row[]).filter((r) => !waiting.has(String(r.id)));
  const placeName = db.prepare("SELECT name FROM places WHERE id = ?");
  const items = rows.map((r) => {
    const body = JSON.parse(String(r.body)) as Body;
    const members = Array.isArray(body.members) ? (body.members as Body[]) : [];
    const source = typeof body.sourceId === "string" ? body.sourceId : null;
    const name = typeof body.placeId === "string" ? placeName.get(body.placeId)?.name : body.placeName;
    return {
      people: members.map((m) => m.personId).filter((id): id is string => typeof id === "string" && id !== ""),
      surname: fold(String(members[0]?.surname ?? "")),
      item: { id: String(r.id), sourceId: source, other: body.otherHousehold === true, year: Number(/\d{4}/.exec(String(body.date ?? ""))?.[0]) || null, place: typeof name === "string" && name ? name : null },
    };
  });
  // Les familles d'une commune, rassemblées de proche en proche.
  const family = items.map((_, i) => i);
  const root = (i: number): number => (family[i] === i ? i : (family[i] = root(family[i]!)));
  const first = new Map<string, number>();
  items.forEach(({ people, item }, i) => {
    for (const id of people) {
      const key = `${fold(item.place ?? "")}\u0000${id}`;
      const known = first.get(key);
      if (known === undefined) first.set(key, i);
      else family[root(i)] = root(known);
    }
  });
  const groups = new Map<number, typeof items>();
  items.forEach((x, i) => groups.set(root(i), [...(groups.get(root(i)) ?? []), x]));
  const byYear = (list: typeof items) => list.sort((a, b) => (a.item.year ?? 9999) - (b.item.year ?? 9999));
  return [...groups.values()]
    .map(byYear)
    .sort((a, b) => fold(a[0]!.item.place ?? "~").localeCompare(fold(b[0]!.item.place ?? "~")) || a[0]!.surname.localeCompare(b[0]!.surname) || (a[0]!.item.year ?? 9999) - (b[0]!.item.year ?? 9999))
    .flat()
    .map((x) => x.item);
}
