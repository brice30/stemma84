/**
 * Annotations de l'image d'un acte : on entoure un nom, on souligne une mention
 * marginale, on surligne un passage. Les traits sont enregistrés à part (API
 * /api/media/:id/annotations) et posés par-dessus l'image à l'affichage : le
 * fichier de l'image n'est jamais modifié.
 *
 * - À l'Apple Pencil, le trait du stylo suit la pression de la pointe.
 * - Dès qu'un stylet a servi, le doigt ne dessine plus : il déplace l'image,
 *   comme dans Notes sur iPad. Sans stylet, le doigt et la souris dessinent.
 * - Gomme : touche un trait pour l'effacer. Annuler (Ctrl+Z) défait le dernier geste.
 * - Les changements s'enregistrent tout seuls, une seconde après le dernier trait.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { IconArrowBackUp, IconEraser, IconHighlight, IconPencil } from "@tabler/icons-react";
import { api } from "../api.ts";
import { t } from "../i18n.ts";

export type Tool = "pen" | "highlight" | "eraser";
export type Color = "red" | "blue" | "green" | "yellow";
export interface Stroke {
  tool: "pen" | "highlight";
  color: Color;
  /** Épaisseur, en part de la largeur de l'image. */
  width: number;
  /** x, y (0 à 1) et pression (0 à 1), à la suite. */
  points: number[];
}

export const COLORS: Record<Color, string> = { red: "#d62828", blue: "#1d4ed8", green: "#15803d", yellow: "#facc15" };
const WIDTH: Record<Stroke["tool"], number> = { pen: 0.0035, highlight: 0.02 };
/** Le stylet a servi pendant cette visite : le doigt ne dessine plus. */
let penSeen = false;

/** Traits d'une image : lecture, modification, enregistrement automatique. */
export function useAnnotations(mediaId: string | null, editable: boolean) {
  const [strokes, setStrokesState] = useState<Stroke[]>([]);
  const [history, setHistory] = useState<Stroke[][]>([]);
  const [status, setStatus] = useState<"" | "saving" | "saved" | "error">("");
  const pending = useRef<{ id: string; strokes: Stroke[] } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const p = pending.current;
    if (!p) return;
    pending.current = null;
    setStatus("saving");
    api("PUT", `/api/media/${p.id}/annotations`, { strokes: p.strokes }).then(
      () => setStatus((s) => (pending.current ? s : "saved")),
      () => setStatus("error"),
    );
  }, []);

  useEffect(() => {
    setStrokesState([]);
    setHistory([]);
    setStatus("");
    if (!mediaId) return;
    let live = true;
    api<{ strokes: Stroke[] }>("GET", `/api/media/${mediaId}/annotations`).then(
      (r) => live && setStrokesState(r.strokes),
      () => undefined,
    );
    return () => {
      live = false;
      flush();
    };
  }, [mediaId, flush]);
  useEffect(() => {
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, [flush]);

  const change = (next: Stroke[]) => {
    if (!editable || !mediaId) return;
    setHistory((h) => [...h.slice(-50), strokes]);
    setStrokesState(next);
    pending.current = { id: mediaId, strokes: next };
    setStatus("");
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 1000);
  };
  const undo = () => {
    const previous = history.at(-1);
    if (!previous || !mediaId) return;
    setHistory((h) => h.slice(0, -1));
    setStrokesState(previous);
    pending.current = { id: mediaId, strokes: previous };
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 1000);
  };
  return { strokes, change, undo, canUndo: history.length > 0, status, flush };
}

/** Un trait en SVG : segments d'épaisseur variable (stylo) ou ligne translucide (surligneur). */
function StrokeShape({ stroke: s, w, h }: { stroke: Stroke; w: number; h: number }) {
  const color = COLORS[s.color];
  const p = s.points;
  if (s.tool === "highlight" || p.length < 6) {
    const pts: string[] = [];
    for (let i = 0; i < p.length; i += 3) pts.push(`${(p[i]! * w).toFixed(1)},${(p[i + 1]! * h).toFixed(1)}`);
    if (pts.length === 1) pts.push(pts[0]!);
    return (
      <polyline
        points={pts.join(" ")}
        fill="none"
        stroke={color}
        strokeWidth={s.width * w}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={s.tool === "highlight" ? 0.38 : 1}
        style={s.tool === "highlight" ? { mixBlendMode: "multiply" } : undefined}
      />
    );
  }
  const lines = [];
  for (let i = 3; i < p.length; i += 3) {
    const pressure = (p[i - 1]! + p[i + 2]!) / 2;
    lines.push(
      <line
        key={i}
        x1={p[i - 3]! * w}
        y1={p[i - 2]! * h}
        x2={p[i]! * w}
        y2={p[i + 1]! * h}
        stroke={color}
        strokeWidth={s.width * w * (0.35 + pressure * 1.3)}
        strokeLinecap="round"
      />,
    );
  }
  return <g>{lines}</g>;
}

/**
 * Calque posé exactement sur l'image affichée (rect : sa place dans la boîte qui défile).
 * drawing : null en simple lecture ; sinon l'outil et la couleur.
 */
