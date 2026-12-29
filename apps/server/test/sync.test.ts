// Synchronisation entre le serveur de référence et l'application Windows : copie,
// échange dans les deux sens, conflits, images, arbre remplacé. Données fictives.
//
// Les deux serveurs tournent ici dans le même processus : le nom d'appareil des
// versions (tree/write.ts) est donc remis à la main avant chaque requête.
import { existsSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setRemoteFetch } from "../src/sync/client.ts";
import { getMeta, setMeta } from "../src/sync/common.ts";
import { setDevice } from "../src/tree/write.ts";
import { browser, testServer } from "./helpers.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

let hub: Awaited<ReturnType<typeof testServer>>;
let laptop: Awaited<ReturnType<typeof testServer>>;
let h: ReturnType<typeof browser>;
let l: ReturnType<typeof browser>;

/** Requête sur le serveur de référence, signée « server ». */
const onHub = (method: "GET" | "POST" | "PATCH" | "DELETE", url: string, body?: unknown) => {
  setDevice("server");
  return h.request(method, url, body);
};
/** Requête sur le portable, signée de son nom d'appareil une fois relié. */
const onLaptop = (method: "GET" | "POST" | "PATCH" | "DELETE", url: string, body?: unknown) => {
  setDevice(getMeta(laptop.store.realDb, "device_tag") ?? "server");
  return l.request(method, url, body);
};
/** Attend la fin de l'échange en cours sur le portable. */
async function finished() {
  for (let i = 0; i < 200; i++) {
    const state = (await l.request("GET", "/api/desktop/sync")).json;
    if (state.job && !state.job.running) return state;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error("échange trop long");
}

beforeEach(async () => {
  hub = await testServer();
  laptop = await testServer({ STEMMA_DESKTOP: "1" });
  h = browser(hub.app);
  l = browser(laptop.app);
  await h.request("POST", "/api/auth/setup", OWNER);
  await l.request("POST", "/api/auth/setup", OWNER);
  // Le portable joint le serveur de référence par app.inject, comme par le réseau.
  setRemoteFetch(async (url, init) => {
    setDevice("server");
    const response = await hub.app.inject({ method: init.method as "GET", url: url.replace("https://serveur.test", ""), headers: init.headers, payload: init.body });
    return { status: response.statusCode, json: async () => response.json(), arrayBuffer: async () => response.rawPayload.buffer.slice(response.rawPayload.byteOffset, response.rawPayload.byteOffset + response.rawPayload.byteLength) as ArrayBuffer };
  });
});
afterEach(async () => {
  setDevice("server");
  await hub.close();
  await laptop.close();
});

async function connect() {
  const key = (await onHub("POST", "/api/sync/devices", { name: "Portable des archives" })).json.key as string;
  expect(key.startsWith("stemma84sync_")).toBe(true);
  expect((await onLaptop("POST", "/api/desktop/sync/connect", { url: "https://serveur.test/", key })).json).toEqual({ ok: true });
  const state = await finished();
  expect(state.job.error).toBeNull();
  return { key, state };
}

describe("synchronisation", () => {
  it("copie l'arbre et les images, puis échange dans les deux sens avec les conflits", async () => {
    const jean = (await onHub("POST", "/api/persons", { given: "Jean", surname: "Fictif", sex: "M" })).json.id as string;
    const birth = (await onHub("POST", "/api/events", { personId: jean, type: "BIRT", date: "12 mars 1825" })).json.id as string;
    const source = (await onHub("POST", "/api/citations", { eventId: birth, newSource: { title: "Acte de naissance - FICTIF Jean", kind: "civil" } })).json.sourceId as string;
    const mediaId = (await onHub("POST", `/api/sources/${source}/images`, { data: PNG, fileName: "acte.png" })).json.mediaId as string;

    const { state } = await connect();
    expect(state.connected).toBe(true);
    expect(state.deviceName).toBe("Portable des archives");
    expect(state.job.result.filesReceived).toBe(1);
    // L'arbre et le fichier de l'image sont sur le portable.
    const record = (await onLaptop("GET", `/api/persons/${jean}`)).json;
    expect(record.events[0].citations[0].images[0].id).toBe(mediaId);
    const mediaPath = String(laptop.store.realDb.prepare("SELECT path FROM media WHERE id = ?").get(mediaId)!.path);
    expect(existsSync(path.join(laptop.config.mediaDir, mediaPath))).toBe(true);

    // Hors ligne : chacun modifie de son côté. La date est modifiée des deux côtés (conflit),
    // le lieu seulement sur le serveur, et une personne est créée sur le portable.
    await onHub("PATCH", `/api/events/${birth}`, { date: "13 mars 1825", placeName: "Villefictive" });
    await new Promise((r) => setTimeout(r, 5));
    await onLaptop("PATCH", `/api/events/${birth}`, { date: "14 mars 1825" });
    const marie = (await onLaptop("POST", "/api/persons", { given: "Marie", surname: "Fictif", sex: "F" })).json.id as string;
    expect((await onLaptop("GET", "/api/desktop/sync")).json.pending).toBeGreaterThan(0);

    await onLaptop("POST", "/api/desktop/sync/run");
    const after = await finished();
    expect(after.job.error).toBeNull();
    expect(after.job.result.conflicts).toBe(1);
    expect(after.pending).toBe(0);

    // Le serveur a la nouvelle personne et la date du portable (plus récente) ; le lieu du serveur reste.
    expect((await onHub("GET", `/api/persons/${marie}`)).status).toBe(200);
    const onServer = (await onHub("GET", `/api/persons/${jean}`)).json.events[0];
    expect(onServer.date).toBe("14 MAR 1825");
    expect(onServer.place.short).toContain("Villefictive");
    // Le portable a reçu le lieu.
    const onLaptopNow = (await onLaptop("GET", `/api/persons/${jean}`)).json.events[0];
    expect(onLaptopNow.place.short).toContain("Villefictive");
    expect(onLaptopNow.date).toBe("14 MAR 1825");

    // Le conflit garde la date écartée ; la rétablir la remet partout.
    const conflicts = (await onHub("GET", "/api/sync/conflicts")).json;
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]).toMatchObject({ table: "events", columns: ["date_gedcom", "date_sort"], kept: { value: { date_gedcom: "14 MAR 1825" } }, lost: { value: { date_gedcom: "13 MAR 1825" }, device: "server" } });
    await onHub("POST", `/api/sync/conflicts/${conflicts[0].id}/restore`);
    expect((await onHub("GET", "/api/sync/conflicts")).json).toHaveLength(0);
    await onLaptop("POST", "/api/desktop/sync/run");
    await finished();
    expect((await onLaptop("GET", `/api/persons/${jean}`)).json.events[0].date).toBe("13 MAR 1825");
  });

  it("envoie au serveur un foyer recensé saisi sur le portable, avec son foyer précédent", async () => {
    await connect();
    const enter = async (date: string, previous = "") => {
      const entry = { date, previous, source: { new: {} }, members: [{ key: "a", given: "Louis", surname: "Fictif", relation: "chef" }, { key: "b", given: "Rose", surname: "Essai", relation: "domestique" }] };
      const { fingerprint } = (await onLaptop("POST", "/api/census/preview", entry)).json;
      const saved = await onLaptop("POST", "/api/census", { ...entry, fingerprint });
      expect(saved.status, JSON.stringify(saved.json)).toBe(200);
      return saved.json.householdId as string;
    };
    const first = await enter("1891");
    const second = await enter("1896", `h:${first}`);
    await onLaptop("POST", "/api/desktop/sync/run", {});
    expect((await finished()).job.error).toBeNull();
    const onServer = (await onHub("GET", `/api/census/household?key=h:${second}`)).json;
    expect(onServer.members).toHaveLength(2);
    expect(onServer.comparison.previous.key).toBe(`h:${first}`);
  });

  it("envoie au serveur les images ajoutées sur le portable", async () => {
    const jean = (await onHub("POST", "/api/persons", { given: "Jean", surname: "Fictif", sex: "M" })).json.id as string;
    const birth = (await onHub("POST", "/api/events", { personId: jean, type: "BIRT", date: "1825" })).json.id as string;
    await connect();
    const source = (await onLaptop("POST", "/api/citations", { eventId: birth, newSource: { title: "Acte de naissance - FICTIF Jean", kind: "civil" } })).json.sourceId as string;
    const mediaId = (await onLaptop("POST", `/api/sources/${source}/images`, { data: PNG, fileName: "acte.png" })).json.mediaId as string;
    await onLaptop("POST", "/api/desktop/sync/run");
    const state = await finished();
    expect(state.job.error).toBeNull();
    expect(state.job.result.filesSent).toBe(1);
    const file = await hub.app.inject({ method: "GET", url: `/api/media/${mediaId}/file`, headers: { cookie: "" } });
    expect(file.statusCode).toBe(401);
    expect((await onHub("GET", `/api/media/${mediaId}/file`)).status).toBe(200);
  });

  it("limite la clé à la synchronisation et demande une nouvelle copie quand l'arbre du serveur est remplacé", async () => {
    const { key } = await connect();
    // La clé ne lit pas l'arbre par l'API ordinaire, et ne gère pas les portables.
    const asKey = (url: string) => hub.app.inject({ method: "GET", url, headers: { authorization: `Bearer ${key}` } });
    expect((await asKey("/api/persons")).statusCode).toBe(403);
    expect((await asKey("/api/sync/devices")).statusCode).toBe(403);
    expect((await asKey("/api/sync/snapshot")).statusCode).toBe(200);

    // Arbre du serveur remplacé (restauration, import) : l'échange est refusé, une recopie est proposée.
    setMeta(hub.store.realDb, "epoch", "autre-arbre");
    await onLaptop("POST", "/api/desktop/sync/run");
    const state = await finished();
    expect(state.job.error).toBe("server_replaced");
    expect(state.needsCopy).toBe(true);
    await onLaptop("POST", "/api/desktop/sync/recopy");
    expect((await finished()).job.error).toBeNull();
    expect((await onLaptop("GET", "/api/desktop/sync")).json.needsCopy).toBe(false);

    // Portable retiré sur le serveur : la clé ne marche plus.
    const id = (await onHub("GET", "/api/sync/devices")).json[0].id;
    await onHub("DELETE", `/api/sync/devices/${id}`);
    await onLaptop("POST", "/api/desktop/sync/run");
    expect((await finished()).job.error).toBe("bad_key");
  });
});
