/**
 * Family links (owner and editors).
 *
 *   POST  /api/persons/:id/relatives   adds a father, mother, partner, child
 *         or sibling to the person: an existing person {personId}, or a new
 *         one {newPerson: {given, surname, sex}}. Creates the couple when
 *         needed. -> {personId, familyId}
 *   PATCH /api/families/:id            kind of union {kind}
 *   DELETE /api/families/:id           deletes an empty union (persons/empty-unions.ts);
 *         refused (union_not_empty) as soon as it holds anything.
 *   POST  /api/families/:id/unlink     takes a person out of the couple, as
 *         partner or as child {personId}; a couple left with nobody is deleted.
 *
 *   POST  /api/families/:id/merge      joins to this couple another couple made
 *         of the same two people {familyId}; children, events, notes and
 *         sources are kept, and the other couple is deleted.
 *
 * Completing a couple (a father, a mother or a partner put in the free place)
 * may give two couples of the same two people: they are joined at once.
 *
 * Checks: nobody becomes their own ancestor, no link is made twice, and a
 * person has one father and one mother in a given family.
 */
import type { FastifyPluginAsync } from "fastify";
import type { DatabaseSync } from "node:sqlite";
import type { Preferences } from "@stemma84/core";
import type { Store } from "../db/store.ts";
import { deleteRow, exists, insertRow, updateRow } from "../tree/write.ts";
import { fuseFamilies, sameCouple } from "../persons/merge.ts";
import { isEmptyUnion, nothingAttached } from "../persons/empty-unions.ts";
import { addVitalEvent } from "../persons/vital-events.ts";
import { deleteEvent, edit, has, Invalid, names, text, type Body } from "./edit.ts";

type Relation = "father" | "mother" | "partner" | "child" | "sibling";
const RELATIONS: Relation[] = ["father", "mother", "partner", "child", "sibling"];
const KINDS = ["married", "unmarried", "unknown"];
const CHILD_RELATIONS = ["biological", "adopted", "foster", "legitimated", "unknown"];

export interface FamilyRow {
  id: string;
  partner1_id: string | null;
  partner2_id: string | null;
}

const sexOf = (db: DatabaseSync, id: string | null) => (id ? String(db.prepare("SELECT sex FROM persons WHERE id = ?").get(id)?.sex ?? "U") : null);

function family(db: DatabaseSync, id: string): FamilyRow | null {
  return (db.prepare("SELECT id, partner1_id, partner2_id FROM families WHERE id = ? AND deleted_at IS NULL").get(id) as FamilyRow | undefined) ?? null;
}

/** Families where the person is a child. */
export function parentFamilies(db: DatabaseSync, id: string): FamilyRow[] {
  return db
    .prepare(
      `SELECT f.id, f.partner1_id, f.partner2_id FROM family_children c JOIN families f ON f.id = c.family_id AND f.deleted_at IS NULL
       WHERE c.child_id = ? AND c.deleted_at IS NULL ORDER BY c.created_at`,
    )
    .all(id) as unknown as FamilyRow[];
}

function parentsOf(db: DatabaseSync, id: string): string[] {
  return parentFamilies(db, id).flatMap((f) => [f.partner1_id, f.partner2_id].filter((p): p is string => p !== null));
}

function childrenOf(db: DatabaseSync, id: string): string[] {
  return (
    db
      .prepare(
        `SELECT c.child_id FROM families f JOIN family_children c ON c.family_id = f.id AND c.deleted_at IS NULL
         WHERE (f.partner1_id = ? OR f.partner2_id = ?) AND f.deleted_at IS NULL`,
      )
      .all(id, id) as { child_id: string }[]
  ).map((r) => r.child_id);
}

/** Everyone reached by following `next` from `start` (start excluded). */
function reach(start: string, next: (id: string) => string[]): Set<string> {
  const seen = new Set<string>();
  const queue = [start];
  while (queue.length) {
    for (const n of next(queue.pop()!)) {
      if (!seen.has(n)) {
        seen.add(n);
        queue.push(n);
      }
    }
  }
  return seen;
}
export const ancestors = (db: DatabaseSync, id: string) => reach(id, (p) => parentsOf(db, p));
const descendants = (db: DatabaseSync, id: string) => reach(id, (p) => childrenOf(db, p));

/** The father and the mother of a family: by sex when known, otherwise partner1 / partner2. */
export function roles(db: DatabaseSync, f: FamilyRow): { father: string | null; mother: string | null; fatherSlot: "partner1_id" | "partner2_id"; motherSlot: "partner1_id" | "partner2_id" } {
  const swapped = sexOf(db, f.partner1_id) === "F" || sexOf(db, f.partner2_id) === "M";
  return swapped
    ? { father: f.partner2_id, mother: f.partner1_id, fatherSlot: "partner2_id", motherSlot: "partner1_id" }
    : { father: f.partner1_id, mother: f.partner2_id, fatherSlot: "partner1_id", motherSlot: "partner2_id" };
}

