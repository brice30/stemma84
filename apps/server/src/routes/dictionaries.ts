/**
 * Dictionnaires de l'arbre (Réglages → Dictionnaires), sous /api/dictionaries :
 * les prénoms et les professions tels qu'ils sont saisis dans l'arbre, pour
 * corriger une orthographe partout d'un coup.
 *
 *   GET  /given-names            chaque prénom employé : combien de personnes le
 *                                portent, dont hommes et femmes (une Marie notée
 *                                homme se repère vite) ; le sexe usuel d'après le
 *                                catalogue des prénoms quand il le connaît
 *   POST /given-names/rename     {from, to} remplace ce prénom par l'autre dans
 *                                tous les noms (« Jean Batiste » → « Jean Baptiste ») ;
 *                                vers un prénom déjà employé, les deux n'en font qu'un
 *   GET  /occupations            chaque profession employée (événements Profession
 *                                et profession de la fiche), avec son nombre et,
 *                                pour un métier ancien, sa définition du catalogue
 *   POST /occupations/rename     {from, to} même chose pour une profession
 *
 *   GET  /surnames               {surnames, suggestions} : les noms de famille avec
 *                                leurs variantes, et ceux qui se ressemblent
 *   POST /surnames/link          {a, b, same} deux noms sont le même, ou différents
 *   POST /surnames/separate      {name} le retire de ses variantes
 *                                (persons/surnames.ts ; aucune fiche n'est réécrite)
 *
 * Les dépôts d'archives ont leurs routes dans sources.ts (/api/repositories).
 *
 * Un prénom est un mot des prénoms d'une personne : « Jean-Pierre Marie » en a
 * deux, « Jean-Pierre » et « Marie » ; les guillemets du prénom usuel sont
 * gardés au remplacement. Chaque nom ou événement changé l'est par updateRow :
 * versionné, inscrit au journal et à l'historique (une seule révision), synchronisé.
 * Le remplacement se fait sans tenir compte des accents ni des majuscules
 * (« jean » trouve « Jean ») ; le nouveau prénom est écrit tel que tapé, mis en forme.
 */
import { existsSync } from "node:fs";
import type { FastifyPluginAsync } from "fastify";
import { DatabaseSync } from "node:sqlite";
import { fold, formatGivenNames, splitOccupations } from "@stemma84/core";
import type { Store } from "../db/store.ts";
import { requireRole } from "../auth/guard.ts";
import { splitOccupationEvent } from "../persons/occupations.ts";
import { linkSurnames, separateSurname, surnames } from "../persons/surnames.ts";
import { updateRow } from "../tree/write.ts";
import { edit, Invalid, text } from "./edit.ts";
import { DEFAULT_CATALOGUE } from "./places.ts";

type Row = Record<string, unknown>;
/** Mots des prénoms, avec ce qui les sépare (espaces, virgules) gardé à part. */
const SEPARATOR = /(\s+|\s*,\s*)/;
/** Un mot sans les guillemets du prénom usuel. */
const bare = (word: string) => word.replace(/^["«“]+|["»”]+$/g, "");
const key = (word: string) => fold(bare(word)).trim();

/** Prénoms des personnes vivantes de l'arbre (non supprimées). */
function nameRows(db: DatabaseSync) {
  return db
    .prepare(
      `SELECT n.id, n.given, n.person_id, p.sex FROM person_names n JOIN persons p ON p.id = n.person_id AND p.deleted_at IS NULL
       WHERE n.deleted_at IS NULL AND n.given <> ''`,
    )
    .all() as { id: string; given: string; person_id: string; sex: string }[];
}

/**
 * Lit une colonne du catalogue de référence pour chaque clé (forme sans accents),
 * s'il est là (il manque dans certains essais) : clé → valeur.
 */
function fromCatalogue(path: string, sql: string, keys: Iterable<string>): Map<string, string> {
  const out = new Map<string, string>();
  if (!existsSync(path)) return out;
  const c = new DatabaseSync(path, { readOnly: true });
  try {
    const find = c.prepare(sql);
    for (const k of keys) {
      const v = find.get(k)?.value;
      if (typeof v === "string" && v) out.set(k, v);
    }
  } catch {
    // Catalogue d'une autre version : on fait sans.
  } finally {
    c.close();
  }
  return out;
}

export function givenNames(db: DatabaseSync, cataloguePath: string) {
  const all = new Map<string, { name: string; persons: Set<string>; male: Set<string>; female: Set<string>; spellings: Map<string, number> }>();
  for (const r of nameRows(db)) {
    for (const word of r.given.split(SEPARATOR)) {
      if (!word.trim() || SEPARATOR.test(word)) continue;
      const k = key(word);
      if (!k) continue;
      let e = all.get(k);
      if (!e) {
        e = { name: bare(word), persons: new Set(), male: new Set(), female: new Set(), spellings: new Map() };
        all.set(k, e);
      }
      e.persons.add(r.person_id);
      if (r.sex === "M") e.male.add(r.person_id);
      if (r.sex === "F") e.female.add(r.person_id);
      e.spellings.set(bare(word), (e.spellings.get(bare(word)) ?? 0) + 1);
    }
  }
  const usual = fromCatalogue(cataloguePath, "SELECT usual_sex AS value FROM given_names WHERE folded = ?", all.keys());
  return [...all.entries()]
    .map(([k, e]) => {
      // L'orthographe la plus employée sert de nom ; les autres sont montrées à côté.
      const spellings = [...e.spellings.entries()].sort((a, b) => b[1] - a[1]).map(([s]) => s);
      return { name: spellings[0] ?? e.name, spellings, persons: e.persons.size, male: e.male.size, female: e.female.size, usualSex: usual.get(k) ?? null };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "fr", { sensitivity: "base" }));
}

