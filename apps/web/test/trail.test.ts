import { describe, expect, it } from "vitest";
import { canMove, currentStop, forget, move, NO_TRAIL, readTrail, visit, type Trail } from "../src/tree/trail.ts";

const at = (id: string, union = 0) => ({ id, union });
/** Parcours a → b → c, partant de la personne de départ a. */
const abc = () => visit(visit(NO_TRAIL, at("a", 1), "b"), at("b"), "c");
const ids = (t: Trail) => t.stops.map((s) => s.id).join("");

describe("parcours dans l'arbre", () => {
  it("revient à la personne précédente, puis à la suivante, avec l'union choisie", () => {
    const back = move(move(abc(), -1, 2), -1);
    expect(currentStop(back)).toEqual(at("a", 1));
    expect(canMove(back, -1)).toBe(false);
    expect(currentStop(move(move(back, 1), 1))).toEqual(at("c", 2));
  });

  it("oublie la suite quand on repart d'une étape précédente", () => {
    const again = visit(move(abc(), -1), at("b"), "d");
    expect(ids(again)).toBe("abd");
    expect(canMove(again, 1)).toBe(false);
  });

  it("n'ajoute rien quand la personne est déjà au centre", () => {
    const trail = abc();
    expect(visit(trail, at("c"), "c")).toBe(trail);
  });

  it("retire une personne supprimée", () => {
    const aba = visit(visit(NO_TRAIL, at("a"), "b"), at("b"), "a");
    expect(forget(aba, "b")).toEqual({ stops: [at("a")], at: 0 });
    expect(currentStop(forget(abc(), "c"))?.id).toBe("b");
    expect(currentStop(forget(move(abc(), -1), "a"))?.id).toBe("b");
    expect(currentStop(forget(visit(NO_TRAIL, null, "a"), "a"))).toBeUndefined();
  });

  it("ne reprend qu'un parcours valable", () => {
    expect(readTrail({ treeTrail: abc() })).toEqual(abc());
    expect(readTrail({ stemma: {} })).toBe(NO_TRAIL);
    expect(readTrail({ treeTrail: { stops: [], at: 3 } })).toBe(NO_TRAIL);
    expect(readTrail(null)).toBe(NO_TRAIL);
  });
});
