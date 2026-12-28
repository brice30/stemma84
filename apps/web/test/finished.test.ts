// Événement proposé comme terminé : même acte avec image et permalien. Données fictives.
import { describe, expect, it } from "vitest";
import { looksFinished } from "../src/people/finished.ts";

const act = (over: object = {}) => ({ url: "https://archives.example/ark:/1/2", evidence: "direct", images: [{}], ...over });
const event = (researchState: string, ...citations: ReturnType<typeof act>[]) => ({ researchState, citations });

describe("événements à proposer comme terminés", () => {
  it("demande l'image et le permalien dans le même acte", () => {
    expect(looksFinished(event("to_do", act()))).toBe(true);
    expect(looksFinished(event("in_progress", act()))).toBe(true);
    expect(looksFinished(event("to_do", act({ url: null })))).toBe(false);
    expect(looksFinished(event("to_do", act({ images: [] })))).toBe(false);
    expect(looksFinished(event("to_do", act({ url: null }), act({ images: [] })))).toBe(false);
    expect(looksFinished(event("to_do", act({ evidence: "negative" })))).toBe(false);
  });
  it("ne propose rien quand il n'y a rien à terminer", () => {
    expect(looksFinished(event("done", act()))).toBe(false);
    expect(looksFinished(event("none", act()))).toBe(false);
  });
});
