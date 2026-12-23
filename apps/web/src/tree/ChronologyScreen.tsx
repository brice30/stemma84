/**
 * Chronologie : tous les événements datés de l'arbre sur une frise horizontale,
 * comme celle de Gramps Web.
 *
 * - On se déplace en glissant (souris ou doigt) ; on zoome avec les boutons + et −,
 *   la molette, ou en pinçant sur un écran tactile.
 * - De loin, chaque événement est un point ; en zoomant, son libellé apparaît
 *   (type, personne). Les événements trop serrés se rangent sur plusieurs lignes ;
 *   au-delà, un compteur « +N » les regroupe.
 * - Un clic sur un point montre ses événements et ceux de la même date.
 * - Filtres : une personne (elle seule, ses ancêtres ou ses descendants), ou un
 *   lieu ; une pastille montre le filtre, la croix revient à tout l'arbre.
 *
 * Les données viennent de GET /api/timeline (routes/timeline.ts).
 */
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent } from "react";
import { IconMinus, IconPlus, IconX, IconZoomReset } from "@tabler/icons-react";
import { api } from "../api.ts";
import { errorText, t } from "../i18n.ts";
import { eventName } from "../people/PersonRecord.tsx";
import { PersonPicker } from "../research/PersonPicker.tsx";
import { HelpButton } from "../help/HelpButton.tsx";

interface TimelineEvent {
  id: string;
  type: string;
  label: string | null;
  dateText: string | null;
  sort: string;
  place: string | null;
  placeId: string | null;
  people: { id: string; name: string }[];
}
type Scope = "self" | "ancestors" | "descendants";
interface Place {
  id: string;
  short: string;
  full: string;
}

/** « 1825-03-12 » → 1825,19 (mois ou jour 00 : milieu de l'année ou du mois). */
export function yearOf(sort: string): number {
  const [y, m, d] = sort.split("-").map(Number) as [number, number?, number?];
  if (!m) return y + 0.5;
  return y + (m - 1) / 12 + (d ? (d - 1) / 365 : 1 / 24);
}
/** Pas des graduations, d'après la place d'une année à l'écran. */
export function tickStep(pxPerYear: number): number {
  for (const step of [1, 2, 5, 10, 20, 25, 50, 100, 200, 500]) if (step * pxPerYear >= 70) return step;
  return 1000;
}

const LABEL_WIDTH = 170;
const LANES = 8;
const LANE_HEIGHT = 34;
/** À partir de cette place par an, les libellés s'affichent. */
const LABELS_FROM = 40;

interface Placed {
  key: string;
  x: number;
  lane: number;
  events: TimelineEvent[];
  overflow?: number;
}

/** Range les groupes (une date chacun) sur des lignes, sans chevauchement. */
function placeGroups(groups: { key: string; x: number; events: TimelineEvent[] }[], width: number): Placed[] {
  const laneEnd: number[] = Array(LANES).fill(-Infinity);
  const out: Placed[] = [];
  let pending: Placed | null = null;
  for (const g of groups) {
    const lane = laneEnd.findIndex((end) => end <= g.x);
    if (lane >= 0) {
      laneEnd[lane] = g.x + width;
      out.push({ ...g, lane });
      pending = null;
    } else if (pending && g.x - pending.x < width) {
      // Plus de ligne libre : regroupé avec le compteur précédent.
      pending.overflow = (pending.overflow ?? 0) + g.events.length;
      pending.events = [...pending.events, ...g.events];
    } else {
      pending = { ...g, lane: LANES, overflow: g.events.length };
      out.push(pending);
    }
  }
  return out;
}

/** Personne choisie comme filtre : son identifiant et son nom. */
interface Chosen {
  id: string;
  name: string;
}