export function addChild(db: DatabaseSync, familyId: string, childId: string, relation: string): void {
  const already = db.prepare("SELECT 1 FROM family_children WHERE family_id = ? AND child_id = ? AND deleted_at IS NULL").get(familyId, childId);
  if (already) throw new Invalid("already_linked");
  const last = db.prepare("SELECT MAX(position) AS p FROM family_children WHERE family_id = ? AND deleted_at IS NULL").get(familyId);
  insertRow(db, "family_children", { family_id: familyId, child_id: childId, relation, position: Number(last?.p ?? -1) + 1 });
}

/** A new couple; a man goes first, as in GEDCOM (HUSB). */
export function newFamily(db: DatabaseSync, a: string | null, b: string | null, kind = "unknown"): string {
  const [p1, p2] = sexOf(db, a) === "F" || sexOf(db, b) === "M" ? [b, a] : [a, b];
  return insertRow(db, "families", { partner1_id: p1, partner2_id: p2, kind });
}

export function createPerson(db: DatabaseSync, prefs: Preferences, data: Body, sex: string | null): string {
  const format = names(prefs);
  const given = text(data.given, 200);
  const surname = text(data.surname, 200);
  if (!given && !surname) throw new Invalid("name_required");
  const chosenSex = sex ?? (["M", "F", "U"].includes(data.sex as string) ? (data.sex as string) : "U");
  const id = insertRow(db, "persons", { sex: chosenSex, signature: prefs.entry.defaultSignature });
  insertRow(db, "person_names", { person_id: id, position: 0, kind: "birth", given: given ? format.given(given) : "", surname: surname ? format.surname(surname) : "" });
  addVitalEvent(db, id, "BIRT", prefs);
  return id;
}

/** Met une personne à la place libre d'un couple, et réunit ce couple à celui que les deux formaient peut-être déjà. */
export function fillPlace(db: DatabaseSync, familyId: string, slot: "partner1_id" | "partner2_id", personId: string): void {
  updateRow(db, "families", familyId, { [slot]: personId });
  for (let other = sameCouple(db, familyId); other; other = sameCouple(db, familyId)) fuseFamilies(db, familyId, other);
}

function addRelative(db: DatabaseSync, baseId: string, body: Body, prefs: Preferences): { personId: string; familyId: string } | false {
  if (!exists(db, "persons", baseId)) return false;
  const relation = body.relation as Relation;
  if (!RELATIONS.includes(relation)) throw new Invalid();
  const familyId = text(body.familyId, 100);
  const childRelation = has(body, "childRelation") ? String(body.childRelation) : "biological";
  if (!CHILD_RELATIONS.includes(childRelation)) throw new Invalid();
  const kind = has(body, "kind") ? String(body.kind) : "married";
  if (!KINDS.includes(kind)) throw new Invalid();

  // The relative: someone of the tree, or a new person.
  let otherId = text(body.personId, 100);
  if (otherId) {
    if (!exists(db, "persons", otherId)) throw new Invalid("not_found");
    if (otherId === baseId) throw new Invalid("self_link");
    const up = ancestors(db, baseId);
    const down = descendants(db, baseId);
    // A parent cannot be a descendant, a child cannot be an ancestor.
    if ((relation === "father" || relation === "mother") && (down.has(otherId) || parentsOf(db, baseId).includes(otherId))) throw new Invalid("would_loop");
    if (relation === "child" && (up.has(otherId) || childrenOf(db, baseId).includes(otherId))) throw new Invalid("would_loop");
    if (relation === "sibling" && (up.has(otherId) || down.has(otherId))) throw new Invalid("would_loop");
  } else {
    if (typeof body.newPerson !== "object" || body.newPerson === null) throw new Invalid();
    otherId = createPerson(db, prefs, body.newPerson as Body, relation === "father" ? "M" : relation === "mother" ? "F" : null);
  }

  switch (relation) {
    case "father":
    case "mother": {
      const f = familyId ? family(db, familyId) : (parentFamilies(db, baseId)[0] ?? null);
      if (familyId && (!f || !parentFamilies(db, baseId).some((p) => p.id === familyId))) throw new Invalid("not_found");
      if (!f) {
        const id = relation === "father" ? newFamily(db, otherId, null) : newFamily(db, null, otherId);
        addChild(db, id, baseId, childRelation);
        return { personId: otherId, familyId: id };
      }
      const r = roles(db, f);
      if ((relation === "father" ? r.father : r.mother) !== null) throw new Invalid("already_linked");
      // The slot of the role; when it is taken by the other parent (unknown sex), the free one.
      const slot = relation === "father" ? r.fatherSlot : r.motherSlot;
      const free = f[slot] === null ? slot : slot === "partner1_id" ? "partner2_id" : "partner1_id";
      if (f[free] !== null) throw new Invalid("already_linked");
      fillPlace(db, f.id, free, otherId);
      return { personId: otherId, familyId: f.id };
    }
    case "partner": {
      if (familyId) {
        const f = family(db, familyId);
        if (!f || (f.partner1_id !== baseId && f.partner2_id !== baseId)) throw new Invalid("not_found");
        const free = f.partner1_id === null ? "partner1_id" : f.partner2_id === null ? "partner2_id" : null;
        if (!free) throw new Invalid("already_linked");
        fillPlace(db, f.id, free, otherId);
        return { personId: otherId, familyId: f.id };
      }
      const together = db
        .prepare("SELECT 1 FROM families WHERE deleted_at IS NULL AND ((partner1_id = ? AND partner2_id = ?) OR (partner1_id = ? AND partner2_id = ?))")
        .get(baseId, otherId, otherId, baseId);
      if (together) throw new Invalid("already_linked");
      return { personId: otherId, familyId: newFamily(db, baseId, otherId, kind) };
    }
    case "child": {
      let id = familyId;
      if (id) {
        const f = family(db, id);
        if (!f || (f.partner1_id !== baseId && f.partner2_id !== baseId)) throw new Invalid("not_found");
      } else {
        id = newFamily(db, baseId, null);
      }
      addChild(db, id, otherId, childRelation);
      return { personId: otherId, familyId: id };
    }
    case "sibling": {
      let id = familyId ?? parentFamilies(db, baseId)[0]?.id ?? null;
      if (familyId && !parentFamilies(db, baseId).some((p) => p.id === familyId)) throw new Invalid("not_found");
      if (!id) {
        // Parents unknown: a family without parents holds the siblings.
        id = newFamily(db, null, null);
        addChild(db, id, baseId, "biological");
      }
      addChild(db, id, otherId, childRelation);
      return { personId: otherId, familyId: id };
    }
  }
}

