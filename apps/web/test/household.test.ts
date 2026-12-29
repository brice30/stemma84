// Recensement par foyer : lignes envoyées, valeurs par défaut, proposition de l'IA, résumé. Noms fictifs.
import { describe, expect, it } from "vitest";
import { emptyForm, isStarted, toHousehold, toHouseholdQuestion, withType } from "../src/acts/form.ts";
import { ageOrYear, emptyMember, makesRecord, nextMemberKey, proposedMembers, sexOfMember, type MemberForm } from "../src/acts/household.ts";
import { summarize } from "../src/acts/summary.ts";

const context = { sourceId: null, mediaId: null, choices: {}, births: { m1: false }, links: { "m2.spouse": true } };
const read = (typed: string) => ({ placeName: typed });
const line = (key: string, values: Partial<MemberForm>): MemberForm => ({ ...emptyMember(key), ...values });

describe("le foyer tapé", () => {
  it("distingue une année d'un âge", () => {
    expect(ageOrYear("1866")).toEqual({ age: "", birthYear: 1866 });
    expect(ageOrYear("35 ans")).toEqual({ age: "35 ans", birthYear: null });
    expect(ageOrYear("40")).toEqual({ age: "40", birthYear: null });
  });

  it("crée une fiche pour la famille, garde le nom des autres, sauf choix contraire", () => {
    expect(makesRecord(line("m1", {}), 0)).toBe(true);
    expect(makesRecord(line("m2", { relation: "leur fille" }), 1)).toBe(true);
    expect(makesRecord(line("m2", { relation: "domestique" }), 1)).toBe(false);
    expect(makesRecord(line("m2", { relation: "domestique", record: true }), 1)).toBe(true);
    expect(sexOfMember(line("m2", { relation: "leur fille" }))).toBe("F");
  });

  it("n'envoie que les lignes remplies, et aucun foyer précédent quand la réponse est « aucun »", () => {
    const form = { ...emptyForm(), census: true, date: "1891", place: "Villeneuve-Exemple (30)", previous: "none", household: [line("m1", { given: "Louis", age: "40 ans" }), emptyMember("m2"), line("m3", { given: "Rose", relation: "domestique", age: "1873" })] };
    expect(isStarted(form)).toBe(true);
    const sent = toHousehold(form, context, read);
    expect(sent).toMatchObject({ date: "1891", previous: "", births: { m1: false }, links: { "m2.spouse": true }, place: { placeName: "Villeneuve-Exemple", placeDepartment: "30" } });
    expect(sent.members).toMatchObject([{ key: "m1", age: "40 ans", record: true }, { key: "m3", birthYear: 1873, age: "", record: false }]);
    expect(nextMemberKey(form.household)).toBe("m4");
  });

  it("garde le foyer quand on passe à un acte, et l'inverse", () => {
    const form = { ...emptyForm(), census: true, household: [line("m1", { given: "Louis" })] };
    expect({ ...withType(form, "MARR"), census: false }.household[0]!.given).toBe("Louis");
  });

  it("ne choisit jamais une fiche reconnue par l'IA", () => {
    const [m] = proposedMembers([{ given: "Louis", surname: "Dupont", birthYear: 1851, personId: "p1", doubt: "âge effacé" }]);
    expect(m).toMatchObject({ personId: null, hintId: "p1", age: "1851", doubt: "âge effacé" });
    expect((toHouseholdQuestion({ ...emptyForm(), household: [m!] }, read).members as object[])[0]).toMatchObject({ personId: null, hintId: "p1" });
    expect((toHousehold({ ...emptyForm(), household: [m!] }, context, read).members as object[])[0]).not.toHaveProperty("hintId");
  });
});

it("résume le foyer ligne par ligne, noms sans fiche compris", () => {
  const f = (column: string, after: unknown) => ({ column, before: null, after });
  const [g] = summarize([
    { table: "census_households", id: "h", kind: "create", subject: { name: "Louis DUPONT, 1891" }, fields: [f("date_gedcom", "1891"), f("place_detail", "Le Mas")] },
    { table: "census_lines", id: "a", kind: "create", subject: { name: "Louis DUPONT" }, fields: [f("person_id", "p"), f("relation", "chef de ménage"), f("age", "40y")] },
    { table: "census_lines", id: "b", kind: "create", subject: { name: "Rose MARTIN" }, fields: [f("relation", "domestique")] },
  ]);
  expect(g!.title).toContain("1891, Le Mas");
  expect(g!.lines).toEqual(["Louis DUPONT, chef de ménage, 40 ans", "Rose MARTIN, domestique — nom seul, sans fiche"]);
});