export function ChronologyScreen({ onOpenPerson, initialPersonId, initialPlaceId }: { onOpenPerson: (id: string) => void; initialPersonId?: string; initialPlaceId?: string }) {
  const [events, setEvents] = useState<TimelineEvent[] | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [error, setError] = useState("");
  const [person, setPerson] = useState<Chosen | null>(null);
  const [scope, setScope] = useState<Scope>("self");
  const [places, setPlaces] = useState<Place[]>([]);
  const [placeId, setPlaceId] = useState(initialPlaceId ?? "");
  const [view, setView] = useState<{ start: number; pxPerYear: number } | null>(null);
  const [width, setWidth] = useState(900);
  const [chosen, setChosen] = useState<TimelineEvent[] | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; start: number; moved: boolean } | null>(null);
  const pinch = useRef<Map<number, number>>(new Map());
  const pinchStart = useRef<{ distance: number; pxPerYear: number; start: number; center: number } | null>(null);

  useEffect(() => void api<Place[]>("GET", "/api/places").then(setPlaces, () => setPlaces([])), []);
  // Ouverte depuis une fiche (« Afficher sur la chronologie ») : la personne est déjà choisie.
  useEffect(() => {
    if (!initialPersonId) return;
    api<{ id: string; names: { given: string; surname: string }[] }>("GET", `/api/persons/${initialPersonId}`).then(
      (r) => setPerson({ id: r.id, name: `${r.names[0]?.given ?? ""} ${r.names[0]?.surname ?? ""}`.trim() }),
      () => undefined,
    );
  }, [initialPersonId]);
  useEffect(() => {
    const q = new URLSearchParams();
    if (person) {
      q.set("person", person.id);
      q.set("scope", scope);
    }
    if (placeId) q.set("place", placeId);
    setEvents(null);
    setChosen(null);
    api<{ events: TimelineEvent[]; truncated: boolean }>("GET", `/api/timeline?${q.toString()}`)
      .then((r) => {
        setEvents(r.events);
        setTruncated(r.truncated);
        setView(null);
      })
      .catch((e: unknown) => setError(errorText(e)));
  }, [person, scope, placeId]);

  // Largeur de la frise : suit la fenêtre.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setWidth(el.clientWidth || 900));
    observer.observe(el);
    return () => observer.disconnect();
  }, [events]);

  const span = useMemo(() => {
    if (!events?.length) return null;
    const first = Math.floor(yearOf(events[0]!.sort));
    const last = Math.ceil(yearOf(events[events.length - 1]!.sort));
    return { first: first - 2, last: Math.max(last + 2, first + 10) };
  }, [events]);
  const fit = useMemo(() => (span ? { start: span.first, pxPerYear: width / (span.last - span.first) } : null), [span, width]);
  const v = view ?? fit;

  const zoom = (factor: number, at = width / 2) => {
    if (!v) return;
    const pxPerYear = Math.min(2000, Math.max(0.5, v.pxPerYear * factor));
    const year = v.start + at / v.pxPerYear;
    setView({ pxPerYear, start: year - at / pxPerYear });
  };

  const placed = useMemo(() => {
    if (!events || !v) return [];
    const end = v.start + width / v.pxPerYear;
    const labels = v.pxPerYear >= LABELS_FROM;
    const groups: { key: string; x: number; events: TimelineEvent[] }[] = [];
    for (const e of events) {
      const y = yearOf(e.sort);
      if (y < v.start - 50 / v.pxPerYear || y > end) continue;
      const last = groups[groups.length - 1];
      if (last && last.key === e.sort) last.events.push(e);
      else groups.push({ key: e.sort, x: (y - v.start) * v.pxPerYear, events: [e] });
    }
    return placeGroups(groups, labels ? LABEL_WIDTH : 12);
  }, [events, v, width]);

  if (error) return <p className="error">{error}</p>;

  const ticks: number[] = [];
  if (v) {
    const step = tickStep(v.pxPerYear);
    for (let y = Math.ceil(v.start / step) * step; y < v.start + width / v.pxPerYear; y += step) ticks.push(y);
  }
  const labels = Boolean(v && v.pxPerYear >= LABELS_FROM);
  const typeOf = (e: TimelineEvent) => eventName(e.type, e.label);

  const pointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    pinch.current.set(e.pointerId, e.clientX);
    if (pinch.current.size === 2 && v) {
      const [a, b] = [...pinch.current.values()] as [number, number];
      const rect = box.current!.getBoundingClientRect();
      pinchStart.current = { distance: Math.abs(a - b) || 1, pxPerYear: v.pxPerYear, start: v.start, center: (a + b) / 2 - rect.left };
      drag.current = null;
      return;
    }
    if (v) drag.current = { x: e.clientX, start: v.start, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const pointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (pinch.current.has(e.pointerId)) pinch.current.set(e.pointerId, e.clientX);
    if (pinchStart.current && pinch.current.size === 2) {
      const [a, b] = [...pinch.current.values()] as [number, number];
      const s = pinchStart.current;
      const pxPerYear = Math.min(2000, Math.max(0.5, (s.pxPerYear * Math.abs(a - b)) / s.distance));
      const year = s.start + s.center / s.pxPerYear;
      setView({ pxPerYear, start: year - s.center / pxPerYear });
      return;
    }
    if (!drag.current || !v) return;
    const dx = e.clientX - drag.current.x;
    if (Math.abs(dx) > 3) drag.current.moved = true;
    setView({ pxPerYear: v.pxPerYear, start: drag.current.start - dx / v.pxPerYear });
  };
  const pointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    pinch.current.delete(e.pointerId);
    if (pinch.current.size < 2) pinchStart.current = null;
    drag.current = null;
  };
  const wheel = (e: WheelEvent<HTMLDivElement>) => {
    const rect = box.current!.getBoundingClientRect();
    zoom(e.deltaY < 0 ? 1.25 : 0.8, e.clientX - rect.left);
  };

  return (
    <div className="card chronology">
      <h1>
        {t("nav.chronology")} <HelpButton topic="chronology" />
      </h1>
      <p className="hint">{t("chrono.intro")}</p>
      <div className="filters chrono-filters">
        {person ? (
          <span className="filter-chip on">
            {t("chrono.personChip", { name: person.name })}
            <button type="button" className="icon-button" onClick={() => setPerson(null)} title={t("chrono.clear")} aria-label={t("chrono.clear")}>
              <IconX size={14} />
            </button>
          </span>
        ) : (
          <span className="chrono-person">
            <PersonPicker value={null} onChange={(p) => setPerson(p ? { id: p.id, name: `${p.given} ${p.surname}`.trim() } : null)} />
          </span>
        )}
        {person && (
          <span className="layout-switch" role="group" aria-label={t("chrono.scope")}>
            {(["self", "ancestors", "descendants"] as const).map((s) => (
              <button key={s} type="button" className={scope === s ? "on" : ""} aria-pressed={scope === s} onClick={() => setScope(s)}>
                {t(`chrono.scope.${s}`)}
              </button>
            ))}
          </span>
        )}
        <select value={placeId} onChange={(e) => setPlaceId(e.target.value)} aria-label={t("chrono.place")}>
          <option value="">{t("chrono.allPlaces")}</option>
          {places.map((p) => (
            <option key={p.id} value={p.id}>
              {p.short}
            </option>
          ))}
        </select>
        <span className="chrono-zoom">
          <button type="button" className="icon-button" onClick={() => zoom(0.66)} title={t("chrono.zoomOut")} aria-label={t("chrono.zoomOut")}>
            <IconMinus size={16} />
          </button>
          <button type="button" className="icon-button" onClick={() => zoom(1.5)} title={t("chrono.zoomIn")} aria-label={t("chrono.zoomIn")}>
            <IconPlus size={16} />
          </button>
          <button type="button" className="icon-button" onClick={() => setView(null)} title={t("chrono.fit")} aria-label={t("chrono.fit")}>
            <IconZoomReset size={16} />
          </button>
        </span>
      </div>
      {!events ? (
        <p className="hint">{t("common.loading")}</p>
      ) : events.length === 0 ? (
        <p className="hint">{t("chrono.none")}</p>
      ) : (
        <>
          <p className="hint">
            {t("chrono.count", { count: events.length })}
            {truncated && <> · {t("chrono.truncated")}</>}
            {!labels && <> · {t("chrono.zoomForLabels")}</>}
          </p>
          <div
            ref={box}
            className="chrono-strip"
            style={{ height: (LANES + 1) * LANE_HEIGHT + 40 }}
            onPointerDown={pointerDown}
            onPointerMove={pointerMove}
            onPointerUp={pointerUp}
            onPointerCancel={pointerUp}
            onWheel={wheel}
          >
            {v &&
              ticks.map((y) => (
                <span key={y} className="chrono-tick" style={{ left: (y - v.start) * v.pxPerYear }}>
                  {y}
                </span>
              ))}
            {placed.map((p) => (
              <button
                key={p.key + p.lane}
                type="button"
                className={`chrono-item${labels ? " labelled" : ""}${p.overflow ? " overflow" : ""}`}
                style={{ left: p.x, top: 30 + p.lane * LANE_HEIGHT, maxWidth: labels ? LABEL_WIDTH - 8 : undefined }}
                onClick={() => setChosen(p.events)}
                title={p.events.map((e) => `${e.dateText ?? e.sort} · ${typeOf(e)} · ${e.people.map((x) => x.name).join(", ")}`).join("\n")}
              >
                <span className={`chrono-dot type-${p.events[0]!.type}`} aria-hidden="true" />
                {p.overflow ? (
                  <span className="chrono-label">+{p.overflow}</span>
                ) : (
                  labels && (
                    <span className="chrono-label">
                      {typeOf(p.events[0]!)} · {p.events[0]!.people.map((x) => x.name).join(" & ")}
                      {p.events.length > 1 && <span className="hint"> +{p.events.length - 1}</span>}
                    </span>
                  )
                )}
              </button>
            ))}
          </div>
        </>
      )}
      {chosen && (
        <div className="chrono-details card">
          <button type="button" className="icon-button chrono-close" onClick={() => setChosen(null)} title={t("chrono.close")} aria-label={t("chrono.close")}>
            <IconX size={16} />
          </button>
          <ul className="plain-list">
            {(events ?? [])
              .filter((e) => chosen.some((c) => c.sort === e.sort))
              .map((e) => (
                <li key={e.id}>
                  <strong>{e.dateText ?? e.sort}</strong> · {typeOf(e)} ·{" "}
                  {e.people.map((x, i) => (
                    <span key={x.id}>
                      {i > 0 && " & "}
                      <button type="button" className="link" onClick={() => onOpenPerson(x.id)}>
                        {x.name}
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