export function unlink(db: DatabaseSync, familyId: string, personId: string): boolean {
  const f = family(db, familyId);
  if (!f) return false;
  const link = db.prepare("SELECT id FROM family_children WHERE family_id = ? AND child_id = ? AND deleted_at IS NULL").get(familyId, personId);
  if (link) deleteRow(db, "family_children", String(link.id));
  else if (f.partner1_id === personId) updateRow(db, "families", familyId, { partner1_id: null });
  else if (f.partner2_id === personId) updateRow(db, "families", familyId, { partner2_id: null });
  else return false;

  // A family left with nobody is deleted. One left with a single person is
  // deleted too, unless something is still attached to it: events, notes, sources,
  // research… (a marriage whose spouse was unlinked keeps its date and place).
  const after = family(db, familyId)!;
  const count = (sql: string) => Number(db.prepare(sql).get(familyId)?.n ?? 0);
  const people =
    [after.partner1_id, after.partner2_id].filter(Boolean).length + count("SELECT COUNT(*) AS n FROM family_children WHERE family_id = ? AND deleted_at IS NULL");
  if (people === 0 || (people === 1 && nothingAttached(db, familyId))) {
    for (const e of db.prepare("SELECT id FROM events WHERE family_id = ? AND deleted_at IS NULL").all(familyId)) deleteEvent(db, String(e.id));
    for (const n of db.prepare("SELECT id FROM notes WHERE family_id = ? AND deleted_at IS NULL").all(familyId)) deleteRow(db, "notes", String(n.id));
    for (const c of db.prepare("SELECT id FROM family_children WHERE family_id = ? AND deleted_at IS NULL").all(familyId)) deleteRow(db, "family_children", String(c.id));
    deleteRow(db, "families", familyId);
  }
  return true;
}

type WithId = { Params: { id: string } };

export const relativeRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    app.post<WithId>("/:id/relatives", async (request, reply) => edit(store, request, reply, (db, body, prefs) => addRelative(db, request.params.id, body, prefs)));
  };

export const familyRoutes =
  (store: Store): FastifyPluginAsync =>
  async (app) => {
    app.patch<WithId>("/:id", async (request, reply) =>
      edit(store, request, reply, (db, body) => {
        if (!KINDS.includes(body.kind as string)) throw new Invalid();
        return updateRow(db, "families", request.params.id, { kind: body.kind as string }) && { ok: true };
      }),
    );
    app.delete<WithId>("/:id", async (request, reply) =>
      edit(store, request, reply, (db) => {
        const id = request.params.id;
        if (!family(db, id)) return false;
        if (!isEmptyUnion(db, id)) throw new Invalid("union_not_empty");
        return deleteRow(db, "families", id) && { ok: true };
      }),
    );
    app.post<WithId>("/:id/merge", async (request, reply) =>
      edit(store, request, reply, (db, body) => {
        const keep = family(db, request.params.id);
        const drop = family(db, text(body.familyId, 100) ?? "");
        if (!keep || !drop) return false;
        const pair = (f: FamilyRow) => [f.partner1_id, f.partner2_id].sort().join("|");
        if (keep.id === drop.id || !keep.partner1_id || !keep.partner2_id || pair(keep) !== pair(drop)) throw new Invalid();
        fuseFamilies(db, keep.id, drop.id);
        return { ok: true };
      }),
    );
    app.post<WithId>("/:id/unlink", async (request, reply) =>
      edit(store, request, reply, (db, body) => {
        const personId = text(body.personId, 100);
        if (!personId) throw new Invalid();
        return unlink(db, request.params.id, personId) && { ok: true };
      }),
    );
  };
