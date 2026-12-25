// Carte des lieux : création des lieux, événements par lieu, parcours d'une personne,
// ancêtres et descendants, placement d'après le catalogue. Données fictives.
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { completePlaces } from "../src/routes/places.ts";
import { setGeoFetch } from "../src/catalogues/geocode.ts";
import { setCountryFetch } from "../src/catalogues/countries.ts";
import { deflateRawSync } from "node:zlib";

/** Petite archive ZIP d'un seul fichier (méthode deflate), comme celles de GeoNames. */
function zipOf(name: string, content: string): Buffer {
  const data = deflateRawSync(Buffer.from(content, "utf8"));
  const raw = Buffer.from(content, "utf8");
  const fileName = Buffer.from(name, "utf8");
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(raw.length, 22);
  local.writeUInt16LE(fileName.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(raw.length, 24);
  central.writeUInt16LE(fileName.length, 28);
  central.writeUInt32LE(0, 42);
  const centralAt = local.length + fileName.length + data.length;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + fileName.length, 12);
  end.writeUInt32LE(centralAt, 16);
  return Buffer.concat([local, fileName, data, central, fileName, end]);
}
import { browser, testServer } from "./helpers.ts";

const OWNER = { username: "proprietaire", displayName: "Propriétaire", password: "cheval agrafe batterie" };

let t: Awaited<ReturnType<typeof testServer>>;
let b: ReturnType<typeof browser>;
beforeEach(async () => {
  t = await testServer();
  b = browser(t.app);
  await b.request("POST", "/api/auth/setup", OWNER);
});
afterEach(async () => {
  await t.close();
});

const person = async (given: string, surname: string, sex = "M") => (await b.request("POST", "/api/persons", { given, surname, sex })).json.id as string;

