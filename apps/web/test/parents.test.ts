// Bloc « Parents » de la fiche. Données fictives.
import { describe, expect, it } from "vitest";
import { detachWarning, parentWarning, shownParents } from "../src/people/parents.ts";

const p = (given: string) => ({ given, surname: "EXEMPLE" });
const empty = { father: null, mother: null, siblings: [] };
const couple = { father: p("Pierre"), mother: p("Marie"), siblings: [p("Louis"), p("Rose")] };

describe("bloc Parents", () => {
  it("vide : caché à la lecture, gardé en mode Modifier pour pouvoir s'en détacher", () => {
    expect(shownParents([empty, couple], false)).toEqual([couple]);
    expect(shownParents([empty, couple], true)).toEqual([empty, couple]);
  });
  it("un seul parent ou une fratrie sans parents reste montré", () => {
    const alone = { ...empty, mother: p("Marie") };
    const siblings = { ...empty, siblings: [p("Louis")] };
    expect(shownParents([alone, siblings], false)).toEqual([alone, siblings]);
  });
  it("retirer un parent annonce combien d'enfants le perdent", () => {
    const text = parentWarning(couple.father, "Jean EXEMPLE", 2);
    expect(text).toContain("Pierre EXEMPLE");
    expect(text).toContain("3");
    expect(parentWarning(couple.father, "Jean EXEMPLE", 0)).not.toBe(text);
  });
  it("détacher nomme les parents, ou dit que le bloc est vide", () => {
    expect(detachWarning(couple, "Jean")).toMatch(/Pierre EXEMPLE .* Marie EXEMPLE/);
    expect(detachWarning(empty, "Jean")).not.toBe(detachWarning({ ...empty, siblings: [p("Louis")] }, "Jean"));
  });
});
