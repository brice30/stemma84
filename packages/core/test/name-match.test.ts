// Rapprochement de noms écrits différemment. Noms fictifs ou très courants.
import { describe, expect, it } from "vitest";
import { compareGivenNames, compareNames, editDistance } from "../src/index.ts";

describe("rapprocher deux noms", () => {
  it.each([
    ["DUPONT", "Dupont", "same"],
    ["LEFÈVRE", "LEFEVRE", "same"],
    ["DUPONT", "DUPOND", "sound"],
    ["LEFÈVRE", "LEFEBVRE", "sound"],
    ["Jean", "Jehan", "sound"],
    ["Mathieu", "Matthieu", "sound"],
    ["RENAUD", "RENAULT", "sound"],
    ["Philippe", "Filipe", "sound"],
    ["MARTIN", "MARTEN", "close"],
    ["DUPONT", "MARTIN", null],
    ["Paul", "Pierre", null],
    ["", "DUPONT", null],
  ])("%s / %s : %s", (a, b, expected) => expect(compareNames(a, b)).toBe(expected));

  it("compte les prénoms communs, quel que soit leur ordre", () => {
    expect(compareGivenNames("Jean", "Jean Pierre")).toEqual({ likeness: "same", shared: 1, first: true });
    expect(compareGivenNames("Pierre", "Jean Pierre")).toEqual({ likeness: "same", shared: 1, first: false });
    expect(compareGivenNames("Marie-Rose", "Marie Rose")).toMatchObject({ shared: 2, first: true });
    expect(compareGivenNames("Anne", "Jean Pierre").likeness).toBeNull();
    // Le féminin n'est pas une façon d'écrire le masculin.
    expect(compareGivenNames("Louis", "Louise").likeness).toBeNull();
    expect(compareGivenNames("Jeanne", "Jean").likeness).toBeNull();
  });

  it("mesure l'écart entre deux mots", () => {
    expect(editDistance("martin", "marten")).toBe(1);
    expect(editDistance("", "abc")).toBe(3);
  });
});
