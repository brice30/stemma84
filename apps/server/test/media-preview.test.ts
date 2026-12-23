// Aperçu des images pour l'IA : réduction, partie agrandie, rotation, contraste. Images fabriquées.
import { describe, expect, it } from "vitest";
import jpeg from "jpeg-js";
import { PNG } from "pngjs";
import { makePreview, parseRegion, PreviewError } from "../src/media/preview.ts";

/** Une « page » de 3 000 × 2 000 : moitié gauche noire, moitié droite blanche. */
function page(width = 3000, height = 2000): Buffer {
  const data = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const v = x < width / 2 ? 0 : 255;
      data.set([v, v, v, 255], (y * width + x) * 4);
    }
  return Buffer.from(jpeg.encode({ width, height, data }, 90).data);
}
const pixel = (preview: { data: Buffer }, x: number, y: number) => {
  const image = jpeg.decode(preview.data, { useTArray: true });
  return image.data[(y * image.width + x) * 4]!;
};

describe("media preview", () => {
  const original = page();

  it("shrinks the whole page to about 1 568 pixels, keeping its shape", () => {
    const p = makePreview(original, "image/jpeg");
    expect(p.mimeType).toBe("image/jpeg");
    expect([p.width, p.height]).toEqual([1568, 1045]);
    expect(p.original).toEqual({ width: 3000, height: 2000 });
    expect(pixel(p, 10, 10)).toBeLessThan(30);
    expect(pixel(p, 1500, 10)).toBeGreaterThan(225);
  });

  it("zooms into a region: a small part comes back at full resolution", () => {
    const right = makePreview(original, "image/jpeg", { region: { left: 0.6, top: 0.1, width: 0.2, height: 0.1 } });
    expect([right.width, right.height]).toEqual([600, 200]);
    expect(pixel(right, 300, 100)).toBeGreaterThan(225);
  });

  it("rotates and enhances", () => {
    const turned = makePreview(original, "image/jpeg", { rotate: 90, maxSide: 600 });
    expect([turned.width, turned.height]).toEqual([400, 600]);
    // Tournée d'un quart vers la droite : la moitié noire (gauche) passe en haut.
    expect(pixel(turned, 200, 20)).toBeLessThan(30);
    expect(pixel(turned, 200, 580)).toBeGreaterThan(225);
    const grey = makePreview(original, "image/jpeg", { enhance: true, maxSide: 500 });
    expect(pixel(grey, 10, 10)).toBeLessThan(30);
  });

  it("reads PNG, passes a light WebP through, refuses a damaged TIFF and PDF", () => {
    const png = new PNG({ width: 40, height: 20 });
    png.data.fill(255);
    const p = makePreview(PNG.sync.write(png), "image/png");
    expect([p.width, p.height]).toEqual([40, 20]);
    const webp = Buffer.from("RIFF0000WEBPVP8 ");
    expect(makePreview(webp, "image/webp").data).toBe(webp);
    expect(() => makePreview(webp, "image/webp", { enhance: true })).toThrow(PreviewError);
    expect(() => makePreview(Buffer.from("II*\0"), "image/tiff")).toThrow("image_unreadable");
    expect(() => makePreview(Buffer.from("%PDF"), "application/pdf")).toThrow("preview_unsupported");
  });

  it("checks regions", () => {
    expect(parseRegion("0.5,0.5,0.8,0.8")).toEqual({ left: 0.5, top: 0.5, width: 0.5, height: 0.5 });
    expect(parseRegion(undefined)).toBeNull();
    expect(() => parseRegion("0,0,1")).toThrow("invalid_region");
    expect(() => parseRegion("0.99,0,0.5,1")).toThrow("invalid_region");
  });
});
