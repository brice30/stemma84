// Ordre des images d'un acte d'après les noms de fichier. Noms fictifs.
import { describe, expect, it } from "vitest";
import { expectedImageOrder, imageOrderIssue, insertionIndex } from "../src/media-order.ts";

const img = (id: string, originalName: string | null, view: string | null = null) => ({ id, originalName, view });

describe("image order", () => {
  it("follows views, recto and verso, folios, numbered copies and camera numbers", () => {
    expect(expectedImageOrder([img("b", "AD30_5E1234_0072.jpg"), img("a", "AD30_5E1234_0071.jpg")])).toEqual(["a", "b"]);
    expect(expectedImageOrder([img("v", "acte verso.jpg"), img("r", "acte recto.jpg")])).toEqual(["r", "v"]);
    expect(expectedImageOrder([img("v", "f12v.jpg"), img("r2", "f13r.jpg"), img("r", "f12r.jpg")])).toEqual(["r", "v", "r2"]);
    expect(expectedImageOrder([img("3", "acte_3.jpg"), img("2", "acte (2).jpg"), img("1", "acte.jpg")])).toEqual(["1", "2", "3"]);
    expect(expectedImageOrder([img("b", "IMG_2043.JPG"), img("a", "IMG_2041.JPG")])).toEqual(["a", "b"]);
    // Les vues notées l'emportent sur les noms.
    expect(expectedImageOrder([img("a", "z.jpg", "0072"), img("b", "a.jpg", "71")])).toEqual(["b", "a"]);
  });

  it("says nothing when the names do not tell", () => {
    expect(expectedImageOrder([img("a", "scan.jpg"), img("b", "acte.jpg")])).toBeNull();
    expect(expectedImageOrder([img("a", "acte.jpg"), img("b", "acte.jpg")])).toBeNull();
    expect(expectedImageOrder([img("a", null), img("b", "acte_2.jpg")])).toBeNull();
    expect(expectedImageOrder([img("a", "acte.jpg")])).toBeNull();
  });

  it("flags only a wrong order", () => {
    expect(imageOrderIssue([img("a", "p1.jpg"), img("b", "p2.jpg")])).toBeNull();
    expect(imageOrderIssue([img("b", "p2.jpg"), img("a", "p1.jpg")])).toEqual(["a", "b"]);
  });

  it("puts an added image in its place, unless the order was chosen by hand", () => {
    expect(insertionIndex([], img("x", "p1.jpg"))).toBe(0);
    expect(insertionIndex([img("b", "p2.jpg")], img("a", "p1.jpg"))).toBe(0);
    expect(insertionIndex([img("a", "p1.jpg"), img("c", "p3.jpg")], img("b", "p2.jpg"))).toBe(1);
    expect(insertionIndex([img("c", "p3.jpg"), img("a", "p1.jpg")], img("b", "p2.jpg"))).toBe(2);
    expect(insertionIndex([img("a", "p1.jpg")], img("s", "scan.jpg"))).toBe(1);
  });
});
