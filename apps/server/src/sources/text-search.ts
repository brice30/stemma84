/**
 * Chercher dans le texte des actes : transcriptions et notes des sources.
 *
 *   GET /api/sources/search?q=…[&near=1]
 *
 * Sans tenir compte des accents ni des majuscules. Tous les mots demandés
 * doivent se trouver dans la source (texte, titre ou cote), dont un au moins
 * dans le texte ; « entre guillemets », ils se suivent. Un mot d'au moins trois
 * lettres trouve aussi ceux qu'il commence (« labour » : laboureur, labourage).
 * Un nom de famille trouve ses variantes confirmées (persons/surnames.ts).
 * `near=1` accepte aussi les orthographes proches : DUPONT, DUPOND, DUPON.
 *
 * Renvoie des extraits et les mots trouvés (sans accents), que l'écran surligne.
 */
import type { DatabaseSync } from "node:sqlite";
import { compareNames, fold } from "@stemma84/core";
import { surnameVariants } from "../persons/surnames.ts";

export interface TextHit {
  id: string;
  title: string;
  snippets: string[];
  words: string[];
}
const WORD = /[\p{L}\p{M}\p{N}]+/gu;
const AROUND = 70;
const MAX_SNIPPETS = 3;
const MAX_HITS = 500;

interface Token {
  start: number;
  end: number;
  key: string;
}
const tokens = (text: string): Token[] => [...text.matchAll(WORD)].map((m) => ({ start: m.index, end: m.index + m[0].length, key: fold(m[0]) }));

/** Où `terms` (des mots qui se suivent) apparaissent dans le texte. */
type Term = ((key: string) => boolean)[][];

function parse(db: DatabaseSync, q: string, near: boolean): Term[] {
  const variants = surnameVariants(db);
  const asIs = (word: string) => (key: string) => key === word || (word.length >= 3 && key.startsWith(word));
  const exact = (word: string) => (key: string) => key === word;
  const terms: Term[] = [];
  /** Mots tapés sans guillemets, qui se suivent : « Le Fèvre » peut être un nom à variantes. */
  let run: { words: string[]; term: Term }[] = [];
  const endRun = () => {
    for (let from = 0; from < run.length; from++)
      for (let to = from + 1; to < Math.min(run.length, from + 5); to++) {
        const name = run.slice(from, to + 1);
        // La variante vaut pour chacun de ces mots ; les mots eux-mêmes se cherchent toujours séparément.
        for (const v of variants.of(name.flatMap((r) => r.words).join(" "))) for (const { term } of name) term.push(tokens(v).map((t) => exact(t.key)));
      }
    run = [];
  };
  for (const m of q.matchAll(/["«“]([^"»”]+)["»”]|([^\s"«»“”]+)/g)) {
    const words = tokens(m[1] ?? m[2]!).map((t) => t.key);
    if (!words.length) continue;
    const close = (word: string) => {
      const seen = new Map<string, boolean>();
      const plain = asIs(word);
      return (key: string) => {
        let ok = seen.get(key);
        if (ok === undefined) seen.set(key, (ok = plain(key) || compareNames(key, word) !== null));
        return ok;
      };
    };
    const term: Term = [words.map(near ? close : asIs), ...variants.of(words.join(" ")).map((v) => tokens(v).map((t) => exact(t.key)))];
    terms.push(term);
    if (m[1] === undefined) run.push({ words, term });
    else endRun();
  }
  endRun();
  return terms;
}

function find(list: Token[], term: Term): Token[][] {
  const out: Token[][] = [];
  for (let i = 0; i < list.length; i++) {
    const found = term.find((words) => words.length > 0 && i + words.length <= list.length && words.every((is, j) => is(list[i + j]!.key)));
    if (found) out.push(list.slice(i, i + found.length));
  }
  return out;
}

/** Un extrait autour de chaque passage, coupé entre deux mots ; les passages voisins n'en font qu'un. */
function extracts(text: string, list: Token[], places: Token[][]): string[] {
  const windows: [number, number][] = [];
  for (const p of places) {
    const from = list.find((t) => t.start >= p[0]!.start - AROUND)!.start;
    const final = list.findLast((t) => t.end <= p.at(-1)!.end + AROUND)!;
    const to = final === list.at(-1) ? text.length : final.end;
    const last = windows.at(-1);
    if (last && from <= last[1]) last[1] = Math.max(last[1], to);
    else if (windows.length < MAX_SNIPPETS) windows.push([from, to]);
    else break;
  }
  return windows.map(([from, to]) => `${from > list[0]!.start ? "… " : ""}${text.slice(from, to).replace(/\s+/g, " ").trim()}${to < list.at(-1)!.end ? " …" : ""}`);
}

export function searchTexts(db: DatabaseSync, q: string, near = false): TextHit[] {
  const terms = parse(db, q.slice(0, 200), near);
  if (!terms.length) return [];
  const out: TextHit[] = [];
  for (const s of db
    .prepare(
      `SELECT id, title, call_number, transcription, notes FROM sources
       WHERE deleted_at IS NULL AND (trim(IFNULL(transcription, '')) <> '' OR trim(IFNULL(notes, '')) <> '') ORDER BY title COLLATE NOCASE`,
    )
    .all() as Record<string, string | null>[]) {
    const texts = [s.transcription ?? "", s.notes ?? ""].map((text) => ({ text, list: tokens(text) }));
    const places = texts.map(({ list }) => terms.map((term) => find(list, term)));
    if (!places.some((p) => p.some((found) => found.length))) continue;
    const heading = tokens(`${s.title ?? ""} ${s.call_number ?? ""}`);
    if (!terms.every((term, i) => places.some((p) => p[i]!.length) || find(heading, term).length)) continue;
    const snippets = texts.flatMap(({ text, list }, n) => {
      const found = places[n]!.flat().sort((a, b) => a[0]!.start - b[0]!.start);
      return found.length ? extracts(text, list, found) : [];
    });
    out.push({ id: s.id!, title: s.title ?? "", snippets: snippets.slice(0, MAX_SNIPPETS), words: [...new Set(places.flat(3).map((t) => t.key))] });
    if (out.length >= MAX_HITS) break;
  }
  return out;
}
