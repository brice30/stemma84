// Conversion en JPEG des TIFF et BMP : au classement, et pour ceux déjà rangés. Images fabriquées.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import jpeg from "jpeg-js";
import UTIF from "utif";
import { decodePages, toStorable } from "../src/media/decode.ts";
import { convertStoredImages } from "../src/media/convert-stored.ts";
import { insertRow } from "../src/tree/write.ts";
import { browser, testServer } from "./helpers.ts";

/** Un TIFF non compressé, d'une ou plusieurs pages, chacune d'une seule couleur. */
function tiff(pages: { width: number; height: number; grey: number }[]): Buffer {
  const all = pages;
  let offset = 4000;
  const ifds = all.map((p) => {
    const size = p.width * p.height * 4;
    const ifd: Record<string, number[]> = {
      t256: [p.width], t257: [p.height], t258: [8, 8, 8, 8], t259: [1], t262: [2], t273: [offset], t277: [4], t278: [p.height], t279: [size], t284: [1], t338: [1],
    };
    offset += size;
    return ifd;
  });
  const head = new Uint8Array(UTIF.encode(ifds as unknown as UTIF.IFD[]));
  const out = Buffer.alloc(offset);
  out.set(head, 0);
  let at = 4000;
  for (const p of all) {
    for (let i = 0; i < p.width * p.height; i++) out.set([p.grey, p.grey, p.grey, 255], at + i * 4);
    at += p.width * p.height * 4;
  }
  return out;
}

/** Un BMP 24 bits de 2 × 1 : un pixel rouge, un pixel bleu. */
function bmp(): Buffer {
  const row = Buffer.from([0, 0, 255, 255, 0, 0, 0, 0]); // B, V, R puis B, V, R, et 2 octets de bourrage
  const header = Buffer.alloc(54);
  header.write("BM", 0, "latin1");
  header.writeUInt32LE(54 + row.length, 2);
  header.writeUInt32LE(54, 10);
  header.writeUInt32LE(40, 14);
  header.writeInt32LE(2, 18);
  header.writeInt32LE(1, 22);
  header.writeUInt16LE(1, 26);
  header.writeUInt16LE(24, 28);
  header.writeUInt32LE(row.length, 34);
  return Buffer.concat([header, row]);
}

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };

describe("image conversion", () => {
  it("reads TIFF pages and BMP colours", () => {
    const pages = decodePages(tiff([{ width: 30, height: 20, grey: 10 }, { width: 20, height: 30, grey: 240 }]), "image/tiff")!;
    expect(pages.map((p) => [p.width, p.height, p.data[0]])).toEqual([[30, 20, 10], [20, 30, 240]]);
    const [pixels] = decodePages(bmp(), "image/bmp")!;
    expect([...pixels!.data.slice(0, 8)]).toEqual([255, 0, 0, 255, 0, 0, 255, 255]);
    expect(toStorable(Buffer.from("x"), "image/jpeg")).toEqual([]);
    expect(() => toStorable(Buffer.from("II*\0garbage"), "image/tiff")).toThrow("image_unreadable");
  });
});

describe("conversion au classement et des images déjà rangées", () => {
  let t: Awaited<ReturnType<typeof testServer>>;
  let b: ReturnType<typeof browser>;
  beforeEach(async () => {
    t = await testServer();
    b = browser(t.app);
    await b.request("POST", "/api/auth/setup", OWNER);
  });
  afterEach(async () => t.close());

  const send = (sourceId: string, data: Buffer, fileName: string) =>
    b.request("POST", `/api/sources/${sourceId}/images`, { data: `data:image/tiff;base64,${data.toString("base64")}`, fileName });

  it("range un TIFF en JPEG, et un TIFF de plusieurs pages en une image par page, dans l'ordre", async () => {
    const source = (await b.request("POST", "/api/sources", { title: "Registre (fictif)", callNumber: "GG 1", view: "3" })).json.id as string;
    const one = await send(source, tiff([{ width: 40, height: 30, grey: 50 }]), "scan_0003.tif");
    expect(one.status).toBe(200);
    expect(one.json.notice).toBe("converted");
    expect(one.json.path).toMatch(/\.jpg$/);
    const file = readFileSync(path.join(t.config.mediaDir, one.json.path));
    expect(jpeg.decode(file).width).toBe(40);

    const many = await send(source, tiff([{ width: 40, height: 30, grey: 20 }, { width: 40, height: 30, grey: 230 }]), "cahier.tif");
    expect(many.json).toMatchObject({ notice: "converted_pages", pages: 2 });
    const images = (await b.request("GET", `/api/sources/${source}`)).json.images as { id: string; mimeType: string }[];
    expect(images.map((i) => i.mimeType)).toEqual(["image/jpeg", "image/jpeg", "image/jpeg"]);
    expect(images.slice(-2).map((i) => i.id)).toEqual(many.json.mediaIds);

    const bmpSent = await b.request("POST", `/api/sources/${source}/images`, { data: bmp().toString("base64"), fileName: "photo.bmp" });
    expect(bmpSent.json.notice).toBe("converted");
    expect((await b.request("POST", `/api/sources/${source}/images`, { data: Buffer.from("II*\0garbage").toString("base64"), fileName: "abime.tif" })).json.error).toBe("image_unreadable");
  });

  it("convertit au démarrage les TIFF déjà rangés, pages comprises, et laisse un fichier illisible", async () => {
    const source = (await b.request("POST", "/api/sources", { title: "Registre (fictif)" })).json.id as string;
    const db = t.store.realDb;
    mkdirSync(t.config.mediaDir, { recursive: true });
    const put = (name: string, data: Buffer, position: number) => {
      writeFileSync(path.join(t.config.mediaDir, name), data);
      return insertRow(db, "media", { path: name, original_name: name, mime_type: "image/tiff", sha256: "x", size_bytes: data.length, source_id: source, view: null, position });
    };
    const first = put("ancien_1.tif", tiff([{ width: 10, height: 10, grey: 0 }, { width: 10, height: 10, grey: 255 }]), 0);
    const last = put("ancien_2.tif", tiff([{ width: 10, height: 10, grey: 90 }]), 1);
    const broken = put("abime.tif", Buffer.from("II*\0garbage"), 2);

    expect(convertStoredImages(db, t.config.mediaDir)).toEqual({ converted: 2, failed: 1 });
    const rows = db.prepare("SELECT id, path, mime_type FROM media WHERE source_id = ? AND deleted_at IS NULL ORDER BY position").all(source) as { id: string; path: string; mime_type: string }[];
    expect(rows).toHaveLength(4);
    expect(rows[0]).toMatchObject({ id: first, path: "ancien_1.jpg", mime_type: "image/jpeg" });
    expect(rows[1]).toMatchObject({ path: "ancien_1_p2.jpg", mime_type: "image/jpeg" });
    expect(rows[2]).toMatchObject({ id: last, path: "ancien_2.jpg" });
    expect(rows[3]).toMatchObject({ id: broken, mime_type: "image/tiff" });
    expect(existsSync(path.join(t.config.mediaDir, "ancien_1.tif"))).toBe(false);
    expect(existsSync(path.join(t.config.mediaDir, "abime.tif"))).toBe(true);
    // Une seconde fois : plus rien à faire (le fichier illisible reste signalé).
    expect(convertStoredImages(db, t.config.mediaDir)).toEqual({ converted: 0, failed: 1 });
  });
});
