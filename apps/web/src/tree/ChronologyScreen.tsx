/**
 * Chronologie : tous les événements datés de l'arbre sur une frise horizontale,
 * sur le modèle de celle de Gramps Web.
 *
 * - Une seule ligne de temps au milieu de l'écran, graduée dessous (années, puis
 *   mois et jours en zoomant). Chaque événement y est un point, de la couleur de
 *   son type (naissance, décès, mariage, baptême, inhumation, autre). Une date
 *   « avant » est un triangle vers la gauche, « après » ou « entre » vers la
 *   droite ; une date approximative (vers, estimée, calculée) est un rond vide.
 * - Au-dessus de la ligne, une zone ombrée montre où les événements se
 *   concentrent dans la période affichée.
 * - Quand il reste assez peu d'événements à l'écran, leurs étiquettes
 *   apparaissent (« Naissance de … » et la date), reliées à leur point par un
 *   trait fin, rangées au-dessus et au-dessous de la ligne pour ne pas se
 *   chevaucher. Un clic sur un point montre son étiquette et celles de la même
 *   date ; un clic sur une étiquette ouvre le détail, avec les personnes.
 * - On se déplace en glissant (souris ou doigt) ou avec les flèches du clavier ;
 *   on zoome avec la molette, un pincement, les touches + et − ou les boutons en
 *   bas à droite. Au départ, la frise montre les dix derniers événements.
 * - Filtres : une personne (elle seule, ses ancêtres ou ses descendants), ou un
 *   lieu ; une pastille montre le filtre, la croix revient à tout l'arbre.
 *
 * - En bas, le contexte historique (history.tsx) : une rangée pour les régimes,
 *   les autres pour les guerres, crises, lois et faits locaux. Un clic sur un fait
 *   l'éclaire sur toute la hauteur et ouvre son détail. Il se masque d'un choix.
 *
 * Les données viennent de GET /api/timeline (routes/timeline.ts).
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { IconArrowsHorizontal, IconMapPin, IconPlus, IconUser, IconX, IconZoomIn, IconZoomOut } from "@tabler/icons-react";
import { api } from "../api.ts";
import { errorText, hasText, t } from "../i18n.ts";
import { eventName } from "../people/PersonRecord.tsx";
import { PersonPicker } from "../research/PersonPicker.tsx";
import { HelpButton } from "../help/HelpButton.tsx";
import { FACT_COLORS, FactDetail, factText, HistorySelect, LocalFactForm, packFacts, shownFacts, useHistoryMode, yearsOf, type Fact } from "./history.tsx";

interface TimelineEvent {
  id: string;
  type: string;
  label: string | null;
  date: string;
  dateText: string | null;
  sort: string;
  place: string | null;
  placeId: string | null;
  people: { id: string; name: string }[];
  /** Article de presse (type « PRESS ») : sa source, son journal, son genre. */
  sourceId?: string;
  newspaper?: string | null;
  genre?: string | null;
}
type Scope = "self" | "ancestors" | "descendants";
interface Place {
  id: string;
  short: string;
  full: string;
}
/** Personne choisie comme filtre : son identifiant et son nom. */
interface Chosen {
  id: string;
  name: string;
}
/** Période affichée, en années décimales. */
interface Domain {
  start: number;
  end: number;
}

const DAYS_PER_YEAR = 365.25;
/** Bornes du zoom : au plus mille ans à l'écran, au moins deux semaines. */
const MAX_SPAN = 1000;
const MIN_SPAN = 14 / DAYS_PER_YEAR;
const MARGIN = 20;
const DOT_RADIUS = 6;
const FONT = 13;
/** Deux lignes de texte et leur interligne. */
const LABEL_HEIGHT = 36;
const LEVEL_GAP = 4;
const LABEL_H_GAP = 8;
/** Hauteur maximale de la zone de densité, au-dessus de la ligne. */
const DENSITY_HEIGHT = 48;
const DENSITY_SAMPLES = 200;
/** Place minimale d'une étiquette : au-delà de largeur / 90 événements visibles, pas d'étiquettes. */
const MIN_LABEL_WIDTH = 90;
const INITIAL_EVENTS = 10;
/** Contexte historique : hauteur d'une rangée, et de la ligne de titre au-dessus. */
const FACT_ROW = 22;
const FACT_HEAD = 20;

