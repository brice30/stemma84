/**
 * Pays à télécharger (Réglages → Lieux), à la façon des pays qu'on coche dans
 * Heredis : le catalogue livré ne contient que les communes de France ; les
 * villes et villages d'un autre pays (Algérie, Italie, Belgique…) se téléchargent
 * à la demande, puis sont proposés pendant la saisie comme les communes françaises.
 *
 * Source : GeoNames (https://www.geonames.org), licence Creative Commons
 * Attribution 4.0. Pour chaque pays : le fichier <CODE>.zip (lieux habités,
 * classe « P »), et les noms des régions (admin1) et des subdivisions (admin2).
 * Rien de l'arbre n'est envoyé : seul le code du pays figure dans l'adresse.
 *
 * Les données vont dans un fichier à part, <dossier des données>/catalogues-pays.db,
 * avec la même table « communes » que catalogues.db. Il n'est ni sauvegardé ni
 * synchronisé : chaque appareil télécharge ses pays, et un pays se retélécharge.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { Readable } from "node:stream";
import { DatabaseSync } from "node:sqlite";
import { createInflateRaw } from "node:zlib";
import { fold } from "@stemma84/core";

/** Codes ISO 3166-1 des pays proposés au téléchargement (sauf la France, déjà livrée). */
export const COUNTRY_CODES = (
  "AD AE AF AG AL AM AO AR AT AU AZ BA BB BD BE BF BG BH BI BJ BO BR BS BT BW BY BZ CA CD CF CG CH CI CL CM CN CO CR CU CV CY CZ " +
  "DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ GA GB GD GE GF GH GM GN GP GQ GR GT GW GY HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP " +
  "KE KG KH KM KN KR KW KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MK ML MM MN MQ MR MT MU MV MW MX MY MZ NA NC NE NG NI NL " +
  "NO NP NZ OM PA PE PF PG PH PK PL PM PR PT PY QA RE RO RS RU RW SA SC SD SE SG SI SK SL SM SN SO SR SS ST SV SY SZ TD TG TH TJ TL " +
  "TM TN TR TT TW TZ UA UG US UY UZ VA VC VE VN VU WF YE YT ZA ZM ZW"
).split(" ");

const names = new Intl.DisplayNames(["fr"], { type: "region" });
/** Nom français d'un pays (« Autriche »). */
export const countryName = (code: string) => names.of(code) ?? code;

const BASE = "https://download.geonames.org/export/dump";
type Fetch = (url: string) => Promise<Response>;
let countryFetch: Fetch = (url) => fetch(url, { signal: AbortSignal.timeout(10 * 60_000), headers: { "User-Agent": "Stemma84 (logiciel libre de genealogie)" } });
/** Pour les tests : remplace l'accès au réseau. */
export function setCountryFetch(f: Fetch) {
  countryFetch = f;
}

export const countriesPath = (dataDir: string) => path.join(dataDir, "catalogues-pays.db");

