// Page de saisie d'un acte : champs envoyés, changement de type, zoom à deux doigts. Noms fictifs.
import { describe, expect, it } from "vitest";
import { emptyForm, emptyPerson, isStarted, nextKey, toEntry, withType, type ActForm } from "../src/acts/form.ts";
import { keepInside, pinch, WHOLE, zoomAt } from "../src/acts/zoom.ts";

const context = { sourceId: null, mediaId: null, choices: {}, births: {} };
const read = (typed: string) => (typed === "Saint-Fictif (30)" ? { placeId: "lieu" } : { placeName: typed });
const filled = (form: ActForm, key: string, values: object): ActForm => ({ ...form, people: form.people.map((p) => (p.key === key ? { ...p, ...values } : p)) });

describe("saisie d'un acte", () => {
  it("garde un brouillon dès le lieu, l'heure ou la cote", () => {
    const blank = emptyForm("BIRT");
    expect(isStarted({ ...blank, place: "Saint-Fictif" })).toBe(true);
    expect(isStarted({ ...blank, time: "4h30" })).toBe(true);
    expect(isStarted({ ...blank, source: { ...blank.source, callNumber: "5 E 12" } })).toBe(true);
    // Une cote déjà remplie à l'ouverture n'est pas une saisie.
    const known = { ...blank, source: { ...blank.source, callNumber: "5 E 12" } };
    expect(isStarted(known, known)).toBe(false);
  });

  it("n'envoie que les personnes remplies", () => {
    let form = emptyForm("BIRT");
    expect(isStarted(form)).toBe(false);
    form = filled({ ...form, date: "12 mars 1851", place: "Saint-Fictif (30)" }, "child", { given: "Louis", surname: "Dupont", sex: "M" });
    expect(isStarted(form)).toBe(true);
    const entry = toEntry(form, context, read);
    expect(entry).toMatchObject({ type: "BIRT", place: { placeId: "lieu" }, source: { new: { repositoryId: null } }, mediaId: null });
    expect((entry.people as { key: string }[]).map((p) => p.key)).toEqual(["child"]);
    expect(toEntry(form, { ...context, sourceId: "s", mediaId: "m" }, read)).toMatchObject({ source: { id: "s" }, mediaId: null });
  });

  it("retrouve le département ou le pays d'un lieu repris d'un brouillon", () => {
    const at = (place: string) => toEntry({ ...emptyForm("DEAT"), place }, context, read).place;
    expect(at("Vienne (38)")).toMatchObject({ placeName: "Vienne", placeDepartment: "38" });
    expect(at("Vienne (Autriche)")).toMatchObject({ placeName: "Vienne", placeCountry: "Autriche" });
    expect(at("Villeneuve-Exemple")).toEqual({ placeName: "Villeneuve-Exemple", placeDetail: "" });
    expect(at("")).toBeNull();
  });

  it("garde ce qui est tapé quand on change de type d'acte", () => {
    let form = filled(emptyForm("BIRT"), "child", { given: "Louis", sex: "M" });
    form = filled(form, "father", { given: "Pierre" });
    form = { ...form, people: [...form.people, { ...emptyPerson("declarant", nextKey(form)), given: "Jacques" }] };
    const wedding = withType(form, "MARR");
    expect(wedding.people.filter((p) => p.given).map((p) => [p.key, p.role, p.given])).toEqual([["husband", "husband", "Louis"], ["husbandFather", "husbandFather", "Pierre"], ["p1", "witness", "Jacques"]]);
    expect(withType(wedding, "DEAT").people.find((p) => p.key === "father")!.given).toBe("Pierre");
  });
});

describe("agrandir l'image", () => {
  it("garde sous le curseur le point visé", () => {
    const v = zoomAt(WHOLE, 2, { x: 100, y: 50 });
    expect(v).toEqual({ scale: 2, x: -100, y: -50 });
    expect(zoomAt(v, 0.1)).toEqual(WHOLE);
    expect(zoomAt(WHOLE, 100).scale).toBe(12);
  });
  it("suit deux doigts qui s'écartent et glissent", () => {
    expect(pinch(WHOLE, [{ x: -10, y: 0 }, { x: 10, y: 0 }], [{ x: -20, y: 5 }, { x: 20, y: 5 }])).toEqual({ scale: 2, x: 0, y: 5 });
  });
  it("ne laisse pas l'image quitter le cadre", () => {
    expect(keepInside({ scale: 2, x: 900, y: -900 }, { width: 400, height: 200 })).toEqual({ scale: 2, x: 400, y: -200 });
  });
});
