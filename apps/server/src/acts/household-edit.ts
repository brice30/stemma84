/**
 * Corriger un foyer recensé déjà enregistré : il garde son identité, sa source et ses
 * images ; seul ce qui change est réécrit, dans une seule révision qui s'annule.
 *
 *   - Ce que le foyer avait écrit sur une fiche (événement CENS, métier) suit la
 *     correction. Une valeur changée depuis à la main ne bouge pas.
 *   - Une fiche qui quitte le foyer perd ce que le foyer lui avait donné : son
 *     recensement, ses métiers et sa naissance estimée, s'ils ne s'appuient que sur ce
 *     recensement. Ce qui existait avant, ou qui a servi depuis, reste, sans la citation.
 *   - Une fiche ou un lien de parenté n'est jamais supprimé : un avertissement le dit.
 */
import type { DatabaseSync } from "node:sqlite";
import { birthFromAge, fold, splitOccupations } from "@stemma84/core";
import { deleteRow, exists, updateRow, type Values } from "../tree/write.ts";
import { deleteEvent, Invalid } from "../routes/edit.ts";
import { BIRTH } from "../persons/record.ts";
import { householdOf, readHouseholds } from "../census/households.ts";
import type { HouseholdMember, HouseholdWarning } from "./household.ts";

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));

/** Ce qui peut s'attacher à un événement, hors citations. */
const ATTACHED = ["event_participants", "media_links", "research_tasks", "corrections"];

/** La note que le foyer écrit sur l'événement Recensement. */
export const relationNote = (relation: string | null, head: boolean): string | null => (head ? "Chef de ménage" : relation ? `Lien avec le chef de ménage : ${relation}` : null);
const estimate = (age: string | null, birthYear: number | null, date: string): string | null => (birthYear ? String(birthYear) : birthFromAge(age, date));

export interface Corrected {
  date: string;
  sort: string;
  placeId: string | null;
  placeDetail: string | null;
  members: HouseholdMember[];
}

