/**
 * Écrit l'arbre en GEDCOM (UTF-8), lisible par Heredis, Gramps, Généatique et
 * les sites en ligne : en version 5.5.1, ou en 7.0 (`gedcom: "7.0"`). La version
 * 7.0 est tirée du même texte par v7-write.ts.
 *
 * Entrée : les lignes des tables, avec les noms de colonnes de la base (comme
 * ce que produit import.ts), lignes supprimées exclues. Rien ici ne touche à la
 * base : le serveur lit les tables et appelle cette fonction.
 *
 * Ce qui est écrit, et comment l'import de Stemma84 le relit :
 *   - personnes (noms, sexe, événements, sources, notes), couples, enfants
 *     (filiation en PEDI, et _FIL de Heredis pour « inconnue » ou « légitimé ») ;
 *   - sources (titre, auteur, date, permalien, transcription, dépôt et cote),
 *     dépôts, citations (fiabilité QUAY, preuve directe ou indirecte en _QUAL._EVID) ;
 *   - lieux « Commune, code postal, département, région, pays, lieu-dit »
 *     (en-tête PLAC.FORM), avec les coordonnées ;
 *   - état des recherches sur un événement (_FNA) et recherches encore
 *     ouvertes (_RECH), comme Heredis ;
 *   - ce que GEDCOM ne prévoit pas (étiquettes, fiche terminée, nature et vue
 *     d'une source…) dans une balise _STEMMA, relue par l'import de Stemma84
 *     et ignorée sans dommage par les autres logiciels ;
 *   - les balises inconnues gardées à l'import (gedcom_extras), remises à leur place ;
 *   - les images (OBJE.FILE, chemin dans le dossier des médias) ;
 *   - celles d'un lieu dans une fiche de lieu (_LOC, extension de GEDCOM-L) ;
 *   - à la manière de Heredis : coordonnées de la précision du lieu (PLAC._SUBMAP),
 *     étiquettes libres (_ETI), « sans descendance » (_CLS) et « sans union » (_ULS),
 *     e-mail des dépôts (EMAIL).
 */
import { OWN_EVENTS, type Row } from "./import.ts";
import { ageText, gedcomAge } from "../ages.ts";
import { parseGedcom } from "./parse.ts";
import { DATE_PHRASE, DECLARANT, ROLE_OF_PARTICIPANT, ROLE_WORDS } from "./v7-common.ts";
import { toGedcom7 } from "./v7-write.ts";

export type ExportTables = Partial<
  Record<
    | "places"
    | "repositories"
    | "sources"
    | "persons"
    | "person_names"
    | "families"
    | "family_children"
    | "events"
    | "event_participants"
    | "citations"
    | "notes"
    | "research_tasks"
    | "conclusions"
    | "census_households"
    | "census_lines"
    | "deeds"
    | "deed_people"
    | "deed_assets"
    | "gedcom_extras"
    | "media"
    | "media_links",
    Row[]
  >
>;

export interface ExportOptions {
  /** Version de GEDCOM du fichier (5.5.1 par défaut, que tous les logiciels lisent). */
  gedcom?: "5.5.1" | "7.0";
  /** Version de Stemma84, écrite dans l'en-tête. */
  version?: string;
  /** Date de l'export (par défaut aujourd'hui). */
  now?: Date;
  /** Sans les personnes, événements, sources et notes marqués privés. */
  withoutPrivate?: boolean;
  /** Personnes à ne pas écrire (les vivants), avec leurs couples et les sources qui ne parlent que d'elles. */
  hiddenPersons?: ReadonlySet<string>;
  /** À false, cette partie de l'arbre n'est pas écrite (écrite par défaut). */
  media?: boolean;
  notes?: boolean;
  sources?: boolean;
  research?: boolean;
  /** Mis devant le chemin de chaque image (« media/ » dans une archive ZIP). */
  mediaPrefix?: string;
}

export interface ExportResult {
  text: string;
  counts: { persons: number; families: number; sources: number; repositories: number; events: number };
  /** Chemins des images citées dans le fichier. */
  media: string[];
}

/** Ordre des parties d'un lieu, annoncé dans l'en-tête (le même que Heredis). */
export const PLACE_FORM = "Town, Area code, County, Region, Country, Subdivision";

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const FNA: Record<string, string> = { to_do: "YES", in_progress: "IN_PROGRESS", done: "NO" };
const PEDI: Record<string, string> = { biological: "birth", adopted: "adopted", foster: "foster" };
const FIL: Record<string, string> = { unknown: "RELATIONSHIP_UNKNOW", legitimated: "LEGITIMIZED_CHILD" };
/** Événements dont le sens est dans TYPE (ou dans la valeur, pour une profession). */
const TYPED = new Set(["EVEN", "FACT"]);
/** Étiquettes de la fiche : colonne de la base -> nom écrit dans _STEMMA.LABEL. */
const LABELS: Record<string, string> = {
  died_for_france: "DIED_FOR_FRANCE",
  father_unfindable: "FATHER_UNFINDABLE",
  mother_unfindable: "MOTHER_UNFINDABLE",
  no_descendants: "NO_DESCENDANTS",
  no_union: "NO_UNION",
  is_secondary: "SECONDARY",
  is_marked: "MARKED",
};
export const STEMMA_LABELS = LABELS;

