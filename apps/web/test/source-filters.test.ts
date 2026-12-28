// Filtres « avec / sans » du catalogue des sources, combinables. Données fictives.
import { describe, expect, it } from "vitest";
import { matches } from "../src/sources/sourceFilters.ts";
import type { SourceSummary } from "../src/sources/forms.tsx";

const source = (title: string, over: Partial<SourceSummary>) =>
  ({ id: title, title, hasTranscription: false, images: 0, callNumber: null, citations: 1, isPrivate: false, ...over }) as SourceSummary;
const sources = [
  source("transcrite avec image", { hasTranscription: true, images: 2, callNumber: "5 E 1" }),
  source("image seule", { images: 1 }),
  source("transcrite sans image", { hasTranscription: true }),
  source("rien", { citations: 0 }),
];
const titles = (f: Parameters<typeof matches>[1]) => sources.filter((s) => matches(s, f)).map((s) => s.title);

describe("source filters", () => {
  it("keeps everything without a filter", () => {
    expect(titles({})).toHaveLength(4);
  });
  it("shows only transcribed sources, or only those with images", () => {
    expect(titles({ transcription: true })).toEqual(["transcrite avec image", "transcrite sans image"]);
    expect(titles({ image: true })).toEqual(["transcrite avec image", "image seule"]);
    expect(titles({ image: false })).toEqual(["transcrite sans image", "rien"]);
  });
  it("shows only some record types, several at once", () => {
    const list = [source("naissance", { actType: "BIRT" }), source("baptême", { actType: "BAPM", images: 1 }), source("décès", { actType: "DEAT" }), source("sans", { actType: null })];
    const only = (f: Parameters<typeof matches>[1]) => list.filter((s) => matches(s, f)).map((s) => s.title);
    expect(only({ types: ["BIRT", "BAPM"] })).toEqual(["naissance", "baptême"]);
    expect(only({ types: ["BIRT", "BAPM"], image: true })).toEqual(["baptême"]);
    expect(only({ types: ["none"] })).toEqual(["sans"]);
    expect(only({ types: [] })).toHaveLength(4);
  });
  it("combines several filters: a source must meet them all", () => {
    expect(titles({ transcription: true, image: false })).toEqual(["transcrite sans image"]);
    expect(titles({ transcription: false, image: true })).toEqual(["image seule"]);
    expect(titles({ image: false, cited: false })).toEqual(["rien"]);
    expect(titles({ transcription: true, image: true, callNumber: true, private: false })).toEqual(["transcrite avec image"]);
  });
});