export class HouseholdCorrection {
  readonly household: Row;
  readonly lines: Row[];
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync, id: string) {
    this.db = db;
    const h = db.prepare("SELECT * FROM census_households WHERE id = ? AND deleted_at IS NULL").get(id) as Row | undefined;
    if (!h) throw new Invalid("household_not_found");
    this.household = h;
    this.lines = db.prepare("SELECT * FROM census_lines WHERE household_id = ? AND deleted_at IS NULL ORDER BY position").all(id) as Row[];
  }

  /** La ligne est née avec ce foyer (les nouvelles fiches, juste avant lui), ou après. */
  private created(table: string, row: Row): boolean {
    return (
      String(row.created_at) >= String(this.household.created_at) ||
      this.db
        .prepare(
          `SELECT 1 FROM change_log mine JOIN change_log home ON home.revision_id = mine.revision_id AND home.table_name = 'census_households' AND home.row_id = ?
           WHERE mine.table_name = ? AND mine.row_id = ? AND mine.seq = (SELECT MIN(seq) FROM change_log WHERE table_name = mine.table_name AND row_id = mine.row_id) AND mine.previous IS NULL AND home.seq = (SELECT MIN(seq) FROM change_log WHERE table_name = 'census_households' AND row_id = home.row_id)`,
        )
        .get(String(this.household.id), table, String(row.id)) !== undefined
    );
  }
  private lineOf = (personId: string): Row | undefined => this.lines.find((l) => l.person_id === personId);
  private event = (id: unknown): Row | undefined => (id ? (this.db.prepare("SELECT * FROM events WHERE id = ? AND deleted_at IS NULL").get(String(id)) as Row | undefined) : undefined);
  private citation = (eventId: string): Row | undefined => this.db.prepare("SELECT id FROM citations WHERE event_id = ? AND source_id = ? AND deleted_at IS NULL").get(eventId, String(this.household.source_id)) as Row | undefined;

  /** L'événement est né avec ce foyer (ou après), et rien d'autre ne s'appuie dessus. */
  private onlyOurs(e: Row): boolean {
    const id = String(e.id);
    return (
      this.created("events", e) &&
      !this.db.prepare("SELECT 1 FROM citations WHERE event_id = ? AND source_id <> ? AND deleted_at IS NULL").get(id, String(this.household.source_id)) &&
      ATTACHED.every((table) => !this.db.prepare(`SELECT 1 FROM ${table} WHERE event_id = ? AND deleted_at IS NULL`).get(id))
    );
  }

  /** L'événement CENS que cette fiche a déjà dans ce foyer. */
  censusEvent(personId: string): string | null {
    const e = this.event(this.lineOf(personId)?.event_id);
    return e ? String(e.id) : null;
  }
  /** Le foyer a déjà donné ce métier à cette fiche : s'il n'y est plus, c'est qu'on l'a retiré. */
  hadOccupation(personId: string, label: string): boolean {
    return splitOccupations(str(this.lineOf(personId)?.occupation)).some((o) => fold(o) === fold(label));
  }
  /** Cette naissance n'est que l'estimation que ce foyer avait donnée. */
  isOurEstimate(personId: string, birth: Row): boolean {
    const l = this.lineOf(personId);
    if (!l) return false;
    const e = this.event(birth.id);
    return Boolean(e && e.type === "BIRT" && !e.place_id && e.date_gedcom === estimate(str(l.age), l.birth_year === null ? null : Number(l.birth_year), String(this.household.date_gedcom)) && this.citation(String(e.id)) && this.onlyOurs(e));
  }

  /** Retire la citation du recensement, et l'événement s'il ne venait que de lui. Rend vrai s'il reste. */
  private release(e: Row, untouched = true): boolean {
    if (untouched && this.onlyOurs(e)) {
      deleteEvent(this.db, String(e.id));
      return false;
    }
    const c = this.citation(String(e.id));
    if (c) deleteRow(this.db, "citations", String(c.id));
    return true;
  }

  /** Fait suivre ce que le foyer avait écrit sur ses fiches ; rend ce qu'il faut signaler. */
  apply(next: Corrected, nameOf: (id: string) => string): HouseholdWarning[] {
    const warnings: HouseholdWarning[] = [];
    const { db, household: h } = this;
    const before = { date_gedcom: h.date_gedcom, place_id: h.place_id, place_detail: h.place_detail };
    this.lines.forEach((l, i) => {
      const personId = str(l.person_id);
      if (!personId || !exists(db, "persons", personId)) return;
      const m = next.members.find((x) => x.personId === personId);
      const event = this.event(l.event_id);
      const written: Row = { ...before, age: l.age, notes: relationNote(str(l.relation), i === 0) };
      const occupations = (label: string) =>
        (db.prepare("SELECT * FROM events WHERE person_id = ? AND type = 'OCCU' AND date_gedcom = ? AND deleted_at IS NULL").all(personId, String(h.date_gedcom)) as Row[]).filter((e) => fold(str(e.label) ?? "") === fold(label) && this.citation(String(e.id)));
      const same = (e: Row, column: string) => str(e[column]) === str(written[column]);

      if (!m) {
        if (event && this.release(event, Object.keys(written).every((c) => same(event, c)))) warnings.push({ code: "census_event_left", name: nameOf(personId) });
        for (const label of splitOccupations(str(l.occupation))) for (const e of occupations(label)) this.release(e);
        const births = db.prepare(`SELECT id, type FROM events WHERE person_id = ? AND deleted_at IS NULL AND type IN (${BIRTH.map(() => "?").join(",")})`).all(personId, ...BIRTH) as Row[];
        for (const b of births) if (this.isOurEstimate(personId, b)) this.release(this.event(b.id)!);
        // Sa fiche ou ses liens datent de cette saisie : ils restent, mais il faut le dire.
        const recent = (table: string, where: string) => (db.prepare(`SELECT id, created_at FROM ${table} WHERE ${where} AND deleted_at IS NULL`).all(personId) as Row[]).some((r) => this.created(table, r));
        if (recent("persons", "id = ?1") || recent("family_children", "child_id = ?1") || recent("families", "?1 IN (partner1_id, partner2_id)")) warnings.push({ code: "census_left", name: nameOf(personId) });
        return;
      }

      const index = next.members.indexOf(m);
      const now: Row = { date_gedcom: next.date, place_id: next.placeId, place_detail: next.placeDetail, age: m.age, notes: relationNote(m.relation, index === 0) };
      if (event) {
        const v: Values = {};
        for (const c of Object.keys(now)) if (str(now[c]) !== str(written[c]) && same(event, c)) v[c] = str(now[c]);
        // D'autres notes ont pu s'ajouter autour de la nôtre.
        const [old, note, notes] = [str(written.notes), str(now.notes), str(event.notes)];
        if (v.notes === undefined && old !== note && old && notes?.split("\n").includes(old)) v.notes = notes.split("\n").flatMap((x) => (x !== old ? [x] : note ? [note] : [])).join("\n") || null;
        if (v.date_gedcom) v.date_sort = next.sort;
        if (Object.keys(v).length) updateRow(db, "events", String(event.id), v);
        if (Object.keys(now).some((c) => c !== "notes" && str(now[c]) !== str(written[c]) && v[c] === undefined && str(event[c]) !== str(now[c]))) warnings.push({ code: "census_kept", name: nameOf(personId) });
      }
      const labels = splitOccupations(m.occupation).map(fold);
      for (const label of splitOccupations(str(l.occupation)))
        for (const e of occupations(label)) {
          if (!labels.includes(fold(label))) this.release(e);
          else {
            const v: Values = { ...(next.date !== h.date_gedcom ? { date_gedcom: next.date, date_sort: next.sort } : {}), ...(m.age !== str(l.age) && str(e.age) === str(l.age) ? { age: m.age } : {}) };
            if (Object.keys(v).length) updateRow(db, "events", String(e.id), v);
          }
        }
    });
    return warnings;
  }
}

