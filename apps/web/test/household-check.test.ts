// Vérifier un foyer lu par l'IA : questions, réponses, foyer suivant. Noms fictifs.
import { describe, expect, it } from "vitest";
import { nextCensus, type QueuedCensus } from "../src/acts/censusQueue.ts";
import { bornAbout, chosenId, chosenLinks, isAnswered, partnerInList, withoutLine, withSure, writtenLinks } from "../src/acts/householdCheck.ts";
import { emptyMember, type MemberForm } from "../src/acts/household.ts";
import type { Candidate } from "../src/acts/PersonCard.tsx";

const line = (key: string, given: string, relation: string, more: Partial<MemberForm> = {}): MemberForm => ({ ...emptyMember(key), given, surname: "Exemple", relation, age: "10 ans", ...more });
const cand = (id: string, score = 90): Candidate => ({ id, surname: "Exemple", given: id, sex: "M", birthYear: null, deathYear: null, parents: [], spouses: [], score, reasons: [] });

describe("les questions d'un foyer", () => {
  it("interroge la famille sans fiche, pas le domestique bien lu", () => {
    expect(isAnswered(line("a", "Paul", "fils"), 1, [])).toBe(false);
    expect(isAnswered(line("a", "Paul", "fils", { personId: "x" }), 1, [])).toBe(true);
    expect(isAnswered(line("a", "Paul", "fils", { checked: true, record: false }), 1, [])).toBe(true);
    const servant = line("a", "Victor", "domestique");
    expect(isAnswered(servant, 1, [cand("x", 50)])).toBe(true);
    expect(isAnswered(servant, 1, [cand("x")])).toBe(false);
    expect(isAnswered({ ...servant, doubt: "prénom effacé" }, 1, [])).toBe(false);
  });

  it("repose la question quand on demande à choisir une fiche, même pour un domestique ou sans lien écrit", () => {
    for (const relation of ["domestique", "", "fils"]) expect(isAnswered(line("a", "Victor", relation, { auto: false }), 1, [])).toBe(false);
    expect(isAnswered(line("a", "Victor", "", { auto: false, checked: true, record: false }), 1, [])).toBe(true);
  });

  it("coche les lignes sûres, sans revenir sur ce que l'utilisateur a décidé", () => {
    const list = [line("a", "Jo", "chef"), line("b", "Paul", "fils", { auto: false }), line("c", "Luc", "fils", { checked: true })];
    const next = withSure(list, { a: "jo", b: "paul", c: "luc" }, { a: [cand("jo")], b: [cand("paul")], c: [cand("luc")] });
    expect(next.map((m) => [m.personId, m.auto])).toEqual([["jo", true], [null, false], [null, null]]);
    expect(withSure(next, { a: "jo" }, {})).toBe(next);
  });

  it("propose les liens écrits, seulement avec des gens qui auront une fiche", () => {
    const list = [line("a", "Jo", "chef", { personId: "jo" }), line("b", "Rose", "sa femme"), line("c", "Paul", "fils"), line("d", "Anne", "belle-mère")];
    expect(writtenLinks(list, list[1]!).map((l) => l.id)).toEqual(["b.spouse"]);
    expect(writtenLinks(list, list[2]!).map((l) => l.id)).toEqual(["c.head"]);
    list[1] = { ...list[1]!, checked: true, record: true };
    expect(writtenLinks(list, list[2]!).map((l) => l.id)).toEqual(["c.head", "c.spouse"]);
    expect(writtenLinks(list, list[3]!)).toEqual([]);
  });

  it("donne à « femme Dupont » le Dupont du foyer, pas le chef", () => {
    const list = [line("a", "Jo", "chef", { personId: "jo", sex: "M" }), line("b", "Paul", "", { surname: "Dupont", personId: "paul", sex: "M" }), line("c", "Rose", "femme Dupont", { sex: "F" })];
    expect(writtenLinks(list, list[2]!).map((l) => [l.id, l.of.key])).toEqual([["c.spouse.b", "b"]]);
  });

  it("donne à « leur fils » Dupont le couple Dupont, pas le chef", () => {
    const list = [line("a", "Jo", "chef", { personId: "jo", sex: "M", age: "64 ans" }), line("b", "Paul", "gendre", { surname: "Dupont", personId: "paul", sex: "M", age: "48 ans" }), line("c", "Rose", "femme Dupont", { sex: "F", personId: "rose", age: "36 ans" }), line("d", "Luc", "leur fils", { surname: "Dupont" })];
    expect(writtenLinks(list, list[3]!).map((l) => l.id)).toEqual(["d.child.b", "d.child.c"]);
    list[1] = { ...list[1]!, age: "20 ans" };
    expect(writtenLinks(list, list[3]!).map((l) => l.id)).toEqual(["d.head"]);
  });

  it("montre un lien choisi des deux côtés, sauf si une ligne reste sans fiche", () => {
    const list = [line("a", "Jo", "chef", { personId: "jo" }), line("b", "Rose", "", { personId: "rose" }), line("c", "Paul", "", { personId: "paul" })];
    const links = { [chosenId("c", "child", "a")]: true, [chosenId("b", "parent", "c")]: true, "c.head": true };
    expect(chosenLinks(list, list[2]!, links).map((l) => [l.id, l.kind])).toEqual([["c.child.a", "child"], ["c.child.b", "child"]]);
    expect(chosenLinks(list, list[0]!, links).map((l) => [l.kind, l.of.key])).toEqual([["parent", "c"]]);
    expect(chosenLinks([list[0]!, { ...list[1]!, personId: null }, list[2]!], list[2]!, links)).toHaveLength(1);
    expect(withoutLine(links, "a")).toEqual({ "c.child.b": true, "c.head": true });
    const kin = { people: {}, families: [{ id: "f", partners: ["jo", "rose"], children: [] }] };
    expect(partnerInList(list, list[0]!, {}, kin)?.key).toBe("b");
    expect(partnerInList(list, list[2]!, {}, kin)).toBeNull();
  });

  it("dit l'année de naissance que donne la ligne", () => {
    expect(bornAbout(line("a", "Jo", "", { age: "1866" }), "1906")).toBe("1866");
    expect(Number(bornAbout(line("a", "Jo", "", { age: "40 ans" }), "1906"))).toBeCloseTo(1866, -1);
    expect(bornAbout(line("a", "Jo", "", { age: "" }), "1906")).toBeNull();
  });
});

describe("le foyer suivant", () => {
  const q = (id: string): QueuedCensus => ({ id, sourceId: null, other: false, year: null, place: null });
  const all = ["1", "2", "3", "4"].map(q);
  it("suit l'ordre, saute ceux remis à plus tard ou déjà décidés, puis reprend au début", () => {
    expect(nextCensus(all, all, "2", new Set())?.id).toBe("3");
    expect(nextCensus(all, all, "2", new Set(["3"]))?.id).toBe("4");
    expect(nextCensus(all, [q("1")], "2", new Set())?.id).toBe("1");
    expect(nextCensus(all, all, "2", new Set(["1", "3", "4"]))).toBeNull();
    expect(nextCensus([], [q("9")], "2", new Set())?.id).toBe("9");
  });
});
