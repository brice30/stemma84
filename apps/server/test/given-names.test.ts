import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fold } from "@stemma84/core";
import { FEASTS, feastDay } from "../src/persons/feast-days.ts";
import { allGivenNames } from "../src/persons/rare-names.ts";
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

describe("fêtes des prénoms", () => {
  it("n'a que des jours valables et un seul jour par prénom", () => {
    for (const { name, day } of FEASTS) {
      expect(new Date(`2000-${day}T00:00:00Z`).toISOString().slice(5, 10), name).toBe(day);
    }
    const seen = FEASTS.map((f) => fold(f.name));
    expect(seen.filter((n, i) => seen.indexOf(n) !== i)).toEqual([]);
  });

  it("trouve une fête sans tenir compte des accents ni des majuscules", () => {
    expect(feastDay("Étienne")).toBe("12-26");
    expect(feastDay("CUNEGONDE")).toBe("03-03");
    expect(feastDay("Zéphirolin")).toBeNull();
  });
});

describe("tous les prénoms", () => {
  it("les range du plus rare au plus donné, avec les chiffres de chaque sexe", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "stemma-prenoms-"));
    const file = path.join(dir, "catalogues.db");
    const catalogue = new DatabaseSync(file);
    catalogue.exec(`CREATE TABLE given_names (name TEXT, folded TEXT, usual_sex TEXT, births_male INTEGER, births_female INTEGER);
      INSERT INTO given_names VALUES ('Claude', 'claude', 'M', 400000, 50000), ('Antoine', 'antoine', 'M', 300000, 0), ('Pancrace', 'pancrace', 'M', 95, 0);`);
    catalogue.close();
    try {
      const add = async (given: string, sex: string, year?: string) => {
        const id = (await b.request("POST", "/api/persons", { given, surname: "Exemple", sex })).json.id as string;
        if (year) await b.request("POST", "/api/events", { personId: id, type: "BIRT", date: year });
      };
      await add("Claude Pancrace", "M", "1820");
      await add("Claude", "F", "1750");
      await add("Claude", "M", "1901");
      await add("Antoinne", "M");
      await add("Zéphirolin", "M");
      const list = allGivenNames(t.store.realDb, file);
      // Absents d'abord, les fautes probables après les autres.
      expect(list.map((l) => l.name)).toEqual(["Zéphirolin", "Antoinne", "Pancrace", "Claude"]);
      expect(list[1]).toMatchObject({ near: "Antoine", births: { all: 0 }, feast: null });
      expect(list[3]).toEqual({
        name: "Claude",
        others: [],
        persons: 3,
        male: 2,
        female: 1,
        births: { all: 450000, male: 400000, female: 50000 },
        years: { all: [1750, 1901], male: [1820, 1901], female: [1750, 1750] },
        feast: "02-15",
        near: null,
      });
      expect(allGivenNames(t.store.realDb, path.join(dir, "absent.db")).every((l) => l.births === null)).toBe(true);
      expect((await b.request("GET", "/api/dashboard/given-names")).json).toHaveLength(4);
      const people = async (kind: string) => (await b.request("GET", `/api/dashboard/people?kind=${kind}&value=Claude`)).json.people.length;
      expect([await people("anyGiven"), await people("maleGiven"), await people("femaleGiven")]).toEqual([3, 2, 1]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
