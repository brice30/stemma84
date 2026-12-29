/**
 * Poignée entre l'arbre et la fiche ouverte à côté : on la fait glisser (souris
 * ou doigt) ou on utilise les flèches du clavier pour régler la largeur de la
 * fiche ; un double-clic rend la largeur d'origine. Le choix est gardé sur l'appareil.
 */
import { useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from "react";
import { t } from "../i18n.ts";

const WIDTH_KEY = "stemma84.tree.panel";
/** Place gardée à la fiche et à l'arbre ; mêmes valeurs que .tree-panel dans styles.css. */
const MIN_WIDTH = 320;
const GAP = 12;
const STEP = 40;

/** Largeur choisie, en pixels ; null : la largeur d'origine. */
export function usePanelWidth() {
  const [width, setWidth] = useState<number | null>(() => Number(localStorage.getItem(WIDTH_KEY)) || null);
  const save = (value: number | null) => {
    setWidth(value);
    if (value === null) localStorage.removeItem(WIDTH_KEY);
    else localStorage.setItem(WIDTH_KEY, String(value));
  };
  return [width, save] as const;
}

export function PanelResizer({ panel, onChange, resizing }: {
  panel: RefObject<HTMLElement | null>;
  onChange: (width: number | null) => void;
  /** Vrai pendant le réglage : l'arbre ne se recentre pas à chaque pixel. */
  resizing: RefObject<boolean>;
}) {
  const start = useRef<{ x: number; width: number; last: number | null } | null>(null);
  const limit = (width: number) => {
    const total = panel.current?.parentElement?.clientWidth ?? 0;
    return Math.round(Math.max(MIN_WIDTH, Math.min(total - MIN_WIDTH - GAP, width)));
  };
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!panel.current || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { x: e.clientX, width: panel.current.offsetWidth, last: null };
    resizing.current = true;
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!start.current || !panel.current) return;
    // Un simple clic, ou un doigt qui tremble, ne change rien.
    if (start.current.last === null && Math.abs(e.clientX - start.current.x) < 3) return;
    start.current.last = limit(start.current.width + start.current.x - e.clientX);
    panel.current.style.setProperty("--panel-width", `${start.current.last}px`);
  };
  const onPointerEnd = () => {
    if (!start.current) return;
    if (start.current.last !== null) onChange(start.current.last);
    start.current = null;
    // La zone de l'arbre signale sa dernière taille juste après : on attend l'image suivante.
    window.setTimeout(() => (resizing.current = false), 100);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if ((e.key !== "ArrowLeft" && e.key !== "ArrowRight") || e.altKey || !panel.current) return;
    e.preventDefault();
    onChange(limit(panel.current.offsetWidth + (e.key === "ArrowLeft" ? STEP : -STEP)));
  };
  return (
    <div
      className="tree-resizer"
      role="separator"
      aria-orientation="vertical"
      aria-label={t("tree.resize")}
      title={t("tree.resizeHint")}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onDoubleClick={() => onChange(null)}
      onKeyDown={onKeyDown}
    />
  );
}
