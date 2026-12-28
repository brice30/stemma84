/**
 * Naissances multiples : jumeaux, triplés… détectés d'après les dates.
 *
 * Même couple de parents, dates de naissance complètes et sûres, un jour d'écart au
 * plus (naissances autour de minuit). Une date approximative ou une année seule ne
 * compte pas ; deux enfants du même prénom et du même sexe sont plutôt un doublon.
 *
 * L'utilisateur peut confirmer une naissance détectée, l'écarter, ou en saisir une
 * que les dates ne montrent pas (table multiple_births) : ce qu'il a dit l'emporte.
 */
import type { DatabaseSync } from "node:sqlite";
import { fold, parseGedcomDate } from "@stemma84/core";
import { Invalid } from "../routes/edit.ts";
import { deleteRow, insertRow, updateRow } from "../tree/write.ts";
import { ancestorDistances, relations, rootKinship, type Graph, type Relations } from "./related.ts";
import { DEATH } from "./record.ts";

type Row = Record<string, unknown>;
export const BIRTH_STATUSES = ["detected", "confirmed", "dismissed"] as const;
export type BirthStatus = (typeof BIRTH_STATUSES)[number];
/** Enfants au plus d'une naissance saisie à la main. */
const MAX_MEMBERS = 10;

export interface MultipleBirth {
  /** Clé stable : les enfants, dans l'ordre de leurs identifiants. */
  key: string;
  familyId: string;
  status: BirthStatus;
  /** Les dates montrent cette naissance (sinon, elle vient de la saisie). */
  detected: boolean;
  members: string[];
}

/** Un même couple peut avoir deux unions enregistrées : ses enfants vont ensemble. */
function coupleKey(graph: Graph, familyId: string): string {
  const f = graph.families.get(familyId)!;
  return f.p1 && f.p2 ? [f.p1, f.p2].sort().join(" ") : familyId;
}

function detect(rel: Relations): { group: string[] }[] {
  const { graph } = rel;
  const siblings = new Map<string, string[]>();
  for (const [familyId, list] of graph.children) {
    const key = coupleKey(graph, familyId);
    siblings.set(key, [...(siblings.get(key) ?? []), ...list]);
  }
  for (const key of rel.births.keys()) if (!siblings.has(key)) rel.births.delete(key);
  const out: { group: string[] }[] = [];
  for (const [key, list] of siblings) {
    const dated = list.map((id) => ({ id, ...graph.persons.get(id)! })).filter((p) => p.birthDay !== null);
    const signature = dated.map((p) => `${p.id} ${p.birthDay} ${p.sex} ${p.given}`).join("|");
    let known = rel.births.get(key);
    if (known?.signature !== signature) {
      dated.sort((a, b) => a.birthDay! - b.birthDay! || (a.id < b.id ? -1 : 1));
      const groups: (typeof dated)[] = [];
      for (const p of dated) {
        const last = groups[groups.length - 1];
        if (!last || p.birthDay! - last[0]!.birthDay! > 1) groups.push([p]);
        // Même prénom, même sexe : la même personne saisie deux fois, sans doute.
        else if (!last.some((q) => q.sex === p.sex && fold(p.given) !== "" && fold(q.given) === fold(p.given))) last.push(p);
      }
      known = { signature, groups: groups.filter((g) => g.length > 1).map((g) => g.map((p) => p.id)) };
      rel.births.set(key, known);
    }
    for (const group of known.groups) out.push({ group });
  }
  return out;
}

const stored = (db: DatabaseSync) =>
  (db.prepare("SELECT id, status, member_ids FROM multiple_births WHERE deleted_at IS NULL ORDER BY created_at, id").all() as Row[]).map((r) => ({
    id: String(r.id),
    status: String(r.status) as BirthStatus,
    members: JSON.parse(String(r.member_ids)) as string[],
  }));