/** Un foyer à rouvrir dans l'écran de vérification ; null s'il n'existe pas. */
export function householdToEdit(db: DatabaseSync, key: string) {
  const h = householdOf(readHouseholds(db), key);
  if (!h) return null;
  // Un événement de couple ne tient pas dans une ligne de foyer : on ne peut pas le compléter ainsi.
  if (!h.householdId && h.members.some((m) => m.eventId && !db.prepare("SELECT 1 FROM events WHERE id = ? AND person_id IS NOT NULL").get(m.eventId))) return null;
  const proposal = h.householdId ? (db.prepare("SELECT body FROM proposals WHERE operation = 'enter_census' AND status = 'accepted' AND json_extract(result, '$.householdId') = ?").get(h.householdId) as Row | undefined) : undefined;
  /** Les fiches que l'IA avait désignées, retrouvées par le nom de la ligne. */
  const hints = proposal ? ((JSON.parse(String(proposal.body)) as { members?: Row[] }).members ?? []).filter((m) => m.personId && exists(db, "persons", String(m.personId))) : [];
  const named = (m: { given?: unknown; surname?: unknown }) => fold(`${str(m.given) ?? ""} ${str(m.surname) ?? ""}`);
  return {
    key: h.key,
    householdId: h.householdId,
    sourceId: h.sourceId,
    date: h.date,
    place: h.place,
    placeDetail: h.placeDetail,
    notes: h.notes,
    previous: h.previous,
    members: h.members.map((m) => {
      const at = hints.findIndex((x) => named(x) === named(m));
      const hint = at < 0 ? null : str(hints.splice(at, 1)[0]!.personId);
      const n = m.personId ? (db.prepare("SELECT given, surname FROM person_names WHERE person_id = ? AND position = 0 AND deleted_at IS NULL").get(m.personId) as Row | undefined) : undefined;
      return { personId: m.personId, personName: n ? `${String(n.surname).toUpperCase()} ${n.given}`.trim() : "", given: m.given, surname: m.surname, sex: m.sex, age: m.age, birthYear: m.birthYear, occupation: m.occupation, relation: m.relation, hintId: hint };
    }),
  };
}
/** Un recensement saisi fiche par fiche dont la source a déjà un foyer : le sien sera un autre foyer de la même page. */
export const sourceHasHousehold = (db: DatabaseSync, sourceId: string | null): boolean => sourceId !== null && db.prepare("SELECT 1 FROM census_households WHERE source_id = ? AND deleted_at IS NULL").get(sourceId) !== undefined;
