// File d'attente des images : processus à part, cache sur disque, « serveur occupé », reprise après échec.
// Images fabriquées.
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import jpeg from "jpeg-js";
import UTIF from "utif";
import { ImageJobError, ImageJobs, ServerBusy } from "../src/media/image-jobs.ts";
import { makePreview } from "../src/media/preview.ts";
import { imageCapacity } from "../src/media/capacity.ts";

/** Une « page » : moitié gauche noire, moitié droite blanche. */
function page(width = 3000, height = 2000): Buffer {
  const data = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const v = x < width / 2 ? 0 : 255;
      data.set([v, v, v, 255], (y * width + x) * 4);
    }
  return Buffer.from(jpeg.encode({ width, height, data }, 90).data);
}
const decoded = (data: Buffer) => jpeg.decode(data, { useTArray: true });

let dir: string;
let jobs: ImageJobs | null = null;
let scan: string;
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "stemma84-images-"));
  scan = path.join(dir, "acte.jpg");
  writeFileSync(scan, page());
});
afterEach(() => {
  jobs?.close();
  jobs = null;
  rmSync(dir, { recursive: true, force: true });
});
const cache = () => path.join(dir, "cache");

/** Les deux moteurs : sharp (le cas normal) et JavaScript pur (secours). */
describe.each(["sharp", "js"])("file d'attente des images (%s)", (engine) => {
  beforeEach(() => {
    if (engine === "js") process.env.STEMMA_IMAGE_ENGINE = "js";
    else delete process.env.STEMMA_IMAGE_ENGINE;
  });
  afterEach(() => {
    delete process.env.STEMMA_IMAGE_ENGINE;
  });

  it("fait l'aperçu dans un processus à part, comme avant, puis le sert depuis le cache", async () => {
    jobs = new ImageJobs({ cacheDir: cache() });
    const region = { left: 0.4, top: 0.1, width: 0.2, height: 0.1 };
    const p = await jobs.preview(scan, "image/jpeg", {});
    expect([p.width, p.height]).toEqual([1568, 1045]);
    expect(p.original).toEqual({ width: 3000, height: 2000 });
    const old = makePreview(page(), "image/jpeg");
    expect([old.width, old.height]).toEqual([p.width, p.height]);
    const image = decoded(p.data);
    expect(image.data[(10 * image.width + 10) * 4]).toBeLessThan(30);
    expect(image.data[(10 * image.width + 1500) * 4]).toBeGreaterThan(225);
    // Une autre partie du même scan ; en JavaScript pur, le scan décodé est gardé dans le cache.
    const part = await jobs.preview(scan, "image/jpeg", { region, rotate: 90, enhance: true });
    expect([part.width, part.height]).toEqual([200, 600]);
    const turned = decoded(part.data);
    // Tournée d'un quart : la limite noir / blanc (x = 1 500 dans l'original) est maintenant horizontale.
    expect(turned.data[(10 * turned.width + 100) * 4]).toBeLessThan(30);
    expect(turned.data[(590 * turned.width + 100) * 4]).toBeGreaterThan(225);
    if (engine === "js") expect(readdirSync(path.join(cache(), "raw"))).toHaveLength(1);
    // La même demande : servie sans travail.
    const before = jobs.stats.jobs;
    await jobs.preview(scan, "image/jpeg", { region, rotate: 90, enhance: true });
    expect(jobs.stats.jobs).toBe(before);
    expect(jobs.stats.cacheHits).toBe(1);
    expect(jobs.stats.workersStarted).toBe(1);
  });

  it("traite une image à la fois et répond « serveur occupé » au-delà de la file", async () => {
    jobs = new ImageJobs({ cacheDir: cache(), maxQueue: 1, slots: 1 });
    const calls = [0.1, 0.2, 0.3].map((top) => jobs!.preview(scan, "image/jpeg", { region: { left: 0, top, width: 1, height: 0.2 } }));
    const results = await Promise.allSettled(calls);
    expect(results.map((r) => r.status)).toEqual(["fulfilled", "fulfilled", "rejected"]);
    expect((results[2] as PromiseRejectedResult).reason).toBeInstanceOf(ServerBusy);
  });

  it("traite plusieurs images à la fois quand la machine le permet (avec sharp)", async () => {
    jobs = new ImageJobs({ cacheDir: cache(), slots: 3, maxQueue: 0, capacity: imageCapacity(process.env, engine as "sharp" | "js") });
    if (engine === "js") return expect(jobs.slots).toBe(1);
    const calls = [0.1, 0.2, 0.3].map((top) => jobs!.preview(scan, "image/jpeg", { region: { left: 0, top, width: 1, height: 0.2 } }));
    expect((await Promise.allSettled(calls)).map((r) => r.status)).toEqual(["fulfilled", "fulfilled", "fulfilled"]);
    expect(jobs.stats.workersStarted).toBe(3);
  });

  it("n'attend pas indéfiniment son tour", async () => {
    jobs = new ImageJobs({ cacheDir: cache(), maxWait: 5, slots: 1 });
    const [first, second] = await Promise.allSettled([jobs.preview(scan, "image/jpeg", {}), jobs.preview(scan, "image/jpeg", { enhance: true })]);
    expect(first.status).toBe("fulfilled");
    expect((second as PromiseRejectedResult).reason).toBeInstanceOf(ServerBusy);
  });

  it("survit à un travail trop long : seule cette demande échoue, la suivante passe", async () => {
    jobs = new ImageJobs({ cacheDir: cache(), jobTimeout: 1 });
    await expect(jobs.preview(scan, "image/jpeg", {})).rejects.toThrow(ImageJobError);
    jobs.close();
    jobs = new ImageJobs({ cacheDir: cache() });
    expect((await jobs.preview(scan, "image/jpeg", {})).width).toBe(1568);
  });

  it("signale une image illisible sans tomber", async () => {
    jobs = new ImageJobs({ cacheDir: cache() });
    const broken = path.join(dir, "abime.jpg");
    writeFileSync(broken, Buffer.from([0xff, 0xd8, 0xff, 0, 1, 2, 3]));
    await expect(jobs.preview(broken, "image/jpeg", {})).rejects.toThrow("image_unreadable");
    expect((await jobs.preview(scan, "image/jpeg", {})).width).toBe(1568);
  });

  it("convertit un TIFF de deux pages, page par page", async () => {
    jobs = new ImageJobs({ cacheDir: cache() });
    const pages = [40, 200].map((grey) => {
      const data = new Uint8Array(30 * 20 * 4).fill(grey);
      for (let i = 3; i < data.length; i += 4) data[i] = 255;
      return { width: 30, height: 20, data };
    });
    // Deux pages : on encode chacune puis on les met bout à bout avec UTIF.
    const ifds = pages.map((p, i) => ({ t256: [p.width], t257: [p.height], t258: [8, 8, 8, 8], t259: [1], t262: [2], t273: [4000 + i * 2400], t277: [4], t278: [p.height], t279: [2400], t284: [1], t338: [1] }));
    const head = new Uint8Array(UTIF.encode(ifds as unknown as UTIF.IFD[]));
    const tif = Buffer.alloc(4000 + 4800);
    tif.set(head, 0);
    pages.forEach((p, i) => tif.set(p.data, 4000 + i * 2400));
    const out = await jobs.storable(tif, "image/tiff");
    expect(out).toHaveLength(2);
    expect(out.map((p) => decoded(p.data).data[0]! > 120)).toEqual([false, true]);
    expect(await jobs.storable(page(10, 10), "image/jpeg")).toEqual([]);
  });

  it("garde le cache sous sa taille maximale", async () => {
    if (engine === "sharp") return;
    jobs = new ImageJobs({ cacheDir: cache(), cacheMb: 100 });
    // 4 000 × 3 000 en RVB brut : 36 Mo par scan ; 4 scans différents dépassent 100 Mo.
    const big = page(4000, 3000);
    for (let i = 0; i < 4; i++) {
      const file = path.join(dir, `vue${i}.jpg`);
      writeFileSync(file, big);
      await jobs.preview(file, "image/jpeg", {});
    }
    expect(readdirSync(path.join(cache(), "raw")).length).toBeLessThan(4);
  }, 60_000);
});
