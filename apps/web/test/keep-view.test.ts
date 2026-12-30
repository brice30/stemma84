import { describe, expect, it } from "vitest";
import { keepView } from "../src/tree/keepView.ts";

const size = { w: 800, h: 600 };

describe("vue gardée quand l'arbre est redessiné", () => {
  it("ne bouge pas si le dessin est le même", () => {
    const spots = [{ id: "a", x: 100, y: 100 }];
    expect(keepView({ x: 12, y: -40, s: 2 }, spots, spots, size)).toEqual({ x: 12, y: -40, s: 2 });
  });

  it("garde le zoom et laisse en place la personne au milieu de l'écran", () => {
    const view = { x: 200, y: 100, s: 2 }; // le milieu de l'écran tombe sur (100, 100)
    const before = [{ id: "loin", x: 900, y: 900 }, { id: "a", x: 100, y: 100 }];
    const after = [{ id: "loin", x: 900, y: 900 }, { id: "a", x: 150, y: 130 }];
    const kept = keepView(view, before, after, size);
    expect(kept).toEqual({ s: 2, x: 100, y: 40 });
    expect(150 * kept.s + kept.x).toBe(100 * view.s + view.x);
  });

  it("suit la voisine quand la personne du milieu a disparu, et la bonne place d'une personne répétée", () => {
    const view = { x: 400, y: 300, s: 1 };
    const before = [{ id: "b", x: -500, y: 0 }, { id: "supprimée", x: 0, y: 0 }, { id: "b", x: 50, y: 0 }];
    const after = [{ id: "b", x: -500, y: 0 }, { id: "b", x: 80, y: 0 }];
    expect(keepView(view, before, after, size)).toEqual({ s: 1, x: 370, y: 300 });
  });
});
