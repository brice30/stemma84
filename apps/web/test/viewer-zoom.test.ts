import { describe, expect, it } from "vitest";
import { MAX_ZOOM, nextZoom } from "../src/acts/zoom.ts";

describe("zoom de la visionneuse", () => {
  it("part de l'image entière et avance sans palier", () => {
    expect(nextZoom(null, 1.1, 0.2)).toBeCloseTo(0.22);
    expect(nextZoom(1.7, 1.1, 0.2)).toBeCloseTo(1.87);
  });
  it("revient à l'image entière, sans descendre plus bas", () => {
    expect(nextZoom(0.21, 1 / 1.1, 0.2)).toBeNull();
    expect(nextZoom(null, 1 / 1.1, 0.2)).toBeNull();
  });
  it("s'arrête au maximum", () => {
    expect(nextZoom(3.9, 1.2, 0.2)).toBe(MAX_ZOOM);
  });
});
