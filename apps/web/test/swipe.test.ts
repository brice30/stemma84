import { describe, expect, it } from "vitest";
import { swipeOffset, swipeStep } from "../src/media/swipe.ts";

const both = { previous: true, next: true };

describe("glissement d'une page à l'autre", () => {
  it("va à la suivante vers la gauche, à la précédente vers la droite", () => {
    expect(swipeStep(-300, 900, 800, both)).toBe(1);
    expect(swipeStep(300, 900, 800, both)).toBe(-1);
  });
  it("reste sur la page après un petit mouvement lent", () => {
    expect(swipeStep(-100, 900, 800, both)).toBe(0);
  });
  it("accepte un geste court mais vif, pas un tremblement", () => {
    expect(swipeStep(-60, 80, 800, both)).toBe(1);
    expect(swipeStep(-12, 5, 800, both)).toBe(0);
  });
  it("ne dépasse ni la première ni la dernière page, et y résiste", () => {
    expect(swipeStep(-500, 200, 800, { previous: true, next: false })).toBe(0);
    expect(swipeStep(500, 200, 800, { previous: false, next: true })).toBe(0);
    expect(swipeOffset(-100, { previous: true, next: false })).toBe(-25);
    expect(swipeOffset(-100, both)).toBe(-100);
  });
});