/** Toutes les naissances multiples, écartées comprises (`status`). */
export function multipleBirths(db: DatabaseSync): MultipleBirth[] {
  const rel = relations(db);
  const { graph } = rel;
  const rows = stored(db).map((r) => ({ ...r, members: r.members.filter((id) => graph.parentFamily.has(id)) }));
  const groups: Omit<MultipleBirth, "key" | "familyId">[] = detect(rel).map(({ group }) => ({ status: "detected", detected: true, members: group }));
  for (const row of rows) {
    if (row.members.length < 2) continue;
    // Des enfants qui n'ont plus les mêmes parents (filiation corrigée depuis) : cette saisie ne vaut plus.
    if (new Set(row.members.map((id) => coupleKey(graph, graph.parentFamily.get(id)!))).size > 1) continue;
    const same = groups.find((g) => g.members.some((id) => row.members.includes(id)));
    if (row.status === "dismissed") {
      // Un enfant de plus trouvé depuis : la question se repose.
      if (same?.status === "detected" && same.members.every((id) => row.members.includes(id))) same.status = "dismissed";
    } else if (same) {
      const extra = same.members.filter((id) => !row.members.includes(id));
      same.members = [...row.members, ...extra];
      same.status = extra.length ? "detected" : "confirmed";
    } else groups.push({ status: "confirmed", detected: false, members: row.members });
  }
  return groups.map((g) => ({ ...g, key: [...g.members].sort().join("+"), familyId: graph.parentFamily.get(g.members[0]!)! }));
}

/** Confirme, écarte, ou rend à la détection la naissance de ces enfants. */
export function setMultipleBirth(db: DatabaseSync, members: unknown, status: unknown): { key: string } {
  if (!Array.isArray(members) || members.some((m) => typeof m !== "string") || !BIRTH_STATUSES.includes(status as BirthStatus)) throw new Invalid();
  const ids = [...new Set(members as string[])].sort();
  if (ids.length < 2 || ids.length > MAX_MEMBERS) throw new Invalid("birth_members");
  const { graph } = relations(db);
  if (ids.some((id) => !graph.persons.has(id))) throw new Invalid("not_found");
  if (ids.some((id) => !graph.parentFamily.has(id)) || new Set(ids.map((id) => coupleKey(graph, graph.parentFamily.get(id)!))).size > 1) throw new Invalid("birth_parents");
  const [first, ...others] = stored(db).filter((r) => r.members.some((id) => ids.includes(id)));
  for (const r of others) deleteRow(db, "multiple_births", r.id);
  if (status === "detected") {
    if (first) deleteRow(db, "multiple_births", first.id);
  } else {
    const values = { status: status as string, member_ids: JSON.stringify(ids) };
    if (first) updateRow(db, "multiple_births", first.id, values);
    else insertRow(db, "multiple_births", values);
  }
  return { key: ids.join("+") };
}

/** Deux fiches réunies (persons/merge.ts) : la naissance suit la fiche gardée. */
export function repointBirths(db: DatabaseSync, from: string, to: string): void {
  for (const r of stored(db)) {
    if (!r.members.includes(from)) continue;
    const next = [...new Set(r.members.map((id) => (id === from ? to : id)))].sort();
    if (next.length < 2) deleteRow(db, "multiple_births", r.id);
    else updateRow(db, "multiple_births", r.id, { member_ids: JSON.stringify(next) });
  }
}

/** Année de naissance d'un groupe : celle du premier enfant daté, même approximative. */
function birthYears(db: DatabaseSync): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of db
    .prepare("SELECT person_id, date_sort FROM events WHERE type IN ('BIRT', 'CHR', 'BAPM') AND date_sort IS NOT NULL AND person_id IS NOT NULL AND deleted_at IS NULL ORDER BY type = 'BIRT' DESC")
    .all() as Row[]) {
    const y = Number(String(r.date_sort).slice(0, 4));
    if (y > 0 && !out.has(String(r.person_id))) out.set(String(r.person_id), y);
  }
  return out;
}

export type BirthBranch = "father" | "mother" | "own" | "other";

export type BirthSexes = "boys" | "girls" | "mixed" | "unknown";
const half = (y: number | null) => (y === null ? null : Math.floor(y / 50) * 50);

