import { describe, expect, it } from "vitest";
import { canAddPage, emptyPage, pagesToSend, pageView, spanOf, viewOfPages } from "../src/acts/pages.ts";

const img = (more = {}) => emptyPage({ kind: "new", ...more });

describe("les pages d'un acte", () => {
  it("fait suivre la vue écrite, sans toucher à ce qu'elle ne comprend pas", () => {
    expect([spanOf("12", 1, 2), spanOf("0012", 1, 2), spanOf("12-13", 2, 1), spanOf("12-13", 2, 3)]).toEqual(["12-13", "12-13", "12", "12-14"]);
    expect([spanOf("", 1, 2), spanOf("12 droite", 1, 2), spanOf("12, 40", 2, 3)]).toEqual(["", "12 droite", "12, 40"]);
  });
  it("dit la vue de chaque page", () => {
    const two = [img(), img()];
    expect([pageView(two, 0, "12-13"), pageView(two, 1, "12-13"), pageView(two, 1, "12"), pageView(two, 1, "12, 40"), pageView(two, 1, "")]).toEqual(["12", "13", "13", "40", null]);
    expect(pageView([img({ view: "4" }), img({ view: "5" }), img()], 2, "5-6")).toBe("6");
  });
  it("écrit la vue de la source d'après les pages de l'IA", () => {
    expect([viewOfPages(["12", "13"]), viewOfPages(["12", "40"]), viewOfPages(["12"]), viewOfPages(["12", null]), viewOfPages([])]).toEqual(["12-13", "12, 40", "12", null, null]);
  });
  it("n'envoie que les pages gardées, et rien si rien ne change", () => {
    const own = emptyPage({ kind: "own", id: "a" });
    const added = img();
    expect(pagesToSend([own], ["a"])).toBeNull();
    expect(pagesToSend([own, emptyPage()], ["a"])).toBeNull();
    expect(pagesToSend([own, added], ["a"])).toEqual([own, added]);
    expect(pagesToSend([added, own], ["a"])).toEqual([added, own]);
    expect(pagesToSend([emptyPage({ kind: "tree", id: "b", kept: false }), added], [])).toEqual([added]);
  });
  it("n'ajoute pas de page tant qu'une image manque, ni au-delà de quatre", () => {
    expect([canAddPage([img()]), canAddPage([img(), emptyPage()]), canAddPage([img(), img(), img(), img()])]).toEqual([true, false, false]);
  });
});