export function AnnotationLayer({
  rect,
  natural,
  strokes,
  drawing,
  onChange,
}: {
  rect: { left: number; top: number; width: number; height: number };
  natural: { w: number; h: number };
  strokes: Stroke[];
  drawing: { tool: Tool; color: Color } | null;
  onChange: (next: Stroke[]) => void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const [current, setCurrent] = useState<Stroke | null>(null);
  const active = useRef<number | null>(null);
  const { w, h } = natural;

  const at = (e: React.PointerEvent): [number, number, number] => {
    const r = svg.current!.getBoundingClientRect();
    const pressure = e.pointerType === "pen" ? e.pressure || 0.5 : 0.5;
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, pressure];
  };
  /** Efface les traits qui passent près du point touché. */
  const erase = (x: number, y: number) => {
    const radius = 0.012;
    const keep = strokes.filter((s) => {
      for (let i = 0; i < s.points.length; i += 3) {
        const dx = s.points[i]! - x;
        const dy = (s.points[i + 1]! - y) * (h / w);
        if (dx * dx + dy * dy < radius * radius) return false;
      }
      return true;
    });
    if (keep.length !== strokes.length) onChange(keep);
  };
  const draws = (e: React.PointerEvent) => {
    if (e.pointerType === "pen") penSeen = true;
    return e.pointerType !== "touch" || !penSeen;
  };

  const onDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!drawing || !draws(e) || active.current !== null) return;
    e.stopPropagation();
    e.preventDefault();
    svg.current!.setPointerCapture(e.pointerId);
    active.current = e.pointerId;
    const [x, y, p] = at(e);
    if (drawing.tool === "eraser") return erase(x, y);
    setCurrent({ tool: drawing.tool, color: drawing.color, width: WIDTH[drawing.tool], points: [x, y, p] });
  };
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (active.current !== e.pointerId || !drawing) return;
    e.stopPropagation();
    // Les points intermédiaires du stylet (jusqu'à 240 par seconde) donnent un trait plus fin.
    const events = typeof e.nativeEvent.getCoalescedEvents === "function" ? e.nativeEvent.getCoalescedEvents() : [];
    const list = events.length ? events : [e.nativeEvent];
    const r = svg.current!.getBoundingClientRect();
    const pts = list.flatMap((ev) => [(ev.clientX - r.left) / r.width, (ev.clientY - r.top) / r.height, ev.pointerType === "pen" ? ev.pressure || 0.5 : 0.5]);
    if (drawing.tool === "eraser") return erase(pts[0]!, pts[1]!);
    setCurrent((c) => (c && c.points.length < 12000 ? { ...c, points: [...c.points, ...pts] } : c));
  };
  const onUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (active.current !== e.pointerId) return;
    active.current = null;
    if (current) onChange([...strokes, current]);
    setCurrent(null);
  };

  return (
    <svg
      ref={svg}
      className={`annotation-layer${drawing ? " drawing" : ""}`}
      style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }}
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      aria-hidden="true"
    >
      {strokes.map((s, i) => (
        <StrokeShape key={i} stroke={s} w={w} h={h} />
      ))}
      {current && <StrokeShape stroke={current} w={w} h={h} />}
    </svg>
  );
}

/** Outils : stylo, surligneur, gomme, couleurs, annuler, état de l'enregistrement. */
export function AnnotationTools({
  tool,
  color,
  onTool,
  onColor,
  onUndo,
  canUndo,
  status,
}: {
  tool: Tool;
  color: Color;
  onTool: (t: Tool) => void;
  onColor: (c: Color) => void;
  onUndo: () => void;
  canUndo: boolean;
  status: "" | "saving" | "saved" | "error";
}) {
  const tools: [Tool, typeof IconPencil, string][] = [
    ["pen", IconPencil, t("annotate.pen")],
    ["highlight", IconHighlight, t("annotate.highlight")],
    ["eraser", IconEraser, t("annotate.eraser")],
  ];
  return (
    <div className="annotation-tools" role="toolbar" aria-label={t("annotate.tools")}>
      {tools.map(([id, Icon, label]) => (
        <button key={id} type="button" className={`icon-button${tool === id ? " active" : ""}`} aria-pressed={tool === id} onClick={() => onTool(id)} title={label} aria-label={label}>
          <Icon size={18} />
        </button>
      ))}
      {(Object.keys(COLORS) as Color[]).map((c) => (
        <button
          key={c}
          type="button"
          className={`color-swatch${color === c ? " active" : ""}`}
          style={{ background: COLORS[c] }}
          aria-pressed={color === c}
          onClick={() => onColor(c)}
          title={t(`annotate.color.${c}`)}
          aria-label={t(`annotate.color.${c}`)}
        />
      ))}
      <button type="button" className="icon-button" onClick={onUndo} disabled={!canUndo} title={t("annotate.undo")} aria-label={t("annotate.undo")}>
        <IconArrowBackUp size={18} />
      </button>
      <span className={`hint${status === "error" ? " error" : ""}`}>
        {status === "saving" ? t("edit.saving") : status === "saved" ? t("annotate.saved") : status === "error" ? t("annotate.error") : ""}
      </span>
    </div>
  );
}
