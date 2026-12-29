// Résumé des changements avant d'enregistrer un acte : rien ne doit y manquer. Noms fictifs.
import { expect, it } from "vitest";
import { summarize } from "../src/acts/summary.ts";
import type { RowChange } from "../src/research/ChangeList.tsx";

const row = (table: string, id: string, kind: RowChange["kind"], name: string, fields: Record<string, unknown>, more: object = {}): RowChange => ({
  table, id, kind, subject: { name, ...more },
  fields: Object.entries(fields).map(([column, v]) => (Array.isArray(v) ? { column, before: v[0], after: v[1] } : v && typeof v === "object" ? { column, before: null, after: "x", afterRef: v as { name: string } } : { column, before: null, after: v })),
});

it("range les changements par personne et n'en oublie aucun", () => {
  const groups = summarize([
    row("persons", "p1", "create", "Louis DUPONT", { sex: "M" }),
    row("person_names", "n1", "create", "Louis DUPONT", { person_id: "p1", given: "Louis" }),
    row("persons", "p2", "create", "Louis DUPONT", { sex: "M" }),
    row("events", "e1", "create", "Louis DUPONT", { person_id: "p1", date_gedcom: "12 MAR 1851", place_id: { name: "Villeneuve-Exemple" }, place_detail: "les Essais" }, { eventType: "BIRT" }),
    row("events", "e2", "update", "Paul DUPONT", { date_gedcom: [null, "CAL 1822"] }, { eventType: "BIRT", ownerId: "paul" }),
    row("events", "e3", "update", "Paul DUPONT", { age: ["28y", "30y"] }, { eventType: "DEAT", ownerId: "paul" }),
    row("citations", "c1", "create", "Acte", { source_id: { name: "Acte" }, event_id: { name: "Louis DUPONT", eventType: "BIRT" } }),
    row("corrections", "k1", "create", "À revoir", {}),
  ]);
  expect(groups.map((g) => [g.title, g.isNew, g.lines])).toEqual([
    ["Louis DUPONT", true, ["Homme", "Naissance : 12 mars 1851, Villeneuve-Exemple (les Essais)"]],
    ["Louis DUPONT", true, ["Homme"]],
    ["Paul DUPONT", false, ["Naissance, date : ajout de « calculé 1822 »", "Décès, âge dans l'acte : « 28 ans » devient « 30 ans »"]],
    ["Autres changements", false, ["Ajout — Correction : À revoir"]],
    ["Source", false, ["« Acte » cité comme source de : Naissance — Louis DUPONT"]],
  ]);
});