/** Couleurs des types d'événements, dans un ordre fixe lisible par les daltoniens ; gris pour les autres. */
const TYPE_COLORS: Record<string, string> = {
  BIRT: "#2a78d6",
  DEAT: "#eb6834",
  MARR: "#1baf7a",
  BAPM: "#eda100",
  CHR: "#eda100",
  BURI: "#e87ba4",
  PRESS: "#7b61c9",
};
const OTHER_COLOR = "#999999";
export const colorOf = (type: string) => TYPE_COLORS[type] ?? OTHER_COLOR;

/** « 1825-03-12 » → 1825,19 (mois ou jour 00 : milieu de l'année ou du mois). */
export function yearOf(sort: string): number {
  const [y, m, d] = sort.split("-").map(Number) as [number, number?, number?];
  if (!m) return y + 0.5;
  return y + (m - 1) / 12 + (d ? (d - 1) / DAYS_PER_YEAR : 1 / 24);
}

/** Fin d'un fait, en années : celle de son jour, de son mois ou de son année ; un régime sans fin dure encore. */
export function factEnd(f: Pick<Fact, "sort" | "endSort" | "category">): number {
  if (!f.endSort && f.category === "regime") return new Date().getFullYear() + 1;
  const [y, m, d] = (f.endSort ?? f.sort).split("-").map(Number) as [number, number?, number?];
  if (!m) return y + 1;
  return d ? y + (m - 1) / 12 + d / DAYS_PER_YEAR : y + m / 12;
}
/** Début d'un fait : « 1816 » commence en janvier, et non au milieu de l'année comme un point. */
export function factStart(sort: string): number {
  const [y, m, d] = sort.split("-").map(Number) as [number, number?, number?];
  return y + ((m || 1) - 1) / 12 + (d ? (d - 1) / DAYS_PER_YEAR : 0);
}

/** Forme du point d'après la date GEDCOM : avant, après (ou entre), approximative, ou exacte. */
export function dateShape(date: string): { shape: "circle" | "before" | "after"; hollow: boolean } {
  const d = date.trim().toUpperCase();
  const shape = /^(BEF|TO)\b/.test(d) ? "before" : /^(AFT|FROM|BET)\b/.test(d) ? "after" : "circle";
  return { shape, hollow: /^(ABT|EST|CAL|INT)\b/.test(d) };
}

/** Graduations : années (de 1 à 1000 ans d'écart), sinon mois, sinon jours ; au moins 100 px entre deux. */
export function ticksFor(domain: Domain, width: number): { at: number; unit: "year" | "month" | "day" }[] {
  const span = domain.end - domain.start;
  const wanted = Math.max(2, Math.floor(width / 100));
  const raw = span / wanted;
  const out: { at: number; unit: "year" | "month" | "day" }[] = [];
  if (raw >= 1) {
    const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000].find((s) => s >= raw) ?? 1000;
    for (let y = Math.ceil(domain.start / step) * step; y <= domain.end; y += step) out.push({ at: y, unit: "year" });
    return out;
  }
  if (raw >= 1 / 12) {
    const step = [1, 2, 3, 6].find((s) => s / 12 >= raw) ?? 6;
    let m = Math.ceil((domain.start * 12) / step) * step;
    for (; m / 12 <= domain.end; m += step) out.push({ at: m / 12, unit: m % 12 === 0 ? "year" : "month" });
    return out;
  }
  const stepDays = [1, 2, 5, 10, 15].find((s) => s / DAYS_PER_YEAR >= raw) ?? 15;
  const first = new Date(Date.UTC(Math.floor(domain.start), 0, 1));
  first.setUTCDate(1 + Math.floor((domain.start - Math.floor(domain.start)) * DAYS_PER_YEAR));
  for (let d = first; ; d = new Date(d.getTime() + 86400000)) {
    const at = fractionalYear(d);
    if (at > domain.end) break;
    const day = d.getUTCDate();
    if (at >= domain.start && (day === 1 || (day - 1) % stepDays === 0) && day <= 29)
      out.push({ at, unit: day === 1 ? (d.getUTCMonth() === 0 ? "year" : "month") : "day" });
  }
  return out;
}

function fractionalYear(d: Date): number {
  const y = d.getUTCFullYear();
  return y + (d.getTime() - Date.UTC(y, 0, 1)) / ((Date.UTC(y + 1, 0, 1) - Date.UTC(y, 0, 1)) || 1);
}

function dateOfYear(at: number): Date {
  const y = Math.floor(at);
  return new Date(Date.UTC(y, 0, 1) + (at - y) * (Date.UTC(y + 1, 0, 1) - Date.UTC(y, 0, 1)));
}