describe("lieux et carte", () => {
  it("crée, modifie et supprime un lieu, sans doublon", async () => {
    const created = await b.request("POST", "/api/places", { name: "villeneuve-exemple", postalCode: "30999", departmentCode: "30", departmentName: "Gard", gps: "43.9, 4.1" });
    expect(created.status).toBe(200);
    const id = created.json.id as string;
    expect((await b.request("POST", "/api/places", { name: "Villeneuve-Exemple", postalCode: "30999", departmentCode: "30" })).json).toEqual({ id, existing: true });

    let map = (await b.request("GET", "/api/places/map")).json;
    expect(map.places).toEqual([expect.objectContaining({ id, name: "Villeneuve-Exemple", short: "Villeneuve-Exemple (30)", latitude: 43.9, longitude: 4.1 })]);

    expect((await b.request("PATCH", `/api/places/${id}`, { gps: "" })).status).toBe(200);
    expect((await b.request("PATCH", `/api/places/${id}`, { departmentCode: "Gard" })).json).toEqual({ error: "bad_department" });
    map = (await b.request("GET", "/api/places/map")).json;
    expect(map.places[0]).toMatchObject({ latitude: null, longitude: null });

    // Un lieu qui sert à un événement ne se supprime pas.
    const jean = await person("Jean", "Fictif");
    const birth = (await b.request("POST", "/api/events", { personId: jean, type: "BIRT", date: "1850", placeId: id })).json.id as string;
    expect((await b.request("DELETE", `/api/places/${id}`)).json).toEqual({ error: "place_in_use" });
    await b.request("DELETE", `/api/events/${birth}`);
    expect((await b.request("DELETE", `/api/places/${id}`)).status).toBe(200);
    expect((await b.request("GET", "/api/places/map")).json.places).toEqual([]);
  });

  it("montre les personnes de chaque lieu, le parcours d'une vie, les ancêtres et les descendants", async () => {
    const village = (await b.request("POST", "/api/places", { name: "Villeneuve-Exemple", departmentCode: "30", gps: "43.9, 4.1" })).json.id as string;
    const ville = (await b.request("POST", "/api/places", { name: "Saint-Fictif", departmentCode: "30", gps: "43.8, 4.3" })).json.id as string;
    const pierre = await person("Pierre", "Dupont");
    const anne = (await b.request("POST", `/api/persons/${pierre}/relatives`, { relation: "partner", newPerson: { given: "Anne", surname: "Martin", sex: "F" } })).json;
    const jean = (await b.request("POST", `/api/persons/${pierre}/relatives`, { relation: "child", familyId: anne.familyId, newPerson: { given: "Jean", surname: "Dupont", sex: "M" } })).json.personId as string;

    await b.request("POST", "/api/events", { personId: pierre, type: "BIRT", date: "1800", placeId: village });
    await b.request("POST", "/api/events", { familyId: anne.familyId, type: "MARR", date: "1825", placeId: ville });
    await b.request("POST", "/api/events", { personId: jean, type: "BIRT", date: "1826", placeId: ville, placeDetail: "Le Moulin", placeDetailGps: "43.81, 4.31" });
    await b.request("POST", "/api/events", { personId: pierre, type: "DEAT", date: "1860", placeId: village });

    const map = (await b.request("GET", "/api/places/map")).json;
    expect(map.events).toHaveLength(4);
    expect(map.events.find((e: { category: string }) => e.category === "union")).toMatchObject({ placeId: ville, year: 1825, people: [pierre, anne.personId] });
    expect(map.events.find((e: { detail: string }) => e.detail === "Le Moulin")).toMatchObject({ latitude: 43.81, longitude: 4.31, people: [jean] });
    expect(map.people[jean]).toBe("DUPONT Jean");

    const atVillage = (await b.request("GET", `/api/places/${village}/events`)).json;
    expect(atVillage.events.map((e: { type: string; year: number }) => `${e.type} ${e.year}`)).toEqual(["BIRT 1800", "DEAT 1860"]);
    expect(atVillage.events[0].people).toEqual([{ id: pierre, name: "DUPONT Pierre" }]);

    const journey = (await b.request("GET", `/api/places/journey?id=${pierre}`)).json;
    expect(journey.steps.map((s: { type: string; place: string }) => `${s.type} ${s.place}`)).toEqual(["BIRT Villeneuve-Exemple (30)", "MARR Saint-Fictif (30)", "DEAT Villeneuve-Exemple (30)"]);

    // Ancêtres de Jean : lui et ses parents ; descendants d'Anne : elle et Jean.
    const ancestors = (await b.request("GET", `/api/places/map?person=${jean}&scope=ancestors`)).json;
    expect(ancestors.events).toHaveLength(4);
    const descendants = (await b.request("GET", `/api/places/map?person=${anne.personId}&scope=descendants`)).json;
    expect(descendants.events.map((e: { year: number }) => e.year).sort()).toEqual([1825, 1826]);
    expect((await b.request("GET", `/api/places/map?person=${jean}&scope=cousins`)).status).toBe(400);
    expect((await b.request("GET", "/api/places/journey?id=inconnu")).status).toBe(404);
  });

  it("index des lieux : usages, Remplacer par, suppression des lieux inutilisés", async () => {
    const good = (await b.request("POST", "/api/places", { name: "Bourg-Exemple", departmentCode: "30", gps: "43.9, 4.1" })).json.id as string;
    const twin = (await b.request("POST", "/api/places", { name: "Bourg Exemple" })).json.id as string;
    const empty = (await b.request("POST", "/api/places", { name: "Hameau-Oublié" })).json.id as string;
    const jean = await person("Jean", "Fictif");
    await b.request("POST", "/api/events", { personId: jean, type: "BIRT", date: "1850", placeId: twin, placeDetail: "Le Moulin", placeDetailGps: "43.91, 4.11" });
    await b.request("POST", "/api/events", { personId: jean, type: "DEAT", date: "1900", placeId: twin, placeDetail: "le moulin " });
    await b.request("POST", "/api/events", { personId: jean, type: "RESI", date: "1880", placeId: good, placeDetail: "Rue Haute" });
    // Une recherche dans ce lieu (l'écran Recherches la rattache au lieu de l'événement visé).
    const task = (await b.request("POST", "/api/research", { personId: jean, eventType: "MARR" })).json.id as string;
    t.store.db.prepare("UPDATE research_tasks SET place_id = ? WHERE id = ?").run(twin, task);

    let index = (await b.request("GET", "/api/places/index")).json as { id: string; events: number; research: number; subdivisions: number; placedSubdivisions: number }[];
    const row = (id: string) => index.find((p) => p.id === id)!;
    expect(row(twin)).toMatchObject({ events: 2, research: 1, subdivisions: 1, placedSubdivisions: 1 });
    expect(row(good)).toMatchObject({ events: 1, research: 0, subdivisions: 1, placedSubdivisions: 0 });
    expect(row(empty)).toMatchObject({ events: 0, research: 0, subdivisions: 0 });

    // Remplacer par : tout passe au bon lieu, le double disparaît.
    expect((await b.request("POST", `/api/places/${twin}/replace`, { by: twin })).json).toEqual({ error: "same_place" });
    expect((await b.request("POST", `/api/places/${twin}/replace`, { by: good })).json).toEqual({ moved: 3 });
    index = (await b.request("GET", "/api/places/index")).json;
    expect(index.map((p) => p.id).sort()).toEqual([good, empty].sort());
    expect(row(good)).toMatchObject({ events: 3, research: 1, subdivisions: 2 });

    // Seuls les lieux qui ne servent à rien sont supprimés.
    expect((await b.request("POST", "/api/places/remove-unused", {})).json).toEqual({ removed: 1 });
    index = (await b.request("GET", "/api/places/index")).json;
    expect(index.map((p) => p.id)).toEqual([good]);
  });

  it("fiche du lieu : note et variantes (ancien nom)", async () => {
    const main = (await b.request("POST", "/api/places", { name: "Ville-Exemple", gps: "45, 5", notes: "Ancienne paroisse", notesPrivate: true })).json.id as string;
    const old = (await b.request("POST", "/api/places", { name: "Vieille-Exemple" })).json.id as string;
    const other = (await b.request("POST", "/api/places", { name: "Autre-Exemple" })).json.id as string;
    const jean = await person("Jean", "Fictif");
    await b.request("POST", "/api/events", { personId: jean, type: "BIRT", date: "1750", placeId: old });

    expect((await b.request("PATCH", `/api/places/${old}`, { variantOf: old })).json).toEqual({ error: "same_place" });
    expect((await b.request("PATCH", `/api/places/${old}`, { variantOf: main })).status).toBe(200);
    // Une variante n'a pas de variante, et un lieu principal n'en devient pas une.
    expect((await b.request("PATCH", `/api/places/${other}`, { variantOf: old })).json).toEqual({ error: "variant_of_variant" });
    expect((await b.request("PATCH", `/api/places/${main}`, { variantOf: other })).json).toEqual({ error: "has_variants" });
    // Le lieu principal ne se supprime pas tant qu'il a des variantes.
    expect((await b.request("DELETE", `/api/places/${main}`)).json).toEqual({ error: "place_in_use" });

    // Carte : l'événement de la variante est au lieu principal ; fiche : la variante et son événement.
    const map = (await b.request("GET", "/api/places/map")).json;
    expect(map.places.map((p: { id: string }) => p.id)).not.toContain(old);
    expect(map.events).toEqual([expect.objectContaining({ placeId: main })]);
    const detail = (await b.request("GET", `/api/places/${main}/events`)).json;
    expect(detail).toMatchObject({ notes: "Ancienne paroisse", notesPrivate: true, variants: [{ id: old, short: "Vieille-Exemple" }] });
    expect(detail.events).toHaveLength(1);
    const index = (await b.request("GET", "/api/places/index")).json as { id: string; variantOf: string | null }[];
    expect(index.find((p) => p.id === old)?.variantOf).toBe(main);

    // Retirer la variante.
    await b.request("PATCH", `/api/places/${old}`, { variantOf: null });
    expect((await b.request("GET", `/api/places/${main}/events`)).json.variants).toEqual([]);
  });

  it("subdivisions : lues dans les événements, renommées, placées, remplacées, et reprises à la saisie", async () => {
    const place = (await b.request("POST", "/api/places", { name: "Bourg-Exemple" })).json.id as string;
    const jean = await person("Jean", "Fictif");
    const ev = async (type: string, placeDetail: string, placeDetailGps?: string) =>
      (await b.request("POST", "/api/events", { personId: jean, type, placeId: place, placeDetail, placeDetailGps })).json.id as string;
    await ev("BIRT", "Le Moulin", "43.91, 4.11");
    // Même hameau tapé autrement : mêmes coordonnées, reprises seules.
    await ev("RESI", "le moulin");
    await ev("DEAT", "Moulin");
    await ev("BURI", "12 rue Haute");
    let subs = (await b.request("GET", `/api/places/${place}/subdivisions`)).json;
    expect(subs).toEqual([
      { name: "12 rue Haute", events: 1, latitude: null, longitude: null },
      { name: "Le Moulin", events: 2, latitude: 43.91, longitude: 4.11 },
      { name: "Moulin", events: 1, latitude: null, longitude: null },
    ]);
    // Placer l'adresse, renommer, puis fondre « Moulin » dans « Le Moulin ».
    expect((await b.request("POST", `/api/places/${place}/subdivisions/update`, { from: "12 rue haute", name: "12, rue Haute", gps: "43.9, 4.1" })).json).toEqual({ changed: 1 });
    expect((await b.request("POST", `/api/places/${place}/subdivisions/replace`, { from: "Moulin", by: "Le Moulin" })).json).toEqual({ changed: 1 });
    subs = (await b.request("GET", `/api/places/${place}/subdivisions`)).json;
    expect(subs).toEqual([
      { name: "12, rue Haute", events: 1, latitude: 43.9, longitude: 4.1 },
      { name: "Le Moulin", events: 3, latitude: 43.91, longitude: 4.11 },
    ]);
    expect((await b.request("POST", `/api/places/${place}/subdivisions/update`, { from: "Inconnu", name: "X" })).json).toEqual({ error: "not_found" });
  });

  it("cherche un lieu sur OpenStreetMap ou à l'IGN, et crée le lieu trouvé", async () => {
    const asked: string[] = [];
    setGeoFetch(async (url) => {
      asked.push(url);
      if (url.includes("data.geopf.fr"))
        return Response.json({
          features: [{ geometry: { coordinates: [4.1, 43.9] }, properties: { label: "Le Moulin 30999 Bourg-Exemple", city: "Bourg-Exemple", postcode: "30999", context: "30, Gard, Occitanie", type: "locality" } }],
        });
      return Response.json([
        { display_name: "Ville-Exemple, Pays-Exemple", lat: "48.2", lon: "16.37", addresstype: "city", address: { city: "Ville-Exemple", country: "Autriche", country_code: "at", state: "Région-Exemple" } },
      ]);
    });
    try {
      const ign = (await b.request("GET", "/api/places/geocode?source=ign&q=Le%20Moulin%20Bourg-Exemple")).json;
      expect(ign).toEqual([
        expect.objectContaining({ source: "ign", name: "Bourg-Exemple", postalCode: "30999", departmentCode: "30", departmentName: "Gard", regionName: "Occitanie", country: "France", latitude: 43.9, longitude: 4.1 }),
      ]);
      const osm = (await b.request("GET", "/api/places/geocode?source=osm&q=Ville-Exemple")).json;
      expect(osm).toEqual([expect.objectContaining({ source: "osm", name: "Ville-Exemple", country: "Autriche", departmentCode: null, regionName: "Région-Exemple", latitude: 48.2 })]);
      // Seul le texte cherché part : rien d'autre de l'arbre.
      expect(asked.every((u) => !u.includes("Fictif"))).toBe(true);
      expect((await b.request("GET", "/api/places/geocode?source=autre&q=x")).status).toBe(400);

      // Le lieu trouvé est créé avec ses champs et ses coordonnées.
      const jean = await person("Jean", "Fictif");
      await b.request("POST", "/api/events", {
        personId: jean,
        type: "DEAT",
        placeName: "Ville-Exemple",
        placeCountry: "Autriche",
        placeFound: { postalCode: null, departmentName: null, regionName: "Région-Exemple", latitude: 48.2, longitude: 16.37 },
      });
      const map = (await b.request("GET", "/api/places/map")).json;
      expect(map.places).toEqual([expect.objectContaining({ short: "Ville-Exemple (Autriche)", regionName: "Région-Exemple", latitude: 48.2, longitude: 16.37 })]);

      // Hors connexion : le serveur le dit.
      setGeoFetch(async () => {
        throw new Error("hors ligne");
      });
      expect((await b.request("GET", "/api/places/geocode?source=osm&q=Ville")).json).toEqual({ error: "geocode_unavailable" });
    } finally {
      setGeoFetch((url, init) => fetch(url, init));
    }
  });

  it("télécharge un pays, propose ses villes à la saisie, puis le retire", async () => {
    const asked: string[] = [];
    // Deux lieux habités fictifs (classe P) et une montagne (classe T, écartée).
    const rows = [
      ["1", "Bourg-Fictif", "Bourg-Fictif", "", "36.7", "3.05", "P", "PPLA", "DZ", "", "01", "0101", "", "", "1200"],
      ["2", "Bourg-Fictif-Haut", "Bourg-Fictif-Haut", "", "36.8", "3.1", "P", "PPL", "DZ", "", "01", "", "", "", "300"],
      ["3", "Mont-Fictif", "Mont-Fictif", "", "36.9", "3.2", "T", "MT", "DZ", "", "01", "", "", "", "0"],
    ].map((r) => r.join("\t"));
    setCountryFetch(async (url) => {
      asked.push(url);
      if (url.endsWith("admin1CodesASCII.txt")) return new Response("DZ.01\tRégion-Fictive\tRegion-Fictive\t1\nFR.11\tAutre\tAutre\t2\n");
      if (url.endsWith("admin2Codes.txt")) return new Response("DZ.01.0101\tDistrict-Fictif\tDistrict-Fictif\t3\n");
      if (url.endsWith("/DZ.zip")) return new Response(new Uint8Array(zipOf("DZ.txt", rows.join("\n") + "\n")));
      return new Response("", { status: 404 });
    });
    try {
      const before = (await b.request("GET", "/api/places/countries")).json;
      expect(before.installed).toEqual([]);
      expect(before.available).toContainEqual({ code: "DZ", name: "Algérie" });
      const done = (await b.request("POST", "/api/places/countries/dz")).json;
      expect(done).toMatchObject({ code: "DZ", name: "Algérie", places: 2 });
      // Seul le code du pays part sur le réseau.
      expect(asked.every((u) => u.startsWith("https://download.geonames.org/export/dump/"))).toBe(true);
      expect((await b.request("GET", "/api/places/countries")).json.installed).toEqual([expect.objectContaining({ code: "DZ", places: 2 })]);

      const found = (await b.request("GET", "/api/places/catalogue?q=bourg-fictif")).json;
      expect(found.map((c: { name: string }) => c.name)).toEqual(["Bourg-Fictif", "Bourg-Fictif-Haut"]);
      expect(found[0]).toMatchObject({ country: "Algérie", departmentName: "District-Fictif", regionName: "Région-Fictive", latitude: 36.7, departmentCode: null });

      expect((await b.request("POST", "/api/places/countries/XX")).status).toBe(404);
      expect((await b.request("DELETE", "/api/places/countries/DZ")).json).toEqual({ ok: true });
      expect((await b.request("GET", "/api/places/catalogue?q=bourg-fictif")).json).toEqual([]);
    } finally {
      setCountryFetch((url) => fetch(url));
    }
  });

  it("crée le lieu choisi pendant la frappe : commune du catalogue ou autre pays, sans confondre les homonymes", async () => {
    // Catalogue fictif : une seule commune « Bourg-Exemple », dans le Gard.
    const dir = mkdtempSync(path.join(tmpdir(), "stemma-catalogue-"));
    const file = path.join(dir, "catalogues.db");
    const catalogue = new DatabaseSync(file);
    catalogue.exec(`CREATE TABLE communes (name TEXT, folded TEXT, kind TEXT, department_code TEXT, department_name TEXT, region_name TEXT, country TEXT, postal_codes TEXT, latitude REAL, longitude REAL);
      INSERT INTO communes VALUES ('Bourg-Exemple', 'bourg-exemple', 'current', '30', 'Gard', 'Occitanie', 'France', '30999', 43.9, 4.1);`);
    catalogue.close();
    const before = process.env.STEMMA_CATALOGUES;
    process.env.STEMMA_CATALOGUES = file;
    try {
      const jean = await person("Jean", "Fictif");
      // La commune du catalogue : département, région, code postal et coordonnées remplis.
      const fr = (await b.request("POST", "/api/events", { personId: jean, type: "BIRT", date: "1850", placeName: "Bourg-Exemple", placeDepartment: "30" })).json.id as string;
      // Le même nom dans un autre pays : un autre lieu, sans coordonnées françaises.
      const abroad = (await b.request("POST", "/api/events", { personId: jean, type: "DEAT", date: "1900", placeName: "Bourg-Exemple", placeCountry: "Autriche" })).json.id as string;
      // Choisis de nouveau : les mêmes lieux, sans doublon.
      const again = (await b.request("POST", "/api/events", { personId: jean, type: "RESI", date: "1880", placeName: "bourg-exemple", placeCountry: "autriche" })).json.id as string;
      const places = (await b.request("GET", "/api/places")).json as { id: string; short: string }[];
      expect(places.map((p) => p.short).sort()).toEqual(["Bourg-Exemple (30)", "Bourg-Exemple (Autriche)"]);
      const map = (await b.request("GET", "/api/places/map")).json;
      const byShort = Object.fromEntries(map.places.map((p: { short: string }) => [p.short, p]));
      expect(byShort["Bourg-Exemple (30)"]).toMatchObject({ departmentName: "Gard", regionName: "Occitanie", postalCode: "30999", country: "France", latitude: 43.9, longitude: 4.1 });
      expect(byShort["Bourg-Exemple (Autriche)"]).toMatchObject({ departmentCode: null, country: "Autriche", latitude: null, longitude: null });
      // Décès et domicile dans le lieu autrichien, naissance dans la commune du Gard.
      const eventsAt = (short: string) => map.events.filter((e: { placeId: string }) => e.placeId === byShort[short].id).length;
      expect(eventsAt("Bourg-Exemple (Autriche)")).toBe(2);
      expect(eventsAt("Bourg-Exemple (30)")).toBe(1);
      expect([fr, abroad, again].every(Boolean)).toBe(true);
      expect((await b.request("POST", "/api/events", { personId: jean, type: "BURI", placeName: "Bourg-Exemple", placeDepartment: "Gard" })).json).toEqual({ error: "bad_department" });
    } finally {
      if (before === undefined) delete process.env.STEMMA_CATALOGUES;
      else process.env.STEMMA_CATALOGUES = before;
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("place les communes d'après le catalogue, sauf les homonymes sans département", () => {
    const catalogue = new DatabaseSync(":memory:");
    catalogue.exec(`CREATE TABLE communes (name TEXT, folded TEXT, department_code TEXT, department_name TEXT, latitude REAL, longitude REAL);
      INSERT INTO communes VALUES ('Villeneuve-Exemple', 'villeneuve-exemple', '30', 'Gard', 43.9, 4.1);
      INSERT INTO communes VALUES ('Saint-Fictif', 'saint-fictif', '30', 'Gard', 43.8, 4.3);
      INSERT INTO communes VALUES ('Saint-Fictif', 'saint-fictif', '84', 'Vaucluse', 44.0, 5.0);
      INSERT INTO communes VALUES ('Unique-Fictif', 'unique-fictif', '13', 'Bouches-du-Rhône', 43.5, 5.4);`);
    const db = t.store.db;
    const now = "2026-12-20T00:00:00.000Z";
    const insert = db.prepare("INSERT INTO places (id, name, postal_code, department_code, department_name, country, latitude, longitude, created_at, updated_at, version) VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?)");
    insert.run("p1", "Villeneuve-Exemple", "30999", null, null, "France", now, now, "v1");
    insert.run("p2", "Saint-Fictif", null, null, "Vaucluse", "France", now, now, "v2");
    insert.run("p3", "Saint-Fictif", null, null, null, "France", now, now, "v3");
    insert.run("p4", "Unique-Fictif", null, null, null, "France", now, now, "v4");
    insert.run("p5", "Unique-Fictif", null, null, null, "Belgique", now, now, "v5");

    expect(completePlaces(db, catalogue)).toEqual({ placed: 3, remaining: 2 });
    const at = (id: string) => db.prepare("SELECT latitude, longitude FROM places WHERE id = ?").get(id);
    expect(at("p1")).toEqual({ latitude: 43.9, longitude: 4.1 }); // département déduit du code postal
    expect(at("p2")).toEqual({ latitude: 44.0, longitude: 5.0 }); // par le nom du département
    expect(at("p3")).toEqual({ latitude: null, longitude: null }); // deux Saint-Fictif : on ne devine pas
    expect(at("p4")).toEqual({ latitude: 43.5, longitude: 5.4 }); // un seul de ce nom
    expect(at("p5")).toEqual({ latitude: null, longitude: null }); // hors de France
  });
});
