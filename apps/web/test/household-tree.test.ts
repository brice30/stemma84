// Arbre du foyer pendant la vérification d'un recensement. Noms fictifs.
import { describe, expect, it } from "vitest";
import { emptyMember, type MemberForm } from "../src/acts/household.ts";
import { householdTree, NO_KIN, recordKin, usedRecords, type CloseKin, type TreeBox } from "../src/acts/householdTree.ts";
import type { Candidate } from "../src/acts/PersonCard.tsx";

const line = (key: string, given: string, relation = "", more: Partial<MemberForm> = {}): MemberForm => ({ ...emptyMember(key), given, surname: "Exemple", relation, ...more });
const cand = (id: string, score: number): Candidate => ({ id, surname: "Exemple", given: id, sex: "U", birthYear: null, deathYear: null, parents: [], spouses: [], score, reasons: [] });
const p = (given: string, birth: number | null = null, death: number | null = null) => ({ given, surname: "Exemple", sex: "U", birth, death });
const kin: CloseKin = {
  people: { jo: p("Joseph", 1862), ro: p("Rose", 1867), ma: p("Marius", 1892), pa: p("Paul", 1895), mort: p("Louis", 1890, 1891), futur: p("Anne", 1910), loin: p("Émile", 1888), mere: p("Madeleine", 1836), pere: p("Pierre", 1830, 1899) },
  families: [
    { id: "f1", partners: ["jo", "ro"], children: ["loin", "mort", "ma", "pa", "futur"] },
    { id: "f0", partners: ["pere", "mere"], children: ["jo"] },
  ],
};
const list = [line("a", "Joseph", "chef", { personId: "jo" }), line("b", "Rose", "sa femme"), line("c", "Paul", "fils"), line("d", "Jeanne", "fille"), line("e", "Madeleine", "sa mère"), line("f", "Victor", "ouvrier"), emptyMember("g")];
const suggestions = { b: [cand("ro", 90)], c: [cand("pa", 80), cand("ma", 75)], e: [cand("mere", 72)], f: [cand("loin", 50)] };
const show = (l: TreeBox[]) => l.map((b) => [b.given, b.state, b.solid]);

describe("l'arbre du foyer", () => {
  it("place chacun d'après l'arbre, et dit ce que la liste est seule à dire", () => {
    const tree = householdTree(list, usedRecords(list, suggestions, new Set()), kin, 1906)!;
    expect(show([tree.head])).toEqual([["Joseph", "found", true]]);
    expect(show(tree.spouses)).toEqual([["Rose", "confirm", true]]);
    // Louis est mort, Anne pas encore née : seuls Émile et Marius manquent à la liste.
    expect(show(tree.children)).toEqual([["Paul", "confirm", true], ["Jeanne", "new", false], ["Émile", "absent", true], ["Marius", "absent", true]]);
    expect(show(tree.headParents)).toEqual([["Pierre", "absent", true], ["Madeleine", "confirm", true]]);
    expect(tree.others.map((b) => [b.given, b.relation, b.state])).toEqual([["Victor", "ouvrier", "new"]]);
  });

  it("ne déduit pas une mère que l'arbre ne relie pas, et oublie les fiches écartées", () => {
    const used = usedRecords(list, suggestions, new Set(["b", "e"]));
    const tree = householdTree(list, used, kin, 1906)!;
    expect(tree.others.map((b) => b.given)).toEqual(["Madeleine", "Victor"]);
    expect(show(tree.spouses)).toEqual([["Rose", "new", false]]);
  });

  it("n'emploie une fiche qu'une fois, la fiche choisie d'abord", () => {
    const two = [line("a", "Paul"), line("b", "Paul", "fils", { personId: "pa" }), line("c", "Paul", "fils")];
    expect([...usedRecords(two, { a: [cand("pa", 95)], c: [cand("pa", 95), cand("ma", 71)] }, new Set())]).toEqual([["b", { id: "pa", chosen: true }], ["c", { id: "ma", chosen: false }]]);
  });

  it("ne montre rien pour un chef seul ou sans nom", () => {
    expect(householdTree([line("a", "Joseph")], new Map(), NO_KIN, 1906)).toBeNull();
    expect(householdTree([emptyMember("a")], new Map(), NO_KIN, null)).toBeNull();
  });
});

describe("la famille d'une fiche proposée", () => {
  it("compte les proches que la liste nomme aussi", () => {
    const found = recordKin("pa", kin, new Set(["jo", "ro", "pa", "mere"]))!;
    expect([found.listed.sort(), found.parents.length, found.unions.length]).toEqual([["jo", "ro"], 1, 0]);
    expect(recordKin("jo", kin, new Set())!.unions[0]!.partners).toEqual(["ro"]);
    expect(recordKin("inconnu", kin, new Set())).toBeNull();
  });
});