/** Ouvre (et crée au besoin) le fichier des pays téléchargés. */
export function openCountries(dataDir: string, readOnly = false): DatabaseSync | null {
  const file = countriesPath(dataDir);
  if (readOnly && !existsSync(file)) return null;
  const db = new DatabaseSync(file, readOnly ? { readOnly: true } : {});
  if (!readOnly) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS communes (
        name TEXT NOT NULL, folded TEXT NOT NULL, kind TEXT NOT NULL, country_code TEXT NOT NULL,
        department_code TEXT, department_name TEXT, region_name TEXT, country TEXT NOT NULL,
        postal_codes TEXT, latitude REAL, longitude REAL, valid_to TEXT, current_name TEXT, population INTEGER
      );
      CREATE INDEX IF NOT EXISTS communes_folded ON communes(folded);
      CREATE TABLE IF NOT EXISTS downloaded (code TEXT PRIMARY KEY, name TEXT NOT NULL, places INTEGER NOT NULL, downloaded_at TEXT NOT NULL);
    `);
  }
  return db;
}

export interface InstalledCountry {
  code: string;
  name: string;
  places: number;
  downloadedAt: string;
}
export function installedCountries(dataDir: string): InstalledCountry[] {
  const db = openCountries(dataDir, true);
  if (!db) return [];
  try {
    return (db.prepare("SELECT code, name, places, downloaded_at FROM downloaded ORDER BY name").all() as Record<string, unknown>[]).map((r) => ({
      code: String(r.code),
      name: String(r.name),
      places: Number(r.places),
      downloadedAt: String(r.downloaded_at),
    }));
  } finally {
    db.close();
  }
}

/** Le premier fichier d'une archive ZIP dont le nom convient, décompressé au fil de la lecture. */
function zipEntryStream(buffer: Buffer, wanted: string): Readable {
  let eocd = buffer.length - 22;
  while (eocd >= 0 && buffer.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  if (eocd < 0) throw new Error("Not a ZIP archive");
  const count = buffer.readUInt16LE(eocd + 10);
  let at = buffer.readUInt32LE(eocd + 16);
  for (let i = 0; i < count; i++) {
    const method = buffer.readUInt16LE(at + 10);
    const size = buffer.readUInt32LE(at + 20);
    const nameLength = buffer.readUInt16LE(at + 28);
    const skip = nameLength + buffer.readUInt16LE(at + 30) + buffer.readUInt16LE(at + 32);
    const local = buffer.readUInt32LE(at + 42);
    const name = buffer.toString("utf8", at + 46, at + 46 + nameLength);
    if (name === wanted) {
      const start = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
      const data = Readable.from([buffer.subarray(start, start + size)]);
      if (method === 0) return data;
      if (method === 8) return data.pipe(createInflateRaw());
      throw new Error(`Unsupported ZIP method ${method}`);
    }
    at += 46 + skip;
  }
  throw new Error(`${wanted} missing from the archive`);
}

async function download(url: string): Promise<Response> {
  const response = await countryFetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response;
}

/** Noms des régions (admin1) et subdivisions (admin2) d'un pays, d'après les fichiers de GeoNames. */
async function adminNames(file: string, code: string): Promise<Map<string, string>> {
  const text = await (await download(`${BASE}/${file}`)).text();
  const out = new Map<string, string>();
  for (const line of text.split("\n")) {
    if (!line.startsWith(`${code}.`)) continue;
    const [key, name] = line.split("\t");
    if (key && name) out.set(key, name);
  }
  return out;
}

/**
 * Télécharge un pays et remplace ses lieux dans catalogues-pays.db.
 * Seuls les lieux habités (villes, villages, hameaux : classe « P ») sont gardés.
 */
export async function downloadCountry(dataDir: string, code: string): Promise<InstalledCountry> {
  if (!COUNTRY_CODES.includes(code)) throw new Error("unknown country");
  const name = countryName(code);
  const [admin1, admin2, archive] = await Promise.all([
    adminNames("admin1CodesASCII.txt", code),
    adminNames("admin2Codes.txt", code),
    download(`${BASE}/${code}.zip`).then(async (r) => Buffer.from(await r.arrayBuffer())),
  ]);
  const db = openCountries(dataDir)!;
  try {
    db.exec("BEGIN");
    db.prepare("DELETE FROM communes WHERE country_code = ?").run(code);
    const insert = db.prepare(
      `INSERT INTO communes (name, folded, kind, country_code, department_code, department_name, region_name, country, latitude, longitude, population)
       VALUES (?, ?, 'foreign', ?, NULL, ?, ?, ?, ?, ?, ?)`,
    );
    let places = 0;
    const lines = readline.createInterface({ input: zipEntryStream(archive, `${code}.txt`), crlfDelay: Infinity });
    for await (const line of lines) {
      // geonameid, name, asciiname, alternatenames, latitude, longitude, feature class, feature code,
      // country code, cc2, admin1, admin2, admin3, admin4, population, …
      const f = line.split("\t");
      if (f[6] !== "P" || !f[1]) continue;
      const latitude = Number(f[4]);
      const longitude = Number(f[5]);
      const region = admin1.get(`${code}.${f[10]}`) ?? null;
      const district = admin2.get(`${code}.${f[10]}.${f[11]}`) ?? null;
      insert.run(f[1], fold(f[1]), code, district, region, name, Number.isFinite(latitude) ? latitude : null, Number.isFinite(longitude) ? longitude : null, Number(f[14]) || 0);
      places++;
    }
    const at = new Date().toISOString();
    db.prepare("INSERT OR REPLACE INTO downloaded (code, name, places, downloaded_at) VALUES (?, ?, ?, ?)").run(code, name, places, at);
    db.exec("COMMIT");
    return { code, name, places, downloadedAt: at };
  } catch (error) {
    if (db.isTransaction) db.exec("ROLLBACK");
    throw error;
  } finally {
    db.close();
  }
}

export function removeCountry(dataDir: string, code: string): boolean {
  if (!existsSync(countriesPath(dataDir))) return false;
  const db = openCountries(dataDir)!;
  try {
    db.prepare("DELETE FROM communes WHERE country_code = ?").run(code);
    return db.prepare("DELETE FROM downloaded WHERE code = ?").run(code).changes > 0;
  } finally {
    db.close();
  }
}
