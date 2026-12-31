// Page de registre de chaque fichier du dossier d'import. Cotes fictives.
import { describe, expect, it } from "vitest";
import { suggestImportFiles } from "../src/import-file-match.ts";
import { registerPages, type RegisterAct } from "../src/register-pages.ts";

const act = (callNumber: string, view: string): RegisterAct => ({ callNumber, view, department: "05" });
const file = (n: number, register = "999") => `FRAD005_6M_00${register}_${String(n).padStart(4, "0")}.JPG`;
const show = (files: number[], acts: RegisterAct[], stored: [string, string, number][] = []) =>
  registerPages(files.map((n) => file(n)), acts, stored.map(([callNumber, view, n]) => ({ ...act(callNumber, view), fileName: file(n) }))).map((p) => `${p.callNumber.split("/")[1]}:${p.view}=${Number(p.path.slice(-8, -4))}${p.sure ? "" : "?"}`);

describe("page d'un registre", () => {
  it("rapproche les vues de chaque pièce des numéros présents", () => {
    expect(show([32, 40, 53, 54, 58], [act("6 M 999/5", "4"), act("6 M 999/5", "5"), act("6 M 999/5", "9"), act("6 M 999/3", "11"), act("6 M 999/3", "3")])).toEqual(["3:3=32", "3:11=40", "5:4=53", "5:5=54", "5:9=58"]);
    // Les pièces ne sont pas toujours dans l'ordre du registre.
    expect(show([18, 20, 35, 36, 43], [act("6 M 999/2", "4"), act("6 M 999/2", "6"), act("6 M 999/1", "10"), act("6 M 999/1", "2-3")])).toEqual(["1:2=35", "1:3=36", "1:10=43", "2:4=18", "2:6=20"]);
  });
  it("départage par l'ordre des pièces, sans en être sûr", () => {
    expect(show([241, 258], [act("6 M 999/23", "8"), act("6 M 999/21", "8")])).toEqual(["21:8=241?", "23:8=258?"]);
  });
  it("n'attribue pas à une pièce les pages d'une autre", () => {
    expect(show([22, 23, 24], [act("6 M 999/2", "5"), act("6 M 999/2", "6-7"), act("6 M 999/4", "9"), act("6 M 999/4", "2")])).toEqual(["2:5=22", "2:6=23", "2:7=24"]);
  });
  it("suit le décalage d'une image déjà rangée, même contre l'ordre", () => {
    expect(show([241], [act("6 M 999/21", "8"), act("6 M 999/23", "8")], [["6 M 999/21", "9", 259]])).toEqual(["23:8=241?"]);
    expect(show([258, 300], [act("6 M 999/21", "8")], [["6 M 999/21", "9", 259]])).toEqual(["21:8=258"]);
    // Deux images qui se contredisent ne disent rien.
    expect(show([258, 300], [act("6 M 999/21", "8")], [["6 M 999/21", "9", 259], ["6 M 999/21", "9", 270]])).toEqual([]);
  });
  it("ne dit rien quand rien ne départage, ou d'un autre département", () => {
    expect(show([10, 40], [act("6 M 999/1", "3")])).toEqual([]);
    expect(registerPages(["FRAD030_6M_00999_0010.JPG"], [act("6 M 999/1", "3")])).toEqual([]);
    expect(registerPages([file(10)], [act("6 M 999", "10")])).toEqual([]);
  });
  it("reste rapide avec beaucoup de pièces", () => {
    const start = performance.now();
    show(Array.from({ length: 60 }, (_, i) => i * 3 + 1), Array.from({ length: 30 }, (_, i) => act(`6 M 999/${i + 1}`, String((i % 9) + 1))));
    expect(performance.now() - start).toBeLessThan(4000);
  });
});

it("ne propose que la page retrouvée, et rien quand les fichiers sont ceux d'une autre pièce", () => {
  const acts = [act("6 M 999/2", "5"), act("6 M 999/2", "7"), act("6 M 999/4", "9")];
  const pages = registerPages([22, 24].map((n) => file(n)), acts);
  const files = [22, 24].map((n) => ({ path: file(n), page: pages.find((p) => p.path === file(n)) }));
  const propose = (callNumber: string, view: string) => suggestImportFiles(files, { callNumber, view, date: "1861", department: "05", census: true });
  expect(propose("6 M 999/2", "7")).toEqual([{ path: file(24), reason: "page" }]);
  expect(propose("6 M 999/4", "9")).toEqual([]);
});
