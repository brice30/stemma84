/**
 * Builds catalogues.db, the read-only reference catalogues shipped with
 * Stemma84: French communes (current and vanished since 1943, including the
 * communes of French Algeria before 1962), postal codes and coordinates,
 * countries since 1943, given names with their usual sex, and occupations.
 *
 * The public files are downloaded by scripts/build-catalogues.ts; this module
 * only reads them, so it can be tested on small samples. Sources and licences
 * are described in docs/catalogues.md and stored in the `about` table.
 */
import { DatabaseSync } from "node:sqlite";
import { inflateRawSync } from "node:zlib";
import { fold, formatGivenNames } from "@stemma84/core";

/** Public files used, with where they come from. Update the year once a year. */
export const SOURCES = {
  cog: {
    url: "https://www.insee.fr/fr/statistiques/fichier/8740222/cog_ensemble_2026_csv.zip",
    label: "Code officiel géographique au 1er janvier 2026",
    publisher: "Insee",
    licence: "Licence Ouverte / Open Licence 2.0 (Etalab)",
  },
  givenNames: {
    url: "https://www.insee.fr/fr/statistiques/fichier/8595130/prenoms-2025-nat_csv.zip",
    label: "Fichier des prénoms, naissances de 1900 à 2025 (édition 2026)",
    publisher: "Insee",
    licence: "Licence Ouverte / Open Licence 2.0 (Etalab)",
  },
  postalCodes: {
    url: "https://data.laposte.fr/data-fair/api/v1/datasets/laposte-hexasmal/metadata-attachments/base-officielle-codes-postaux.csv",
    label: "Base officielle des codes postaux",
    publisher: "La Poste",
    licence: "Licence Ouverte / Open Licence 2.0 (Etalab)",
  },
} as const;

// ---------------------------------------------------------------------------
// File readers
// ---------------------------------------------------------------------------

/**
 * Reads every file of a ZIP archive into memory. Supports the two methods
 * used by these archives (stored and deflate); enough for small public files,
 * without adding a dependency.
 */
export function readZip(buffer: Buffer): Map<string, Buffer> {
  const files = new Map<string, Buffer>();
  // The central directory, at the end, lists the files with reliable sizes.
  let eocd = buffer.length - 22;
  while (eocd >= 0 && buffer.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  if (eocd < 0) throw new Error("Not a ZIP archive");
  const count = buffer.readUInt16LE(eocd + 10);
  let at = buffer.readUInt32LE(eocd + 16);
  for (let i = 0; i < count; i++) {
    if (buffer.readUInt32LE(at) !== 0x02014b50) throw new Error("Corrupt ZIP directory");
    const method = buffer.readUInt16LE(at + 10);
    const compressedSize = buffer.readUInt32LE(at + 20);
    const nameLength = buffer.readUInt16LE(at + 28);
    const extraLength = buffer.readUInt16LE(at + 30);
    const commentLength = buffer.readUInt16LE(at + 32);
    const localHeader = buffer.readUInt32LE(at + 42);
    const name = buffer.toString("utf8", at + 46, at + 46 + nameLength);
    const dataStart =
      localHeader + 30 + buffer.readUInt16LE(localHeader + 26) + buffer.readUInt16LE(localHeader + 28);
    const data = buffer.subarray(dataStart, dataStart + compressedSize);
    if (!name.endsWith("/")) {
      if (method === 0) files.set(name, Buffer.from(data));
      else if (method === 8) files.set(name, inflateRawSync(data));
      else throw new Error(`Unsupported ZIP method ${method} for ${name}`);
    }
    at += 46 + nameLength + extraLength + commentLength;
  }
  return files;
}

/**
 * Reads CSV text (quoted fields, "" escapes) one row at a time, as objects
 * keyed by the header. A generator, so that big files (hundreds of thousands
 * of given-name rows) never sit in memory as a whole: the build has to run on
 * small NAS with little memory.
 */
export function* csvRows(text: string, separator = ","): Generator<Record<string, string>> {
  let header: string[] | null = null;
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let start = text.charCodeAt(0) === 0xfeff ? 1 : 0; // byte order mark
  const emit = (): Record<string, string> | null => {
    const cells = row;
    row = [];
    if (cells.length === 1 && cells[0] === "") return null; // empty line
    if (!header) {
      header = cells;
      return null;
    }
    const out: Record<string, string> = {};
    header.forEach((h, i) => (out[h] = cells[i] ?? ""));
    return out;
  };
  for (let i = start; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === separator) {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      const out = emit();
      if (out) yield out;
    } else field += c;
  }
  if (field !== "" || row.length) {
    row.push(field);
    const out = emit();
    if (out) yield out;
  }
}