/** Période de départ : les dix derniers événements, avec une marge de 10 % (un mois au moins). */
export function initialDomain(years: number[]): Domain {
  if (years.length === 0) {
    const now = new Date().getFullYear();
    return { start: now - 100, end: now };
  }
  const recent = years.slice(Math.max(0, years.length - INITIAL_EVENTS));
  const first = recent[0]!;
  const last = recent[recent.length - 1]!;
  const pad = Math.max((last - first) * 0.1, 1 / 12);
  return { start: first - pad, end: last + pad };
}

/** Densité des événements (noyau d'Epanechnikov, largeur 5 % de la période) : le tracé de la zone ombrée. */
function densityPath(years: number[], domain: Domain, x: (y: number) => number, baseline: number): string {
  const span = domain.end - domain.start;
  const bandwidth = span * 0.05;
  if (!bandwidth || years.length === 0) return "";
  const near = years.filter((y) => y >= domain.start - bandwidth && y <= domain.end + bandwidth);
  if (near.length === 0) return "";
  const values: number[] = [];
  let max = 0;
  for (let i = 0; i <= DENSITY_SAMPLES; i++) {
    const at = domain.start + (i * span) / DENSITY_SAMPLES;
    let v = 0;
    for (const y of near) {
      const u = (at - y) / bandwidth;
      if (Math.abs(u) <= 1) v += 1 - u * u;
    }
    values.push(v);
    if (v > max) max = v;
  }
  if (!max) return "";
  let path = `M ${x(domain.start)},${baseline}`;
  values.forEach((v, i) => (path += ` L ${x(domain.start + (i * span) / DENSITY_SAMPLES).toFixed(1)},${(baseline - (v / max) * DENSITY_HEIGHT).toFixed(1)}`));
  return `${path} L ${x(domain.end)},${baseline} Z`;
}

function dotPath(shape: "circle" | "before" | "after", cx: number, cy: number): string {
  const r = DOT_RADIUS;
  const s = r * 1.3;
  if (shape === "before") return `M ${cx + s},${cy - s} L ${cx - s},${cy} L ${cx + s},${cy + s} Z`;
  if (shape === "after") return `M ${cx - s},${cy - s} L ${cx + s},${cy} L ${cx - s},${cy + s} Z`;
  return `M ${cx - r},${cy} a ${r},${r} 0 1,0 ${2 * r},0 a ${r},${r} 0 1,0 ${-2 * r},0`;
}

/** Largeur d'un texte à l'écran, pour ranger les étiquettes sans chevauchement. */
let measurer: CanvasRenderingContext2D | null = null;
function textWidth(text: string, bold: boolean): number {
  measurer ??= document.createElement("canvas").getContext("2d");
  if (!measurer) return text.length * 7;
  measurer.font = `${bold ? 600 : 400} ${FONT}px system-ui, sans-serif`;
  return measurer.measureText(text).width;
}

/**
 * Range les étiquettes, de droite à gauche : chacune prend le premier étage libre,
 * en alternant au-dessus et au-dessous de la ligne (étage 0 au-dessus, puis
 * dessous, puis étage 1 au-dessus…).
 */
export function arrangeLabels(items: { cx: number; width: number }[]): { side: "above" | "below"; level: number }[] {
  const order = items.map((_, i) => i).sort((a, b) => items[b]!.cx - items[a]!.cx);
  // Bord gauche le plus à gauche déjà occupé à chaque étage (on place de droite à gauche).
  const above: number[] = [];
  const below: number[] = [];
  const out: { side: "above" | "below"; level: number }[] = Array(items.length);
  for (const i of order) {
    const { cx, width } = items[i]!;
    const right = cx + 6 + width;
    for (let level = 0; ; level++) {
      if ((above[level] ?? Infinity) >= right + LABEL_H_GAP) {
        above[level] = cx;
        out[i] = { side: "above", level };
        break;
      }
      if ((below[level] ?? Infinity) >= right + LABEL_H_GAP) {
        below[level] = cx;
        out[i] = { side: "below", level };
        break;
      }
    }
  }
  return out;
}

/** Nom du type : celui de l'événement, ou pour un article son genre (« Avis de décès »). */
function typeName(e: TimelineEvent): string {
  if (e.type !== "PRESS") return eventName(e.type, e.label);
  const genre = `press.genre.${e.genre ?? ""}`;
  return e.genre && hasText(genre) ? t(genre) : t("press.article");
}