/** Chaque naissance multiple (sauf écartée) avec son demi-siècle, ses sexes et sa branche. */
export function describeBirths(db: DatabaseSync, births: MultipleBirth[], rootId: string | null, years = birthYears(db)) {
  const { graph } = relations(db);
  const rootUp = rootId && graph.persons.has(rootId) ? ancestorDistances(graph, rootId) : null;
  return births
    .filter((b) => b.status !== "dismissed")
    .map((birth) => {
      const s = birth.members.map((id) => graph.persons.get(id)!.sex);
      const sexes: BirthSexes = s.includes("M") && s.includes("F") ? "mixed" : s.every((x) => x === "M") ? "boys" : s.every((x) => x === "F") ? "girls" : "unknown";
      // Un ancêtre de l'individu principal parmi eux donne le lien le plus proche.
      const kins = rootUp ? birth.members.map((id) => rootKinship(graph, rootUp, rootId!, id)).filter((k) => k !== null) : [];
      const near = kins.sort((x, y) => x.up + x.down - y.up - y.down)[0];
      const branch: BirthBranch = near?.branch ?? "other";
      return { birth, sexes, branch, from: half(birth.members.map((id) => years.get(id)).find((y) => y !== undefined) ?? null), couple: coupleKey(graph, birth.familyId) };
    });
}

/** Statistiques des naissances multiples (les écartées ne comptent pas). */
export function birthStats(db: DatabaseSync, births: MultipleBirth[], rootId: string | null) {
  const { graph } = relations(db);
  const years = birthYears(db);
  const described = describeBirths(db, births, rootId, years);
  const kept = described.map((d) => d.birth);

  // Un accouchement par enfant, moins ceux nés ensemble.
  const inBirth = new Set(kept.flatMap((b) => b.members));
  const single = [...graph.parentFamily.keys()].filter((id) => !inBirth.has(id));
  const deliveries = single.length + kept.length;

  const periods = new Map<number | null, { multiple: number; deliveries: number }>();
  const count = (from: number | null, multiple: boolean) => {
    const p = periods.get(from) ?? { multiple: 0, deliveries: 0 };
    p.deliveries++;
    if (multiple) p.multiple++;
    periods.set(from, p);
  };
  for (const id of single) count(half(years.get(id) ?? null), false);
  for (const d of described) count(d.from, true);

  const sexes = { boys: 0, girls: 0, mixed: 0, unknown: 0 };
  const sizes: Record<string, number> = {};
  const branches: Record<BirthBranch, number> = { father: 0, mother: 0, own: 0, other: 0 };
  for (const { birth, sexes: s, branch } of described) {
    sizes[birth.members.length] = (sizes[birth.members.length] ?? 0) + 1;
    sexes[s]++;
    branches[branch]++;
  }

  // Survie à un an : seulement quand la naissance et le décès sont connus assez précisément.
  const deaths = new Map<string, string>();
  for (const r of db.prepare(`SELECT person_id, type, date_gedcom FROM events WHERE type IN (${DEATH.map(() => "?").join(",")}) AND date_gedcom IS NOT NULL AND person_id IS NOT NULL AND deleted_at IS NULL ORDER BY type = 'DEAT' DESC`).all(...DEATH) as Row[])
    if (!deaths.has(String(r.person_id))) deaths.set(String(r.person_id), String(r.date_gedcom));
  const survival = { known: 0, survived: 0, children: inBirth.size };
  for (const id of inBirth) {
    const day = graph.persons.get(id)!.birthDay;
    const death = parseGedcomDate(deaths.get(id));
    if (day === null || !death) continue;
    if (death.earliest !== null && death.earliest >= day + 365) survival.survived++;
    else if (death.latest === null || death.latest >= day + 365) continue;
    survival.known++;
  }

  const families = new Map<string, MultipleBirth[]>();
  for (const b of kept) families.set(coupleKey(graph, b.familyId), [...(families.get(coupleKey(graph, b.familyId)) ?? []), b]);
  return {
    births: kept.length,
    deliveries,
    share: deliveries ? kept.length / deliveries : 0,
    sizes,
    sexes,
    periods: [...periods].map(([from, p]) => ({ from, ...p })).sort((a, b) => (a.from ?? 9999) - (b.from ?? 9999)),
    branches: rootId && graph.persons.has(rootId) ? branches : null,
    survival,
    families: [...families.values()].filter((l) => l.length > 1).map((l) => ({ familyId: l[0]!.familyId, parents: [graph.families.get(l[0]!.familyId)!.p1, graph.families.get(l[0]!.familyId)!.p2].filter((x): x is string => x !== null), count: l.length })),
  };
}