/** All rows of a CSV text at once; for small files and tests. */
export function parseCsv(text: string, separator = ","): Record<string, string>[] {
  return [...csvRows(text, separator)];
}

// ---------------------------------------------------------------------------
// Communes
// ---------------------------------------------------------------------------

/** Department code from an INSEE commune code: "30189" -> "30", "2A004" -> "2A", "97105" -> "971". */
export function departmentOfCommune(code: string): string {
  return code.startsWith("97") || code.startsWith("98") ? code.slice(0, 3) : code.slice(0, 2);
}

export interface CommuneMovement {
  /** Type of change, INSEE "MOD" code (31 = merger, 32 = new commune...). */
  mod: string;
  date: string;
  before: string;
  after: string;
  afterType: string;
}

/**
 * For a commune code that no longer exists, finds the current commune that
 * took it over, following successive mergers. Returns null when no current
 * successor is found (rare: a commune split between several others).
 */
export function currentSuccessor(
  code: string,
  movements: readonly CommuneMovement[],
  isCurrent: (code: string) => boolean,
): string | null {
  const next = new Map<string, CommuneMovement>();
  for (const m of movements) {
    if (m.afterType !== "COM" || m.after === m.before) continue;
    const known = next.get(m.before);
    // Keep the latest movement of each old code.
    if (!known || m.date > known.date) next.set(m.before, m);
  }
  let current = code;
  const seen = new Set<string>();
  while (!isCurrent(current)) {
    if (seen.has(current)) return null;
    seen.add(current);
    const m = next.get(current);
    if (!m) return null;
    current = m.after;
  }
  return current;
}

// ---------------------------------------------------------------------------
// Given names
// ---------------------------------------------------------------------------

/**
 * Usual sex of a given name from birth counts: "M" or "F" when at least 90 %
 * of the bearers have that sex, "U" for a name given to both (Dominique,
 * Camille). For "U" the tree's own dictionary remembers the user's first choice.
 */
export function usualSex(male: number, female: number): "M" | "F" | "U" {
  const total = male + female;
  if (total === 0) return "U";
  if (male / total >= 0.9) return "M";
  if (female / total >= 0.9) return "F";
  return "U";
}

// ---------------------------------------------------------------------------
// Build
// ---------------------------------------------------------------------------

export interface CatalogueInputs {
  /** Contents of the COG archive, by file name. */
  cog: Map<string, Buffer>;
  /** Contents of the given names archive, by file name. */
  givenNames: Map<string, Buffer>;
  /** The postal codes CSV. */
  postalCodes: string;
  /** The occupations list written for the project (catalogues/metiers.txt). */
  occupations: string;
}

function cogFile(cog: Map<string, Buffer>, prefix: string): Record<string, string>[] {
  const name = [...cog.keys()].find((n) => n.split("/").pop()!.startsWith(prefix));
  if (!name) throw new Error(`File ${prefix}* missing from the COG archive`);
  return parseCsv(cog.get(name)!.toString("utf8"));
}