/** Remplace le prénom `from` par `to` dans tous les noms ; renvoie le nombre de noms changés. */
export function renameGivenName(db: DatabaseSync, from: string, to: string): number {
  const target = key(from);
  const replacement = formatGivenNames(to.trim()).replace(/^"|"$/g, "");
  if (!target || !replacement || /[\s,]/.test(replacement)) throw new Invalid("invalid");
  let changed = 0;
  for (const r of nameRows(db)) {
    const parts = r.given.split(SEPARATOR);
    let touched = false;
    const next = parts.map((word) => {
      if (SEPARATOR.test(word) || key(word) !== target) return word;
      touched = true;
      // Les guillemets du prénom usuel restent autour du nouveau prénom.
      return word.replace(bare(word), replacement);
    });
    const given = next.join("");
    if (touched && given !== r.given && updateRow(db, "person_names", r.id, { given })) changed++;
  }
  return changed;
}

export function occupations(db: DatabaseSync, cataloguePath: string) {
  const all = new Map<string, { name: string; events: number; persons: number }>();
  const add = (label: string, kind: "events" | "persons") => {
    const k = fold(label).trim();
    if (!k) return;
    const e = all.get(k) ?? { name: label.trim(), events: 0, persons: 0 };
    e[kind]++;
    all.set(k, e);
  };
  for (const r of db
    .prepare(
      `SELECT e.label FROM events e WHERE e.type = 'OCCU' AND e.deleted_at IS NULL AND e.label IS NOT NULL AND e.label <> ''
         AND (e.person_id IS NULL OR EXISTS (SELECT 1 FROM persons p WHERE p.id = e.person_id AND p.deleted_at IS NULL))`,
    )
    .all() as Row[])
    add(String(r.label), "events");
  for (const r of db.prepare("SELECT occupation FROM persons WHERE deleted_at IS NULL AND occupation IS NOT NULL AND occupation <> ''").all() as Row[])
    for (const job of splitOccupations(String(r.occupation))) add(job, "persons");
  const definition = fromCatalogue(cataloguePath, "SELECT definition AS value FROM occupations WHERE folded = ?", all.keys());
  return [...all.entries()]
    .map(([k, e]) => ({ name: e.name, events: e.events, persons: e.persons, definition: definition.get(k) ?? null }))
    .sort((a, b) => a.name.localeCompare(b.name, "fr", { sensitivity: "base" }));
}

/** Remplace la profession `from` par `to` dans les événements et les fiches ; renvoie le nombre de lignes changées. */
export function renameOccupation(db: DatabaseSync, from: string, to: string): number {
  const target = fold(from).trim();
  const replacement = to.trim();
  if (!target || !replacement) throw new Invalid("invalid");
  let changed = 0;
  for (const r of db.prepare("SELECT id, label FROM events WHERE type = 'OCCU' AND deleted_at IS NULL AND label IS NOT NULL").all() as Row[]) {
    if (fold(String(r.label)).trim() !== target || String(r.label) === replacement) continue;
    if (updateRow(db, "events", String(r.id), { label: replacement })) changed++;
    // Remplacée par deux métiers : deux événements.
    splitOccupationEvent(db, String(r.id));
  }
  for (const r of db.prepare("SELECT id, occupation FROM persons WHERE deleted_at IS NULL AND occupation IS NOT NULL").all() as Row[]) {
    const jobs = splitOccupations(String(r.occupation));
    if (!jobs.some((job) => fold(job).trim() === target)) continue;
    const occupation = jobs.map((job) => (fold(job).trim() === target ? replacement : job)).join(", ");
    if (occupation !== String(r.occupation) && updateRow(db, "persons", String(r.id), { occupation })) changed++;
  }
  return changed;
}

export const dictionaryRoutes =
  (store: Store, cataloguePath = process.env.STEMMA_CATALOGUES ?? DEFAULT_CATALOGUE): FastifyPluginAsync =>
  async (app) => {
    app.get("/given-names", async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return;
      return givenNames(store.db, cataloguePath);
    });
    app.get("/occupations", async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return;
      return occupations(store.db, cataloguePath);
    });
    app.get("/surnames", async (request, reply) => {
      if (!requireRole(request, reply, "owner", "editor")) return;
      return surnames(store.db);
    });
    app.post("/surnames/link", async (request, reply) =>
      edit(store, request, reply, (db, body) => {
        if (typeof body.same !== "boolean") throw new Invalid("invalid");
        linkSurnames(db, text(body.a, 200) ?? "", text(body.b, 200) ?? "", body.same);
        return { ok: true };
      }),
    );
    app.post("/surnames/separate", async (request, reply) => edit(store, request, reply, (db, body) => separateSurname(db, text(body.name, 200) ?? "") && { ok: true }));
    app.post("/given-names/rename", async (request, reply) =>
      edit(store, request, reply, (db, body) => ({ changed: renameGivenName(db, text(body.from, 200) ?? "", text(body.to, 200) ?? "") })),
    );
    app.post("/occupations/rename", async (request, reply) =>
      edit(store, request, reply, (db, body) => ({ changed: renameOccupation(db, text(body.from, 300) ?? "", text(body.to, 300) ?? "") })),
    );
  };