const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const yes = (v: unknown) => v === 1 || v === "1" || v === true;

/** « 2026-12-19T… » -> « 19 DEC 2026 ». */
function gedcomDay(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${Number(d)} ${MONTHS[Number(m) - 1] ?? "JAN"} ${y}`;
}

/** Une coordonnée en GEDCOM : 43.9 -> « N43.9 », -1.5 -> « W1.5 ». */
function coordinate(value: unknown, positive: string, negative: string): string | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return `${n < 0 ? negative : positive}${Math.abs(n)}`;
}

class Writer {
  lines: string[] = [];
  /**
   * Une ligne GEDCOM ; une valeur sur plusieurs lignes suit en CONT, et une
   * ligne trop longue est coupée en CONC (255 caractères au plus par ligne).
   */
  add(level: number, tag: string, value?: string | null, xref?: string): void {
    const head = xref ? `${level} @${xref}@ ${tag}` : `${level} ${tag}`;
    const text = value ?? "";
    const [first = "", ...rest] = text.replace(/\r\n?/g, "\n").split("\n");
    this.long(head, first, level);
    for (const line of rest) this.long(`${level + 1} CONT`, line, level);
  }
  private long(head: string, value: string, level: number): void {
    const chars = Array.from(value);
    const size = 200;
    if (chars.length <= size) {
      this.lines.push(value ? `${head} ${value}` : head);
      return;
    }
    // On ne coupe pas devant une espace : certains logiciels la perdraient.
    let cut = size;
    while (cut > 1 && chars[cut] === " ") cut--;
    this.lines.push(`${head} ${chars.slice(0, cut).join("")}`);
    this.long(`${level + 1} CONC`, chars.slice(cut).join(""), level);
  }
  /** Lignes gardées à l'import (écrites à partir du niveau `from`), remises au niveau voulu. */
  raw(lines: string[], level: number, from = 1): void {
    for (const line of lines) {
      const m = /^(\d+)(\s.*)$/.exec(line);
      if (m) this.lines.push(`${Number(m[1]) + level - from}${m[2]}`);
    }
  }
}

/** Balises gardées à l'import, découpées en blocs de niveau 1 (« PLAC », « _CLS »…). */
function extraBlocks(rows: Row[] | undefined, xref: Map<string, string>): { tag: string; lines: string[] }[] {
  const out: { tag: string; lines: string[] }[] = [];
  for (const r of rows ?? []) {
    // Niveau d'un renvoi vers une fiche qui n'est pas dans ce fichier : écarté, avec ce qui le précise.
    let dropped = Infinity;
    for (const found of s(r.gedcom).split(/\r\n|\r|\n/)) {
      const level = Number(/^\d+/.exec(found)?.[0] ?? Infinity);
      if (level > dropped) continue;
      dropped = Infinity;
      // Renvoi gardé par l'import avec l'identifiant de la base : le numéro de la fiche dans ce fichier.
      const link = /^(\d+\s+\S+\s+)@([0-9a-f-]{36})@$/.exec(found);
      const line = link ? `${link[1]}@${xref.get(link[2]!)}@` : found;
      if (link && !xref.has(link[2]!)) {
        dropped = level;
        continue;
      }
      const m = /^1\s+(?:@[^@]+@\s+)?(\S+)/.exec(line);
      if (m) out.push({ tag: m[1]!.toUpperCase(), lines: [line] });
      else if (line.trim() && out.length) out[out.length - 1]!.lines.push(line);
    }
  }
  return out;
}

export function exportGedcom(tables: ExportTables, options: ExportOptions = {}): ExportResult {
  const now = options.now ?? new Date();
  const hide = options.withoutPrivate === true;
  const visible = (r: Row) => !(hide && yes(r.is_private));
  const all = (name: keyof ExportTables) => (tables[name] ?? []).filter((r) => r.deleted_at === null || r.deleted_at === undefined);

  const on = (part: "media" | "notes" | "sources" | "research") => options[part] !== false;
  const everyone = all("persons");
  const persons = everyone.filter((p) => visible(p) && !options.hiddenPersons?.has(s(p.id)));
  const personSet = new Set(persons.map((p) => s(p.id)));
  // Un couple dont un membre est caché garde ses enfants, mais ni ses événements ni ses notes.
  const hiddenSet = new Set(everyone.map((p) => s(p.id)).filter((id) => !personSet.has(id)));
  const families = all("families");
  const hiddenFamilies = new Set(families.filter((f) => hiddenSet.has(s(f.partner1_id)) || hiddenSet.has(s(f.partner2_id))).map((f) => s(f.id)));
  const ownerHidden = (r: Row) => hiddenSet.has(s(r.person_id)) || hiddenFamilies.has(s(r.family_id));
  const events = all("events").filter((e) => visible(e) && !ownerHidden(e));
  const eventSet = new Set(events.map((e) => s(e.id)));
  const shownCitations = all("citations").filter((c) => (c.event_id ? eventSet.has(s(c.event_id)) : !ownerHidden(c)));
  // Une source citée seulement par ce qui est caché porte leur nom dans son titre : cachée aussi.
  const citedAnywhere = new Set(all("citations").map((c) => s(c.source_id)));
  const citedHere = new Set(shownCitations.map((c) => s(c.source_id)));
  const sources = on("sources") ? all("sources").filter((x) => visible(x) && (citedHere.has(s(x.id)) || !citedAnywhere.has(s(x.id)))) : [];
  const sourceSet = new Set(sources.map((x) => s(x.id)));
  const personNames = new Map(all("person_names").filter((n) => Number(n.position) === 0).map((n) => [s(n.person_id), [s(n.given), s(n.surname)].filter(Boolean).join(" ")]));
  const repositories = on("sources") ? all("repositories") : [];
  const places = new Map(all("places").map((p) => [s(p.id), p]));
  const citations = shownCitations.filter((c) => sourceSet.has(s(c.source_id)));
  const notes = [...all("notes"), ...conclusionNotes(all("conclusions"), all("sources")), ...censusNotes(all("census_households"), all("census_lines"), hiddenSet, options.hiddenPersons ? now.getFullYear() - 100 : null)].filter((n) => visible(n) && !ownerHidden(n) && (n.kind === "research" ? on("research") : on("notes")));
  const research = on("research") ? all("research_tasks").filter((r) => (r.status === "todo" || r.status === "in_progress") && visible(r) && !ownerHidden(r)) : [];
  const media = on("media") ? all("media") : [];
  const written = new Set<string>();
  const mediaFile = (row: Row) => {
    written.add(s(row.path));
    return `${options.mediaPrefix ?? ""}${s(row.path)}`;
  };

  const group = <K extends string>(rows: Row[], key: K) => {
    const map = new Map<string, Row[]>();
    for (const r of rows) {
      const k = s(r[key]);
      if (!k) continue;
      const list = map.get(k);
      if (list) list.push(r);
      else map.set(k, [r]);
    }
    return map;
  };
  const byPosition = (a: Row, b: Row) => Number(a.position ?? 0) - Number(b.position ?? 0);
  const byDate = (a: Row, b: Row) => s(a.date_sort || "9999").localeCompare(s(b.date_sort || "9999"));
  const names = group(all("person_names"), "person_id");
  const eventsOfPerson = group(events, "person_id");
  const eventsOfFamily = group(events, "family_id");
  const participantsOf = group(all("event_participants").filter((r) => personSet.has(s(r.person_id))), "event_id");
  const citesOfEvent = group(citations, "event_id");
  const citesOfPerson = group(citations, "person_id");
  const citesOfFamily = group(citations, "family_id");
  const notesOfPerson = group(notes, "person_id");
  const notesOfFamily = group(notes, "family_id");
  const researchOfPerson = group(research, "person_id");
  const researchOfFamily = group(research, "family_id");
  const extras = new Map<string, Row[]>();
  for (const e of all("gedcom_extras")) {
    const k = `${s(e.owner_table)}:${s(e.owner_id)}`;
    extras.set(k, [...(extras.get(k) ?? []), e]);
  }
  const imagesOfSource = group(media, "source_id");
  const mediaById = new Map(media.map((m) => [s(m.id), m]));

  // Les couples dont il reste au moins un membre, et les enfants encore là.
  const children = all("family_children").filter((c) => personSet.has(s(c.child_id)));
  const childrenOf = group(children, "family_id");
  const keptFamilies = families.filter((f) => personSet.has(s(f.partner1_id)) || personSet.has(s(f.partner2_id)) || (childrenOf.get(s(f.id))?.length ?? 0) > 0);

  // Identifiants GEDCOM courts : I1, F1, S1, R1.
  const xref = new Map<string, string>();
  persons.forEach((p, i) => xref.set(s(p.id), `I${i + 1}`));
  keptFamilies.forEach((f, i) => xref.set(s(f.id), `F${i + 1}`));
  sources.forEach((x, i) => xref.set(s(x.id), `S${i + 1}`));
  repositories.forEach((r, i) => xref.set(s(r.id), `R${i + 1}`));

  const version7 = options.gedcom === "7.0";
  const w = new Writer();
  w.add(0, "HEAD");
  w.add(1, "SOUR", "STEMMA84");
  w.add(2, "NAME", "Stemma84");
  if (options.version) w.add(2, "VERS", options.version);
  w.add(1, "DATE", gedcomDay(now.toISOString()));
  w.add(1, "SUBM", "@U1@");
  w.add(1, "GEDC");
  w.add(2, "VERS", "5.5.1");
  w.add(2, "FORM", "LINEAGE-LINKED");
  w.add(1, "CHAR", "UTF-8");
  w.add(1, "PLAC");
  w.add(2, "FORM", PLACE_FORM);
  w.add(0, "SUBM", undefined, "U1");
  w.add(1, "NAME", "Stemma84");

  /**
   * Balises gardées à l'import. Un bloc dont la balise vient d'être écrite
   * (le PLAC d'un événement, le REPO d'une source) ne donne que ses enfants,
   * glissés sous la balise écrite, pour ne pas la doubler.
   */
  const unwanted = new Set([...(on("media") ? [] : ["OBJE"]), ...(on("notes") ? [] : ["NOTE"]), ...(on("sources") ? [] : ["SOUR"]), ...(on("research") ? [] : ["_RECH", "_FNA"])]);
  const extrasOf = (table: string, id: string) => extraBlocks(extras.get(`${table}:${id}`), xref).filter((b) => !unwanted.has(b.tag));
  const putBlocks = (blocks: { tag: string; lines: string[] }[], level: number) => {
    for (const b of blocks) w.raw(b.lines, level);
  };
  const putChildrenOf = (blocks: { tag: string; lines: string[] }[], tag: string, level: number) => {
    for (const b of blocks.filter((x) => x.tag === tag)) w.raw(b.lines.slice(1), level + 1, 2);
    return blocks.filter((x) => x.tag !== tag);
  };
  /** Identifiant stable (7.0) : celui d'un ancien import s'il y en a un, sinon celui de la base. */
  const putUid = (id: string, blocks: { tag: string }[]) => {
    if (version7 && !blocks.some((b) => b.tag === "_UID" || b.tag === "UID")) w.add(1, "_UID", id);
  };
  const putChange = (r: Row, level: number) => {
    if (!r.updated_at) return;
    w.add(level, "CHAN");
    w.add(level + 1, "DATE", gedcomDay(s(r.updated_at)));
  };
  const putTags = (tags: unknown, level: number) => {
    for (const tag of s(tags).split(",").map((x) => x.trim()).filter(Boolean)) w.add(level, "_ETI", tag);
  };
  const putPlace = (placeId: unknown, detail: unknown, level: number, detailLat?: unknown, detailLon?: unknown): boolean => {
    const p = places.get(s(placeId));
    if (!p && !detail) return false;
    const parts = p ? [p.name, p.postal_code, p.department_name, p.region_name, p.country, detail] : ["", "", "", "", "", detail];
    w.add(level, "PLAC", parts.map((x) => s(x).replace(/,/g, " ")).join(", "));
    const lat = coordinate(p?.latitude, "N", "S");
    const lon = coordinate(p?.longitude, "E", "W");
    if (lat && lon) {
      w.add(level + 1, "MAP");
      w.add(level + 2, "LATI", lat);
      w.add(level + 2, "LONG", lon);
    }
    const subLat = coordinate(detailLat, "N", "S");
    const subLon = coordinate(detailLon, "E", "W");
    if (subLat && subLon) {
      w.add(level + 1, "_SUBMAP");
      w.add(level + 2, "LATI", subLat);
      w.add(level + 2, "LONG", subLon);
    }
    return true;
  };
  const putCitation = (c: Row, level: number) => {
    w.add(level, "SOUR", `@${xref.get(s(c.source_id))}@`);
    if (c.note) w.add(level + 1, "PAGE", s(c.note));
    if (c.quality !== null && c.quality !== undefined) w.add(level + 1, "QUAY", s(c.quality));
    if (c.evidence === "direct" || c.evidence === "indirect") {
      w.add(level + 1, "_QUAL");
      w.add(level + 2, "_EVID", c.evidence === "direct" ? "D" : "I");
    }
  };
  const putNotes = (list: Row[] | undefined, level: number) => {
    for (const n of list ?? []) {
      const text = [n.title, n.text].filter(Boolean).map(s).join("\n");
      // Les notes de recherche repartent en _RECH, comme Heredis les écrit ; l'import en refait des notes.
      if (n.kind === "research") {
        w.add(level, "_RECH");
        w.add(level + 1, "NOTE", text);
      } else w.add(level, "NOTE", text);
    }
  };
  const putResearch = (r: Row, level: number) => {
    w.add(level, "_RECH");
    // Marque d'une tâche de recherche de Stemma84 : sans elle, l'import lit une simple note.
    w.add(level + 1, "_STEMMA", "TASK");
    if (r.expected_date) w.add(level + 1, "DATE", s(r.expected_date));
    if (r.where_to_search) w.add(level + 1, "PLAC", s(r.where_to_search));
    if (r.url) w.add(level + 1, "WWW", s(r.url));
    if (r.notes) w.add(level + 1, "NOTE", s(r.notes));
  };
  /** Recherches d'un propriétaire : celles d'un acte vont sous le premier événement de ce type. */
  const researchPlacement = (tasks: Row[] | undefined, ownEvents: Row[]) => {
    const onEvent = new Map<string, Row[]>();
    const loose: Row[] = [];
    for (const r of tasks ?? []) {
      const target = r.event_type ? ownEvents.find((e) => e.type === r.event_type) : undefined;
      if (target) onEvent.set(s(target.id), [...(onEvent.get(s(target.id)) ?? []), r]);
      else loose.push(r);
    }
    return { onEvent, loose };
  };
  const putEvent = (e: Row, tasks: Row[] | undefined) => {
    const type = s(e.type);
    // « Service militaire » n'existe pas en GEDCOM : un événement libre, que Stemma84 reconnaît.
    const own = OWN_EVENTS[type];
    const detailLines = s(e.details).split("\n").filter(Boolean);
    const take = (prefix: string) => {
      const i = detailLines.findIndex((l) => l.startsWith(prefix));
      return i >= 0 ? detailLines.splice(i, 1)[0]!.slice(prefix.length).trim() : null;
    };
    const cause = take("Cause :");
    // L'âge déclaré a ses colonnes ; les lignes « Âge : » des détails viennent d'un ancien import.
    const husbandAge = gedcomAge(s(e.husband_age) || null) ?? take("Âge de l'époux :");
    const wifeAge = gedcomAge(s(e.wife_age) || null) ?? take("Âge de l'épouse :");
    const age = gedcomAge(s(e.age) || null) ?? take("Âge :");
    const address = take("Adresse :");
    const datePhrase = take(DATE_PHRASE);
    let value: string | null = null;
    if (type === "OCCU") value = s(e.label) || null;
    else if ((!TYPED.has(type) || e.label || own) && detailLines.length > 0) value = detailLines.splice(0).join("\n");
    const hasMore = Boolean(e.date_gedcom || e.place_id || e.place_detail || e.notes || cause || age || husbandAge || wifeAge || address || (citesOfEvent.get(s(e.id))?.length ?? 0) > 0);
    w.add(1, own ? "EVEN" : type, value ?? (hasMore || own || TYPED.has(type) ? null : "Y"));
    if ((e.label || own) && type !== "OCCU") w.add(2, "TYPE", s(e.label) || own);
    if (own) {
      w.add(2, "_STEMMA");
      w.add(3, "KIND", type);
    }
    if (e.date_gedcom) {
      w.add(2, "DATE", s(e.date_gedcom));
      if (e.time) w.add(3, "TIME", s(e.time));
      if (datePhrase) w.add(3, "_PHRASE", datePhrase);
    } else if (datePhrase) detailLines.push(`${DATE_PHRASE} ${datePhrase}`);
    let blocks = extrasOf("events", s(e.id));
    if (putPlace(e.place_id, e.place_detail, 2, e.place_detail_latitude, e.place_detail_longitude)) blocks = putChildrenOf(blocks, "PLAC", 2);
    if (address) w.add(2, "ADDR", address);
    if (cause) w.add(2, "CAUS", cause);
    if (age) w.add(2, "AGE", age);
    if (husbandAge) {
      w.add(2, "HUSB");
      w.add(3, "AGE", husbandAge);
    }
    if (wifeAge) {
      w.add(2, "WIFE");
      w.add(3, "AGE", wifeAge);
    }
    // Ce qui reste des détails d'un événement « typé » va en note, pour ne rien perdre.
    for (const p of participantsOf.get(s(e.id)) ?? []) {
      const role = s(p.role) || "other";
      const [first, ...more] = s(p.note).split("\n");
      w.add(2, "_ASSO", `@${xref.get(s(p.person_id))}@`);
      // « Voisin », « Ami »… : la liste de GEDCOM 7 a son mot.
      const code = role === "other" ? Object.keys(ROLE_WORDS).find((k) => ROLE_WORDS[k] === first) : undefined;
      w.add(3, "ROLE", code ?? ROLE_OF_PARTICIPANT[role] ?? "OTHER");
      const phrase = role === "declarant" ? DECLARANT : code ? "" : first;
      if (phrase) w.add(4, "_PHRASE", phrase);
      const note = role === "declarant" ? s(p.note) : more.join("\n");
      if (note) w.add(3, "NOTE", note);
    }
    const rest = [detailLines.join("\n"), on("notes") ? s(e.notes) : ""].filter(Boolean).join("\n\n");
    if (rest) w.add(2, "NOTE", rest);
    if (yes(e.is_private)) w.add(2, "RESN", "privacy");
    const fna = on("research") ? FNA[s(e.research_state)] : undefined;
    if (fna) w.add(2, "_FNA", fna);
    putTags(e.tags, 2);
    for (const c of citesOfEvent.get(s(e.id)) ?? []) putCitation(c, 2);
    for (const r of tasks ?? []) putResearch(r, 2);
    putBlocks(blocks, 2);
  };

  // --- Personnes -------------------------------------------------------------
  const familiesOfChild = group(children, "child_id");
  const keptFamilySet = new Set(keptFamilies.map((f) => s(f.id)));
  for (const p of persons) {
    const id = s(p.id);
    w.add(0, "INDI", undefined, xref.get(id));
    const list = (names.get(id) ?? []).sort(byPosition);
    list.forEach((n, i) => {
      w.add(1, "NAME", `${s(n.given)} /${s(n.surname)}/`.trim());
      if (n.given) w.add(2, "GIVN", s(n.given));
      if (n.surname) w.add(2, "SURN", s(n.surname));
      if (n.nickname) w.add(2, "NICK", s(n.nickname));
      if (i === 0 && p.title) w.add(2, "NPFX", s(p.title));
      if (i === 0 && p.suffix) w.add(2, "NSFX", s(p.suffix));
      if (n.kind === "married") w.add(2, "TYPE", "married");
      else if (n.kind === "alias") w.add(2, "TYPE", "aka");
    });
    w.add(1, "SEX", p.sex === "M" || p.sex === "F" ? s(p.sex) : "U");
    if (yes(p.is_private)) w.add(1, "RESN", "privacy");
    if (p.personal_number) w.add(1, "REFN", s(p.personal_number));
    const own = (eventsOfPerson.get(id) ?? []).sort(byDate);
    const { onEvent, loose } = researchPlacement(researchOfPerson.get(id), own);
    for (const e of own) putEvent(e, onEvent.get(s(e.id)));
    for (const c of citesOfPerson.get(id) ?? []) putCitation(c, 1);
    putNotes(notesOfPerson.get(id), 1);
    for (const r of loose) putResearch(r, 1);
    // Filiation : la première famille d'origine donne _FIL (comme Heredis).
    const origins = (familiesOfChild.get(id) ?? []).filter((c) => keptFamilySet.has(s(c.family_id)));
    const fil = origins[0] ? FIL[s(origins[0].relation)] : undefined;
    if (fil) w.add(1, "_FIL", fil);
    for (const c of origins) {
      w.add(1, "FAMC", `@${xref.get(s(c.family_id))}@`);
      const pedi = PEDI[s(c.relation)];
      if (pedi) w.add(2, "PEDI", pedi);
    }
    for (const f of keptFamilies) {
      if (s(f.partner1_id) === id || s(f.partner2_id) === id) w.add(1, "FAMS", `@${xref.get(s(f.id))}@`);
    }
    // Cases et étiquettes de Heredis, pour qu'il les relise.
    if (yes(p.no_descendants)) w.add(1, "_CLS", "YES");
    if (yes(p.no_union)) w.add(1, "_ULS", "YES");
    putTags(p.tags, 1);
    // Ce que GEDCOM ne prévoit pas : étiquettes, fiche terminée, Sosa.
    const labels = Object.entries(LABELS).filter(([column]) => yes(p[column])).map(([, name]) => name);
    if (labels.length || yes(p.is_complete) || p.sosa) {
      w.add(1, "_STEMMA");
      if (labels.length) w.add(2, "LABEL", labels.join(","));
      if (yes(p.is_complete)) w.add(2, "COMPLETE", "Y");
      if (p.sosa) w.add(2, "SOSA", s(p.sosa));
    }
    // Le portrait : le fichier dans le dossier des médias.
    const portrait = p.portrait_media_id ? mediaById.get(s(p.portrait_media_id)) : undefined;
    if (portrait) {
      w.add(1, "OBJE");
      w.add(2, "FILE", mediaFile(portrait));
      w.add(3, "FORM", s(portrait.path).split(".").pop()?.toLowerCase() ?? "");
      w.add(2, "_PRIM", "Y");
    }
    putChange(p, 1);
    const blocks = extrasOf("persons", id);
    putUid(id, blocks);
    putBlocks(blocks, 1);
  }

  // --- Couples ---------------------------------------------------------------
  const sexOf = new Map(persons.map((p) => [s(p.id), s(p.sex)]));
  for (const f of keptFamilies) {
    const id = s(f.id);
    w.add(0, "FAM", undefined, xref.get(id));
    let husband = personSet.has(s(f.partner1_id)) ? s(f.partner1_id) : "";
    let wife = personSet.has(s(f.partner2_id)) ? s(f.partner2_id) : "";
    // HUSB pour l'homme, WIFE pour la femme quand l'ordre enregistré est l'inverse.
    if (sexOf.get(husband) === "F" || sexOf.get(wife) === "M") [husband, wife] = [wife, husband];
    if (husband) w.add(1, "HUSB", `@${xref.get(husband)}@`);
    if (wife) w.add(1, "WIFE", `@${xref.get(wife)}@`);
    if (f.kind === "married") w.add(1, "_UST", "MARRIED");
    else if (f.kind === "unmarried") w.add(1, "_UST", "COMMON_LAW");
    for (const c of (childrenOf.get(id) ?? []).sort(byPosition)) w.add(1, "CHIL", `@${xref.get(s(c.child_id))}@`);
    const own = (eventsOfFamily.get(id) ?? []).sort(byDate);
    const { onEvent, loose } = researchPlacement(researchOfFamily.get(id), own);
    for (const e of own) putEvent(e, onEvent.get(s(e.id)));
    for (const c of citesOfFamily.get(id) ?? []) putCitation(c, 1);
    putNotes(notesOfFamily.get(id), 1);
    for (const r of loose) putResearch(r, 1);
    putChange(f, 1);
    const blocks = extrasOf("families", id);
    putUid(id, blocks);
    putBlocks(blocks, 1);
  }

  // --- Sources et dépôts -----------------------------------------------------
  for (const x of sources) {
    const id = s(x.id);
    w.add(0, "SOUR", undefined, xref.get(id));
    let blocks = extrasOf("sources", id);
    w.add(1, "TITL", s(x.title));
    if (x.author) w.add(1, "AUTH", s(x.author));
    if (x.document) w.add(1, "TYPE", s(x.document));
    if (x.document_date_gedcom) w.add(1, "DATE", s(x.document_date_gedcom));
    if (x.url) w.add(1, "WWW", s(x.url));
    if (x.certainty !== null && x.certainty !== undefined) w.add(1, "QUAY", s(x.certainty));
    if (x.repository_id && xref.has(s(x.repository_id))) {
      w.add(1, "REPO", `@${xref.get(s(x.repository_id))}@`);
      if (x.call_number) w.add(2, "CALN", s(x.call_number));
      blocks = putChildrenOf(blocks, "REPO", 1);
    } else if (x.call_number) {
      w.add(1, "REPO");
      w.add(2, "CALN", s(x.call_number));
      blocks = putChildrenOf(blocks, "REPO", 1);
    }
    if (x.transcription) {
      w.add(1, "DATA");
      w.add(2, "TEXT", s(x.transcription));
      blocks = putChildrenOf(blocks, "DATA", 1);
    }
    if (x.notes && on("notes")) w.add(1, "NOTE", s(x.notes));
    const deed = on("notes") && deedNote(x, all("deeds"), all("deed_people"), all("deed_assets"), hiddenSet, personNames, options.hiddenPersons ? now.getFullYear() - 100 : null);
    if (deed) w.add(1, "NOTE", deed);
    if (yes(x.is_private)) w.add(1, "RESN", "privacy");
    w.add(1, "_STEMMA");
    w.add(2, "KIND", s(x.kind) || "other");
    if (x.view) w.add(2, "VIEW", s(x.view));
    if (x.record_number) w.add(2, "NUMB", s(x.record_number));
    if (x.nature && x.nature !== "original") w.add(2, "NATURE", s(x.nature));
    if (x.classification) w.add(2, "CLAS", s(x.classification));
    if (x.page) w.add(2, "PAGE", s(x.page));
    if (x.press_column) w.add(2, "COLN", s(x.press_column));
    if (x.article_genre) w.add(2, "GENRE", s(x.article_genre));
    for (const m of (imagesOfSource.get(id) ?? []).sort(byPosition)) {
      w.add(1, "OBJE");
      w.add(2, "FILE", mediaFile(m));
      w.add(3, "FORM", s(m.path).split(".").pop()?.toLowerCase() ?? "");
      if (m.original_name) w.add(2, "TITL", s(m.original_name));
    }
    putChange(x, 1);
    putUid(id, blocks);
    putBlocks(blocks, 1);
  }
  for (const r of repositories) {
    const id = s(r.id);
    w.add(0, "REPO", undefined, xref.get(id));
    w.add(1, "NAME", s(r.name));
    if (r.website) w.add(1, "WWW", s(r.website));
    if (r.email) w.add(1, "EMAIL", s(r.email));
    putChange(r, 1);
    const blocks = extrasOf("repositories", id);
    putUid(id, blocks);
    putBlocks(blocks, 1);
  }
  // --- Images des lieux --------------------------------------------------------
  // GEDCOM n'a pas de fiche de lieu : _LOC est une extension connue de plusieurs logiciels.
  // Un fichier sans les vivants ou sans le privé ne montre que les lieux et les images qui y restent.
  const partial = hide || options.hiddenPersons !== undefined;
  const usedPlaces = new Set(events.map((e) => s(e.place_id)));
  const portraitsHidden = new Set(everyone.filter((p) => hiddenSet.has(s(p.id))).map((p) => s(p.portrait_media_id)));
  const placeImages = group(
    all("media_links").filter((l) => {
      const m = mediaById.get(s(l.media_id));
      if (!m || !places.has(s(l.place_id)) || !visible(l)) return false;
      return !partial || (visible(m) && usedPlaces.has(s(l.place_id)) && !portraitsHidden.has(s(m.id)) && (!m.source_id || sourceSet.has(s(m.source_id))));
    }),
    "place_id",
  );
  let placeCount = 0;
  for (const [placeId, links] of placeImages) {
    w.add(0, "_LOC", undefined, `L${++placeCount}`);
    w.add(1, "NAME", s(places.get(placeId)!.name));
    putPlace(placeId, null, 1);
    for (const l of links) {
      const m = mediaById.get(s(l.media_id))!;
      w.add(1, "OBJE");
      w.add(2, "FILE", mediaFile(m));
      w.add(3, "FORM", s(m.path).split(".").pop()?.toLowerCase() ?? "");
      w.add(2, "TITL", s(l.title) || s(m.original_name));
      w.add(2, "_STEMMA");
      if (l.kind) w.add(3, "KIND", s(l.kind));
      if (l.title) w.add(3, "CAPT", s(l.title));
      if (l.date_gedcom) w.add(3, "DAY", s(l.date_gedcom));
      if (l.provenance) w.add(3, "PROV", s(l.provenance));
      if (l.place_detail) w.add(3, "SUBD", s(l.place_detail));
      if (yes(l.is_private)) w.add(3, "PRIV", "Y");
    }
  }
  w.add(0, "TRLR");

  return {
    media: [...written],
    text: version7 ? toGedcom7(parseGedcom(w.lines.join("\n")).records) : `${w.lines.join("\r\n")}\r\n`,
    counts: { persons: persons.length, families: keptFamilies.length, sources: sources.length, repositories: repositories.length, events: events.filter((e) => personSet.has(s(e.person_id)) || keptFamilySet.has(s(e.family_id))).length },
  };
}

/**
 * Un ménage recensé, en note de la première personne qui y a une fiche : seulement quand il
 * nomme des gens sans fiche, que rien d'autre dans le fichier ne garderait. Sans les personnes
 * cachées ; sans les vivants (`recentAfter`), un recensement récent n'est pas écrit du tout.
 */
function censusNotes(households: Row[], lines: Row[], hidden: ReadonlySet<string>, recentAfter: number | null): Row[] {
  const out: Row[] = [];
  for (const h of households) {
    const year = Number(s(h.date_sort).slice(0, 4));
    if (recentAfter !== null && year > recentAfter) continue;
    const members = lines.filter((l) => s(l.household_id) === s(h.id) && !hidden.has(s(l.person_id))).sort((a, b) => Number(a.position) - Number(b.position));
    const owner = members.find((l) => l.person_id);
    if (!owner || members.every((l) => l.person_id)) continue;
    const text = members.map((l) => [[s(l.given), s(l.surname)].filter(Boolean).join(" "), s(l.relation), l.age ? ageText(s(l.age), "fr") : l.birth_year ? `né(e) en ${l.birth_year}` : "", s(l.occupation)].filter(Boolean).join(", "));
    out.push({ id: `census-${s(h.id)}`, person_id: owner.person_id as Row[string], family_id: null, kind: "general", title: `Ménage au recensement de ${year}`, text: [...text, s(h.notes)].filter(Boolean).join("\n"), is_private: 0 });
  }
  return out;
}

const DEED_TYPE_FR: Record<string, string> = {
  marriage_contract: "Contrat de mariage", will: "Testament", donation: "Donation", inventory: "Inventaire après décès", division: "Partage", succession: "Déclaration de succession",
  sale: "Vente", lease: "Bail", loan: "Obligation ou rente", receipt: "Quittance", guardianship: "Tutelle", other: "Acte notarié",
};
const DEED_ROLE_FR: Record<string, string> = {
  deceased: "défunt", testator: "testateur", spouse: "conjoint", heir: "héritier", legatee: "légataire", donor: "donateur", donee: "donataire", seller: "vendeur", buyer: "acheteur",
  lessor: "bailleur", lessee: "preneur", debtor: "débiteur", creditor: "créancier", ward: "mineur", guardian: "tuteur", witness: "témoin", other: "",
};
/**
 * Un acte notarié détaillé, en note de sa source : GEDCOM n'a pas de forme pour lui. Sans les
 * personnes cachées ; dès qu'il y en a une, ou que l'acte est récent, sans les biens non plus.
 */
function deedNote(source: Row, deeds: Row[], people: Row[], assets: Row[], hidden: ReadonlySet<string>, names: ReadonlyMap<string, string>, recentAfter: number | null): string {
  const d = deeds.find((x) => s(x.source_id) === s(source.id));
  if (!d) return "";
  const year = Number(s(source.document_date_sort).slice(0, 4)) || 9999;
  if (recentAfter !== null && year > recentAfter) return "";
  const mine = (list: Row[]) => list.filter((x) => s(x.deed_id) === s(d.id)).sort((a, b) => Number(a.position) - Number(b.position));
  const said = (...parts: unknown[]) => parts.map(s).filter(Boolean).join(", ");
  const all = mine(people);
  const shown = all.filter((p) => !hidden.has(s(p.person_id)));
  const whole = shown.length === all.length;
  return [
    said(DEED_TYPE_FR[s(d.deed_type)], d.notary ? `notaire : ${s(d.notary)}` : "", d.notary_place),
    d.registered ? `Enregistrement : ${s(d.registered)}` : "",
    ...shown.map((p) => `- ${said(s(p.name) || names.get(s(p.person_id)), DEED_ROLE_FR[s(p.deed_role)], p.relation, p.share)}`),
    ...(whole ? mine(assets).map((a) => `• ${said(`${a.asset_kind === "debt" ? "Dette : " : ""}${s(a.description)}`, a.location, a.amount, a.party)}`) : []),
    whole ? s(d.notes) : "",
  ].filter(Boolean).join("\n");
}

/**
 * GEDCOM n'a pas de forme pour une conclusion raisonnée : chacune devient une
 * note de la personne, lisible partout (elle ne revient pas en conclusion à l'import).
 */
function conclusionNotes(conclusions: Row[], sources: Row[]): Row[] {
  const value = (v: unknown) => (v ?? null) as Row[string];
  const title = new Map(sources.map((x) => [s(x.id), s(x.title)]));
  const degrees: Record<string, string> = { certain: "certaine", probable: "probable", possible: "possible", open: "non tranchée" };
  return conclusions.map((c) => {
    const evidence = JSON.parse(s(c.evidence) || "[]") as { side: string; text: string; sourceId: string | null }[];
    const lines = evidence.map((e) => `${e.side === "for" ? "Pour" : "Contre"} : ${[e.text, e.sourceId ? title.get(e.sourceId) : ""].filter(Boolean).join(" — ")}`);
    return {
      id: `conclusion-${s(c.id)}`,
      person_id: value(c.person_id),
      family_id: null,
      kind: "general",
      title: `Conclusion (${degrees[s(c.certainty)]})`,
      text: [`Question : ${s(c.question)}`, ...lines, s(c.conclusion)].filter(Boolean).join("\n"),
      is_private: value(c.is_private),
    };
  });
}