const SCHEMA = `
CREATE TABLE about (key TEXT PRIMARY KEY, value TEXT NOT NULL);

-- One row per name a commune has had since 1943. Vanished communes point to
-- the current commune that absorbed them (current_insee).
CREATE TABLE communes (
  insee TEXT NOT NULL,
  name TEXT NOT NULL,
  folded TEXT NOT NULL,                 -- lowercase, no accents: used to search
  kind TEXT NOT NULL,                   -- current, district, former, algeria
  department_code TEXT,
  department_name TEXT,
  region_name TEXT,
  country TEXT NOT NULL,
  postal_codes TEXT,                    -- "30000" or "13001, 13002"
  latitude REAL,
  longitude REAL,
  valid_from TEXT,
  valid_to TEXT,                        -- empty while the name is in use
  current_insee TEXT,
  current_name TEXT
);
CREATE INDEX communes_folded ON communes(folded);
CREATE INDEX communes_insee ON communes(insee);

CREATE TABLE countries (
  code TEXT NOT NULL, name TEXT NOT NULL, official_name TEXT, folded TEXT NOT NULL,
  valid_from TEXT, valid_to TEXT
);
CREATE INDEX countries_folded ON countries(folded);

CREATE TABLE given_names (
  name TEXT PRIMARY KEY, folded TEXT NOT NULL, usual_sex TEXT NOT NULL,
  births_male INTEGER NOT NULL, births_female INTEGER NOT NULL
);
CREATE INDEX given_names_folded ON given_names(folded);

CREATE TABLE occupations (name TEXT PRIMARY KEY, folded TEXT NOT NULL, definition TEXT);
CREATE INDEX occupations_folded ON occupations(folded);
`;

export interface BuildReport {
  communes: number;
  formerCommunes: number;
  countries: number;
  givenNames: number;
  occupations: number;
}

/** Writes the catalogues into an empty database file. */
export function buildCatalogues(outFile: string, inputs: CatalogueInputs): BuildReport {
  const db = new DatabaseSync(outFile);
  try {
    db.exec(SCHEMA);
    db.exec("BEGIN");
    const report = fill(db, inputs);
    db.exec("COMMIT");
    db.exec("VACUUM");
    return report;
  } finally {
    db.close();
  }
}