/** « Naissance de Jean », « Mariage d'Anne et Paul », « Avis de décès de Jean ». */
function summaryOf(e: TimelineEvent): string {
  const type = typeName(e);
  const names = e.people.map((p) => p.name).join(t("chrono.and"));
  if (!names) return type;
  return t(/^[aeiouyàâäéèêëîïôöùûüh]/i.test(names) ? "chrono.summaryVowel" : "chrono.summary", { type, names });
}

export function ChronologyScreen({
  onOpenPerson,
  onOpenSource,
  initialPersonId,
  initialPlaceId,
  canEdit = false,
}: {
  onOpenPerson: (id: string) => void;
  onOpenSource?: (id: string) => void;
  initialPersonId?: string;
  initialPlaceId?: string;
  /** Peut ajouter des faits d'histoire locale. */
  canEdit?: boolean;
}) {
  const [events, setEvents] = useState<TimelineEvent[] | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [history, setHistory] = useState<Fact[]>([]);
  const [historyMode, setHistoryMode] = useHistoryMode();
  const [fact, setFact] = useState<Fact | null>(null);
  /** Formulaire d'un fait local : le fait à modifier, ou « new ». */
  const [editing, setEditing] = useState<Fact | "new" | null>(null);
  const [reload, setReload] = useState(0);
  const [error, setError] = useState("");
  const [person, setPerson] = useState<Chosen | null>(null);
  const [choosingPerson, setChoosingPerson] = useState(false);
  const [scope, setScope] = useState<Scope>("self");
  const [places, setPlaces] = useState<Place[]>([]);
  const [placeId, setPlaceId] = useState(initialPlaceId ?? "");
  const [domain, setDomain] = useState<Domain | null>(null);
  const [size, setSize] = useState({ width: 900, height: 420 });
  /** Date du point cliqué : ses étiquettes restent affichées. */
  const [clicked, setClicked] = useState<string | null>(null);
  /** Événements dont le détail est ouvert (clic sur une étiquette). */
  const [opened, setOpened] = useState<TimelineEvent[] | null>(null);
  const area = useRef<HTMLDivElement>(null);
  const pointers = useRef<Map<number, number>>(new Map());
  const gesture = useRef<{ x: number; domain: Domain; moved: boolean; distance?: number; center?: number } | null>(null);
  const animation = useRef(0);

  useEffect(() => void api<Place[]>("GET", "/api/places").then(setPlaces, () => setPlaces([])), []);
  // Ouverte depuis une fiche (« Afficher sur la chronologie ») : la personne est déjà choisie.
  useEffect(() => {
    if (!initialPersonId) return;
    api<{ id: string; names: { given: string; surname: string }[] }>("GET", `/api/persons/${initialPersonId}`).then(
      (r) => setPerson({ id: r.id, name: `${r.names[0]?.given ?? ""} ${r.names[0]?.surname ?? ""}`.trim() }),
      () => undefined,
    );
  }, [initialPersonId]);
  useEffect(() => setDomain(null), [person, scope, placeId]);
  useEffect(() => {
    const q = new URLSearchParams({ history: "1" });
    if (person) {
      q.set("person", person.id);
      q.set("scope", scope);
    }
    if (placeId) q.set("place", placeId);
    setClicked(null);
    setOpened(null);
    setFact(null);
    api<{ events: TimelineEvent[]; truncated: boolean; history: Fact[] }>("GET", `/api/timeline?${q.toString()}`)
      .then((r) => {
        setEvents(r.events);
        setTruncated(r.truncated);
        setHistory(r.history);
      })
      .catch((e: unknown) => setError(errorText(e)));
  }, [person, scope, placeId, reload]);

  // Taille de la frise : toute la place disponible, suivie au redimensionnement.
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setSize({ width: el.clientWidth || 900, height: el.clientHeight || 420 }));
    observer.observe(el);
    return () => observer.disconnect();
  }, [events !== null]); // eslint-disable-line react-hooks/exhaustive-deps

  const years = useMemo(() => (events ?? []).map((e) => yearOf(e.sort)), [events]);
  const start = useMemo(() => initialDomain(years), [years]);
  const d = domain ?? start;
  const innerWidth = Math.max(10, size.width - 2 * MARGIN);
  const x = (y: number) => ((y - d.start) / (d.end - d.start)) * innerWidth;
  // Le contexte historique prend le bas de l'écran ; la ligne de temps est au milieu de ce qui reste.
  const facts = useMemo(() => shownFacts(history, historyMode), [history, historyMode]);
  const rows = facts.length === 0 ? 0 : size.height >= 480 ? 5 : 3;
  const plotHeight = size.height - (rows ? FACT_HEAD + rows * FACT_ROW + 6 : 0);
  const axisY = Math.round(plotHeight / 2);
  const strip = useMemo(() => {
    const near = facts
      .map((f) => ({ f, from: x(factStart(f.sort)), to: x(factEnd(f)), text: 0 }))
      .filter((i) => i.to >= 0 && i.from <= innerWidth)
      .map((i) => ({ ...i, to: Math.max(i.to, i.from + 5), text: textWidth(factText(i.f).title, false) }));
    const regimes = near.filter((i) => i.f.category === "regime");
    // Faits locaux d'abord, puis grandes guerres et crises, puis le reste : ils gardent leur place quand on dézoome.
    const rank = (f: Fact) => (f.category === "local" ? 0 : !f.major ? 3 : f.category === "war" || f.category === "crisis" ? 1 : f.category === "invention" ? 2 : 2.5);
    const others = near.filter((i) => i.f.category !== "regime").sort((a, b) => rank(a.f) - rank(b.f) || a.f.sort.localeCompare(b.f.sort));
    const placed = packFacts(others, Math.max(0, rows - 1), innerWidth);
    return { regimes, placed: placed.map((p) => ({ ...p, ...others[p.index]! })), hidden: others.length - placed.length };
  }, [facts, d.start, d.end, innerWidth, rows]); // eslint-disable-line react-hooks/exhaustive-deps

  const clamp = (next: Domain): Domain => {
    const span = Math.min(MAX_SPAN, Math.max(MIN_SPAN, next.end - next.start));
    const mid = (next.start + next.end) / 2;
    return next.end - next.start === span ? next : { start: mid - span / 2, end: mid + span / 2 };
  };
  /** Change la période, en douceur pour les boutons et le clavier. */
  const animateTo = (target: Domain) => {
    cancelAnimationFrame(animation.current);
    const from = d;
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 250);
      const e = 1 - (1 - k) ** 3;
      setDomain({ start: from.start + (target.start - from.start) * e, end: from.end + (target.end - from.end) * e });
      if (k < 1) animation.current = requestAnimationFrame(step);
    };
    animation.current = requestAnimationFrame(step);
  };
  const zoomAround = (factor: number, at: number, base = d): Domain => {
    const pivot = base.start + (at / innerWidth) * (base.end - base.start);
    return clamp({ start: pivot - (pivot - base.start) / factor, end: pivot + (base.end - pivot) / factor });
  };
  const pan = (fraction: number) => {
    const shift = (d.end - d.start) * fraction;
    animateTo({ start: d.start + shift, end: d.end + shift });
  };

  // Molette : zoom autour du pointeur. Écouteur natif, pour pouvoir empêcher le défilement de la page.
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    const onWheel = (e: globalThis.WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      cancelAnimationFrame(animation.current);
      setDomain((cur) => zoomAround(e.deltaY < 0 ? 1.25 : 0.8, e.clientX - rect.left - MARGIN, cur ?? start));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  });

  const visible = useMemo(() => (events ?? []).filter((e) => {
    const y = yearOf(e.sort);
    return y >= d.start && y <= d.end;
  }), [events, d.start, d.end]);
  const threshold = Math.max(5, Math.floor(innerWidth / MIN_LABEL_WIDTH));
  const showAll = visible.length > 0 && visible.length <= threshold;
  const labelled = showAll ? visible : clicked ? (events ?? []).filter((e) => e.sort === clicked) : [];
  const labels = useMemo(() => {
    const items = labelled.map((e) => {
      const summary = summaryOf(e);
      const date = e.dateText ?? e.date;
      return { e, summary, date, cx: x(yearOf(e.sort)), width: Math.max(textWidth(summary, true), textWidth(date, false)) };
    });
    const places = arrangeLabels(items);
    return items.map((item, i) => ({ ...item, ...places[i]! }));
  }, [labelled, d.start, d.end, innerWidth]); // eslint-disable-line react-hooks/exhaustive-deps
  const densityTop = axisY - DENSITY_HEIGHT;
  const labelAbove = densityTop - LEVEL_GAP - LABEL_HEIGHT;
  const labelBelow = axisY + 44;

  if (error) return <p className="error">{error}</p>;

  const fmt = {
    year: new Intl.DateTimeFormat(undefined, { year: "numeric", timeZone: "UTC" }),
    month: new Intl.DateTimeFormat(undefined, { month: "short", year: "numeric", timeZone: "UTC" }),
    day: new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", timeZone: "UTC" }),
  };
  const tickText = (at: number, unit: "year" | "month" | "day") => (unit === "year" ? String(Math.round(at)) : fmt[unit].format(dateOfYear(at + 1e-6)));

  const pointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest("button, .chrono-label, .chrono-fact")) return;
    pointers.current.set(e.pointerId, e.clientX);
    cancelAnimationFrame(animation.current);
    const rect = area.current!.getBoundingClientRect();
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()] as [number, number];
      gesture.current = { x: 0, domain: d, moved: true, distance: Math.abs(a - b) || 1, center: (a + b) / 2 - rect.left - MARGIN };
    } else gesture.current = { x: e.clientX, domain: d, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const pointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId) || !gesture.current) return;
    pointers.current.set(e.pointerId, e.clientX);
    const g = gesture.current;
    if (g.distance !== undefined && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()] as [number, number];
      setDomain(zoomAround(Math.abs(a - b) / g.distance, g.center!, g.domain));
      return;
    }
    const dx = e.clientX - g.x;
    if (Math.abs(dx) > 3) g.moved = true;
    const shift = (dx / innerWidth) * (g.domain.end - g.domain.start);
    setDomain({ start: g.domain.start - shift, end: g.domain.end - shift });
  };
  const pointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    if (pointers.current.size === 0) {
      // Un clic sans glisser sur le fond efface les étiquettes du point cliqué.
      if (g && !g.moved && !(e.target as Element).closest(".chrono-dot")) setClicked(null);
      gesture.current = null;
    }
  };
  const keyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const actions: Record<string, () => void> = {
      ArrowLeft: () => pan(-0.2),
      ArrowRight: () => pan(0.2),
      "+": () => animateTo(zoomAround(2, innerWidth / 2)),
      "=": () => animateTo(zoomAround(2, innerWidth / 2)),
      "-": () => animateTo(zoomAround(0.5, innerWidth / 2)),
    };
    const action = actions[e.key];
    if (!action) return;
    e.preventDefault();
    action();
  };

  const placeName = places.find((p) => p.id === placeId)?.short ?? "";

  return (
    <div className="card chronology">
      <div className="chrono-bar">
        <h1>
          {t("nav.chronology")} <HelpButton topic="chronology" />
        </h1>
        {person ? (
          <span className="filter-chip">
            <IconUser size={14} aria-hidden="true" /> {person.name}
            <button type="button" className="icon-button" onClick={() => setPerson(null)} title={t("chrono.clear")} aria-label={t("chrono.clear")}>
              <IconX size={14} />
            </button>
          </span>
        ) : choosingPerson ? (
          <span className="chrono-person">
            <PersonPicker
              value={null}
              onChange={(p) => {
                setChoosingPerson(false);
                if (p) setPerson({ id: p.id, name: `${p.given} ${p.surname}`.trim() });
              }}
            />
          </span>
        ) : (
          <button type="button" className="secondary small" onClick={() => setChoosingPerson(true)}>
            <IconUser size={15} /> {t("chrono.filterPerson")}
          </button>
        )}
        {placeId ? (
          <span className="filter-chip">
            <IconMapPin size={14} aria-hidden="true" /> {placeName}
            <button type="button" className="icon-button" onClick={() => setPlaceId("")} title={t("chrono.clear")} aria-label={t("chrono.clear")}>
              <IconX size={14} />
            </button>
          </span>
        ) : (
          <select className="chrono-place" value="" onChange={(e) => setPlaceId(e.target.value)} aria-label={t("chrono.place")}>
            <option value="">{t("chrono.filterPlace")}</option>
            {places.map((p) => (
              <option key={p.id} value={p.id}>
                {p.short}
              </option>
            ))}
          </select>
        )}
        <HistorySelect />
        {canEdit && (
          <button
            type="button"
            className="secondary small"
            onClick={() => {
              setFact(null);
              setEditing("new");
            }}
          >
            <IconPlus size={15} /> {t("context.add")}
          </button>
        )}
        {events && (
          <span className="hint chrono-count">
            {t("chrono.count", { count: events.length })}
            {truncated && <> · {t("chrono.truncated")}</>}
          </span>
        )}
      </div>
      {person && (
        <div className="segmented chrono-scope" role="radiogroup" aria-label={t("chrono.scope")}>
          {(["self", "ancestors", "descendants"] as const).map((s) => (
            <button key={s} type="button" role="radio" aria-checked={scope === s} className={scope === s ? "on" : ""} onClick={() => setScope(s)}>
              {t(`chrono.scope.${s}`)}
            </button>
          ))}
        </div>
      )}
      {editing && (
        <LocalFactForm
          key={editing === "new" ? "new" : editing.id}
          fact={editing === "new" ? null : editing}
          onCancel={() => setEditing(null)}
          onDone={() => {
            setEditing(null);
            // Masqué, le fait qu'on vient d'ajouter semblerait perdu.
            if (historyMode === "off") setHistoryMode("main");
            setReload((n) => n + 1);
          }}
        />
      )}
      {!events ? (
        <p className="hint">{t("common.loading")}</p>
      ) : events.length === 0 ? (
        <p className="hint">{t("chrono.none")}</p>
      ) : (
        <div
          ref={area}
          className="chrono-area"
          tabIndex={0}
          aria-label={t("nav.chronology")}
          onPointerDown={pointerDown}
          onPointerMove={pointerMove}
          onPointerUp={pointerUp}
          onPointerCancel={pointerUp}
          onKeyDown={keyDown}
        >
          <svg width={size.width} height={size.height} role="img" aria-label={t("chrono.count", { count: visible.length })}>
            <defs>
              <clipPath id="chrono-clip">
                <rect x={-DOT_RADIUS * 2} y={0} width={innerWidth + DOT_RADIUS * 4} height={size.height} />
              </clipPath>
            </defs>
            <g transform={`translate(${MARGIN},0)`} clipPath="url(#chrono-clip)">
              {fact && facts.some((f) => f.id === fact.id) && (
                <rect className="chrono-period" x={x(factStart(fact.sort))} y={0} width={Math.max(2, x(factEnd(fact)) - x(factStart(fact.sort)))} height={size.height} fill={FACT_COLORS[fact.category]} />
              )}
              <path className="chrono-density" d={densityPath(years, d, x, axisY)} />
              {labels.map((l) => {
                const y = l.side === "above" ? labelAbove - l.level * (LABEL_HEIGHT + LEVEL_GAP) : labelBelow + l.level * (LABEL_HEIGHT + LEVEL_GAP);
                return (
                  <g key={l.e.id} className="chrono-label" onClick={() => setOpened(events.filter((e) => e.sort === l.e.sort))}>
                    <line className="chrono-leader" x1={l.cx} x2={l.cx} y1={axisY} y2={y - FONT} />
                    <text x={l.cx + 6} y={y}>
                      <tspan className="chrono-summary">{l.summary}</tspan>
                      <tspan className="chrono-date" x={l.cx + 6} dy="1.4em">
                        {l.date}
                      </tspan>
                    </text>
                  </g>
                );
              })}
            </g>
            <g transform={`translate(${MARGIN},${axisY})`} className="chrono-axis">
              <line x1={0} x2={innerWidth} />
              {ticksFor(d, innerWidth).map((tk) => (
                <g key={tk.at} transform={`translate(${x(tk.at)},0)`}>
                  <line y2={6} />
                  <text y={22} textAnchor="middle">
                    {tickText(tk.at, tk.unit)}
                  </text>
                </g>
              ))}
            </g>
            <g transform={`translate(${MARGIN},0)`} clipPath="url(#chrono-clip)">
              {visible.map((e) => {
                const { shape, hollow } = dateShape(e.date);
                const color = colorOf(e.type);
                return (
                  <path
                    key={e.id}
                    className="chrono-dot"
                    d={dotPath(shape, x(yearOf(e.sort)), axisY)}
                    fill={hollow ? "none" : color}
                    stroke={color}
                    strokeWidth={hollow ? 1.5 : 0}
                    onClick={() => setClicked(clicked === e.sort ? null : e.sort)}
                  >
                    <title>{`${summaryOf(e)} · ${e.dateText ?? e.date}${e.place ? ` · ${e.place}` : ""}`}</title>
                  </path>
                );
              })}
            </g>
            {rows > 0 && (
              <g transform={`translate(${MARGIN},${plotHeight})`} clipPath="url(#chrono-clip)">
                <rect className="history-ground" x={-MARGIN} width={size.width} height={size.height - plotHeight} />
                <text className="history-head" y={14}>
                  {t("context.label")}
                  {strip.hidden > 0 && ` · ${t("context.more", { n: strip.hidden })}`}
                </text>
                {strip.regimes.map((i) => {
                  const [left, right] = [Math.max(0, i.from), Math.min(innerWidth, i.to)];
                  return (
                    <FactBar key={i.f.id} fact={i.f} selected={fact?.id === i.f.id} left={left} right={right} y={FACT_HEAD} textX={right - left > i.text + 10 ? left + 5 : null} onPick={setFact} />
                  );
                })}
                {strip.placed.map((i) => (
                  <FactBar key={i.f.id} fact={i.f} selected={fact?.id === i.f.id} left={Math.max(0, i.from)} right={Math.min(innerWidth, i.to)} y={FACT_HEAD + (i.row + 1) * FACT_ROW} textX={i.textX} onPick={setFact} />
                ))}
              </g>
            )}
          </svg>
          {visible.length > 0 && labels.length === 0 && <span className="chrono-hint" style={{ bottom: size.height - plotHeight + 16 }}>{t("chrono.zoomForLabels")}</span>}
          <div className="chrono-controls" style={{ bottom: size.height - plotHeight + 16 }}>
            <button type="button" className="icon-button" onClick={() => animateTo(zoomAround(2, innerWidth / 2))} title={t("chrono.zoomIn")} aria-label={t("chrono.zoomIn")}>
              <IconZoomIn size={20} />
            </button>
            <button type="button" className="icon-button" onClick={() => animateTo(start)} title={t("chrono.fit")} aria-label={t("chrono.fit")}>
              <IconArrowsHorizontal size={20} />
            </button>
            <button type="button" className="icon-button" onClick={() => animateTo(zoomAround(0.5, innerWidth / 2))} title={t("chrono.zoomOut")} aria-label={t("chrono.zoomOut")}>
              <IconZoomOut size={20} />
            </button>
          </div>
        </div>
      )}
      {fact && (
        <FactDetail
          key={fact.id}
          fact={fact}
          onClose={() => setFact(null)}
          onEdit={
            canEdit
              ? () => {
                  setEditing(fact);
                  setFact(null);
                }
              : undefined
          }
          onDeleted={() => setReload((n) => n + 1)}
        />
      )}
      {opened && (
        <div className="chrono-details card">
          <button type="button" className="icon-button chrono-close" onClick={() => setOpened(null)} title={t("chrono.close")} aria-label={t("chrono.close")}>
            <IconX size={16} />
          </button>
          <ul className="plain-list">
            {opened.map((e) => (
              <li key={e.id}>
                <span className="chrono-swatch" style={{ background: colorOf(e.type) }} aria-hidden="true" />
                {e.sourceId && onOpenSource ? (
                  <button type="button" className="link" onClick={() => onOpenSource(e.sourceId!)}>
                    <strong>{typeName(e)}</strong>
                  </button>
                ) : (
                  <strong>{typeName(e)}</strong>
                )}
                {e.newspaper && <em> · {e.newspaper}</em>} · {e.dateText ?? e.date} ·{" "}
                {e.people.map((p, i) => (
                  <span key={p.id}>
                    {i > 0 && t("chrono.and")}
                    <button type="button" className="link" onClick={() => onOpenPerson(p.id)}>
                      {p.name}
                    </button>
                  </span>
                ))}
                {e.place && <span className="hint"> · {e.place}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Un fait historique : son trait de couleur et son titre, au clavier comme à la souris. */
function FactBar({ fact, selected, left, right, y, textX, onPick }: { fact: Fact; selected: boolean; left: number; right: number; y: number; textX: number | null; onPick: (f: Fact) => void }) {
  const { title } = factText(fact);
  return (
    <g
      className={`chrono-fact${selected ? " on" : ""}`}
      role="button"
      tabIndex={0}
      aria-label={`${title}, ${yearsOf(fact)}`}
      onClick={() => onPick(fact)}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        onPick(fact);
      }}
    >
      <title>{`${title} · ${yearsOf(fact)}`}</title>
      <rect x={left} y={y} width={Math.max(4, right - left - 1)} height={FACT_ROW - 4} rx={3} fill={FACT_COLORS[fact.category]} />
      {textX !== null && (
        <text x={textX} y={y + 13}>
          {title}
        </text>
      )}
    </g>
  );
}