function fill(db: DatabaseSync, inputs: CatalogueInputs): BuildReport {
  const { cog } = inputs;
  const aboutInsert = db.prepare("INSERT INTO about (key, value) VALUES (?, ?)");
  aboutInsert.run("built_at", new Date().toISOString());
  for (const [key, s] of Object.entries(SOURCES)) {
    aboutInsert.run(`source.${key}`, `${s.label} - ${s.publisher} - ${s.licence} - ${s.url}`);
  }
  aboutInsert.run("source.occupations", "Liste écrite pour le projet Stemma84 - AGPL-3.0-or-later");

  // Reference tables.
  const regions = new Map(cogFile(cog, "v_region_").map((r) => [r.REG!, r.LIBELLE!]));
  const departments = new Map(
    cogFile(cog, "v_departement_").map((d) => [d.DEP!, { name: d.LIBELLE!, region: regions.get(d.REG!) }]),
  );

  // Postal codes and coordinates, by INSEE code.
  const postal = new Map<string, { codes: Set<string>; lat?: number; lon?: number }>();
  for (const r of csvRows(inputs.postalCodes)) {
    const code = r.code_commune_insee!;
    let entry = postal.get(code);
    if (!entry) {
      entry = { codes: new Set() };
      postal.set(code, entry);
    }
    if (r.code_postal) entry.codes.add(r.code_postal);
    if (entry.lat === undefined && r.latitude && r.longitude) {
      entry.lat = Number(r.latitude);
      entry.lon = Number(r.longitude);
    }
  }

  // Current communes (COM) and the districts of Paris, Lyon, Marseille (ARM).
  const current = new Map<string, string>();
  const insert = db.prepare(`INSERT INTO communes (insee, name, folded, kind, department_code,
    department_name, region_name, country, postal_codes, latitude, longitude, valid_from, valid_to,
    current_insee, current_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const addRow = (
    insee: string,
    name: string,
    kind: string,
    country: string,
    validFrom: string,
    validTo: string,
    currentInsee: string | null,
  ) => {
    const dep = country === "France" ? departmentOfCommune(insee) : insee.slice(0, 2);
    const depInfo = departments.get(dep);
    const place = postal.get(currentInsee ?? insee);
    insert.run(
      insee, name, fold(name), kind, dep, depInfo?.name ?? null, depInfo?.region ?? null, country,
      place ? [...place.codes].sort().join(", ") : null, // a vanished commune gets its successor's code
      place?.lat ?? null, place?.lon ?? null, validFrom || null, validTo || null,
      currentInsee, currentInsee ? (current.get(currentInsee) ?? null) : null,
    );
  };
  for (const c of cogFile(cog, "v_commune_2026")) {
    if (c.TYPECOM === "COM" || c.TYPECOM === "ARM") current.set(c.COM!, c.LIBELLE!);
  }
  let communes = 0;
  for (const c of cogFile(cog, "v_commune_2026")) {
    if (c.TYPECOM !== "COM" && c.TYPECOM !== "ARM") continue;
    addRow(c.COM!, c.LIBELLE!, c.TYPECOM === "ARM" ? "district" : "current", "France", "", "", c.COM!);
    communes++;
  }

  // Former names and vanished communes since 1943.
  const movements: CommuneMovement[] = cogFile(cog, "v_mvt_commune_").map((m) => ({
    mod: m.MOD!, date: m.DATE_EFF!, before: m.COM_AV!, after: m.COM_AP!, afterType: m.TYPECOM_AP!,
  }));
  const isCurrent = (code: string) => current.has(code);
  let former = 0;
  for (const h of cogFile(cog, "v_commune_depuis_1943")) {
    if (!h.DATE_FIN) continue; // the current name is already in
    const successor = isCurrent(h.COM!) ? h.COM! : currentSuccessor(h.COM!, movements, isCurrent);
    addRow(h.COM!, h.LIBELLE!, "former", "France", h.DATE_DEBUT!, h.DATE_FIN, successor);
    former++;
  }
  // Communes of French Algeria (until 1962), which many family trees need.
  for (const a of cogFile(cog, "v_commune_outremer_depuis_1943")) {
    if (a.NATURE_ZONAGE !== "COM") continue;
    addRow(a.COM_COMER!, a.LIBELLE!, "algeria", "Algérie", a.DATE_DEBUT!, a.DATE_FIN!, null);
    former++;
  }

  // Countries and territories since 1943.
  const countryInsert = db.prepare(
    "INSERT INTO countries (code, name, official_name, folded, valid_from, valid_to) VALUES (?, ?, ?, ?, ?, ?)",
  );
  let countries = 0;
  for (const p of cogFile(cog, "v_pays_et_territoire_depuis_1943")) {
    countryInsert.run(p.COG!, p.LIBCOG!, p.LIBENR || null, fold(p.LIBCOG!), p.DATE_DEBUT || null, p.DATE_FIN || null);
    countries++;
  }

  // Given names: births by sex over all years.
  const namesFile = [...inputs.givenNames.entries()].find(([n]) => n.endsWith(".csv"));
  if (!namesFile) throw new Error("No CSV in the given names archive");
  const counts = new Map<string, { m: number; f: number }>();
  const namesText = namesFile[1].toString("utf8");
  inputs.givenNames.clear(); // the text copy is enough: free the buffer
  for (const r of csvRows(namesText, ";")) {
    const raw = r.prenom ?? "";
    if (!raw || raw === "RARES" || raw.startsWith("_")) continue; // grouped rare names
    const name = formatGivenNames(raw);
    const entry = counts.get(name) ?? { m: 0, f: 0 };
    const births = Number(r.valeur) || 0;
    if (r.sexe === "1") entry.m += births;
    else if (r.sexe === "2") entry.f += births;
    counts.set(name, entry);
  }
  const nameInsert = db.prepare(
    "INSERT INTO given_names (name, folded, usual_sex, births_male, births_female) VALUES (?, ?, ?, ?, ?)",
  );
  for (const [name, c] of counts) nameInsert.run(name, fold(name), usualSex(c.m, c.f), c.m, c.f);

  // Occupations: "Name | definition" per line, # for comments.
  const occInsert = db.prepare("INSERT OR IGNORE INTO occupations (name, folded, definition) VALUES (?, ?, ?)");
  let occupations = 0;
  for (const line of inputs.occupations.split(/\r?\n/)) {
    const text = line.trim();
    if (!text || text.startsWith("#")) continue;
    const [name, definition] = text.split("|").map((s) => s.trim());
    if (!name) continue;
    occInsert.run(name, fold(name), definition || null);
    occupations++;
  }

  return { communes, formerCommunes: former, countries, givenNames: counts.size, occupations };
}

