/**
 * L'image de l'acte, à côté de la page de saisie : elle s'agrandit à la molette, à
 * deux doigts ou par les boutons, et se déplace en la faisant glisser. Entière, la
 * faire glisser passe à la page voisine, comme les flèches posées dessus. Son bord se
 * tire pour partager l'écran autrement (la largeur est retenue sur l'appareil).
 */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { IconDownload, IconExternalLink, IconFile, IconPhotoOff, IconZoomIn, IconZoomOut } from "@tabler/icons-react";
import { t } from "../i18n.ts";
import { PageArrows, slideClass, usePageSwipe } from "../media/pages.tsx";
import { opensAsFile } from "../sources/SourceImages.tsx";
import { keepInside, pinch, WHOLE, zoomAt, type Point, type ZoomView } from "./zoom.ts";

export interface PaneImage {
  id: string;
  url: string;
  fileName: string;
  mimeType: string;
  /** Page annoncée, dont l'image n'est pas encore là : `children` prend sa place. */
  missing?: boolean;
}

/** Même condition que styles.css : l'image au-dessus de la page, et non à côté. */
const STACKED = "(max-width: 900px), (orientation: portrait)";

export function ImagePane({ images, index, onIndex, caption, onRemove, tools, children }: { images: PaneImage[]; index: number; onIndex: (i: number) => void; caption?: string; /** Une image pas encore rangée : on peut en prendre une autre. */ onRemove?: () => void; /** Autres boutons de la barre. */ tools?: ReactNode; children?: ReactNode }) {
  const [view, setView] = useState<ZoomView>(WHOLE);
  const frame = useRef<HTMLDivElement>(null);
  const fingers = useRef(new Map<number, Point>());
  const shown = images[index];
  const image = shown?.missing ? undefined : shown;
  useEffect(() => setView(WHOLE), [image?.url]);
  const [previous, next] = [index > 0, index < images.length - 1];
  const swipe = usePageSwipe(frame, { enabled: view.scale === 1 && Boolean(image), previous, next, onStep: (step) => onIndex(index + step) });

  const change = (next: (v: ZoomView) => ZoomView) =>
    setView((v) => {
      const box = frame.current;
      return box ? keepInside(next(v), { width: box.clientWidth, height: box.clientHeight }) : v;
    });
  /** Un point de l'écran, compté depuis le centre du cadre. */
  const fromCenter = (x: number, y: number): Point => {
    const r = frame.current!.getBoundingClientRect();
    return { x: x - r.left - r.width / 2, y: y - r.top - r.height / 2 };
  };

  // La molette agrandit sans faire défiler la page : React ne permet pas de l'arrêter.
  useEffect(() => {
    const box = frame.current;
    if (!box) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      change((v) => zoomAt(v, Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015)), fromCenter(e.clientX, e.clientY)));
    };
    box.addEventListener("wheel", wheel, { passive: false });
    return () => box.removeEventListener("wheel", wheel);
  }, [image?.url]);

  const down = (e: PointerEvent) => {
    if (fingers.current.size >= 2) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    fingers.current.set(e.pointerId, fromCenter(e.clientX, e.clientY));
    if (fingers.current.size === 1) swipe.down(e);
    else swipe.cancel();
  };
  const move = (e: PointerEvent) => {
    swipe.move(e);
    const before = fingers.current.get(e.pointerId);
    if (!before) return;
    const from = [...fingers.current.values()];
    const now = fromCenter(e.clientX, e.clientY);
    fingers.current.set(e.pointerId, now);
    const to = [...fingers.current.values()];
    if (to.length === 2) change((v) => pinch(v, [from[0]!, from[1]!], [to[0]!, to[1]!]));
    else change((v) => (v.scale === 1 ? v : { ...v, x: v.x + now.x - before.x, y: v.y + now.y - before.y }));
  };
  const up = (e: PointerEvent) => {
    fingers.current.delete(e.pointerId);
    if (e.type === "pointercancel") swipe.cancel();
    else swipe.up(e);
  };
  const keys = (e: KeyboardEvent) => {
    if (view.scale === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      e.preventDefault();
      swipe.turn(e.key === "ArrowLeft" ? -1 : 1);
      return;
    }
    const step = 60;
    const moves: Record<string, (v: ZoomView) => ZoomView> = {
      "+": (v) => zoomAt(v, 1.4),
      "=": (v) => zoomAt(v, 1.4),
      "-": (v) => zoomAt(v, 1 / 1.4),
      "0": () => WHOLE,
      ArrowLeft: (v) => ({ ...v, x: v.x + step }),
      ArrowRight: (v) => ({ ...v, x: v.x - step }),
      ArrowUp: (v) => ({ ...v, y: v.y + step }),
      ArrowDown: (v) => ({ ...v, y: v.y - step }),
    };
    const next = moves[e.key];
    if (!next || e.ctrlKey || e.metaKey || e.altKey || (view.scale === 1 && e.key.startsWith("Arrow"))) return;
    e.preventDefault();
    change(next);
  };

  const asFile = image && opensAsFile(image.mimeType);
  return (
    <div className="act-image">
      {(image || images.length > 1) && (
        <div className="act-image-bar">
          {images.length > 1 && (
            <span className="hint">
              {index + 1}/{images.length}
            </span>
          )}
          {image && !asFile && (
            <>
              <button type="button" className="icon-button" disabled={view.scale === 1} onClick={() => change((v) => zoomAt(v, 1 / 1.4))} title={t("sourceImages.zoomOut")} aria-label={t("sourceImages.zoomOut")}>
                <IconZoomOut size={18} />
              </button>
              <button type="button" className="link act-zoom" onClick={() => setView(WHOLE)} title={t("sourceImages.fit")}>
                {view.scale === 1 ? t("sourceImages.fitShort") : `× ${view.scale.toFixed(1)}`}
              </button>
              <button type="button" className="icon-button" onClick={() => change((v) => zoomAt(v, 1.4))} title={t("sourceImages.zoomIn")} aria-label={t("sourceImages.zoomIn")}>
                <IconZoomIn size={18} />
              </button>
            </>
          )}
          {onRemove && (
            <button type="button" className="link act-image-other" onClick={onRemove}>
              <IconPhotoOff size={16} aria-hidden="true" /> {t(image ? "actEntry.otherImage" : "actEntry.removePage")}
            </button>
          )}
          {tools}
          {image && (
            <>
          <a className="icon-button act-image-save" href={image.url} download={image.fileName} title={t("actEntry.saveImage")} aria-label={t("actEntry.saveImage")}>
            <IconDownload size={18} />
          </a>
          <a className="icon-button act-image-open" href={image.url} target="_blank" rel="noopener" title={t("sourceImages.newTab")} aria-label={t("sourceImages.newTab")}>
            <IconExternalLink size={18} />
          </a>
            </>
          )}
        </div>
      )}
      {image && caption && <p className="hint act-image-caption">{caption}</p>}
      <div className="page-frame">
        {image && !asFile ? (
          <div
            ref={frame}
            className={`act-image-frame${view.scale > 1 ? " zoomed" : ""}`}
            tabIndex={0}
            role="group"
            aria-label={t("actEntry.image")}
            title={t("actEntry.imageHint")}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            onDoubleClick={(e) => (view.scale > 1 ? setView(WHOLE) : change((v) => zoomAt(v, 2.5, fromCenter(e.clientX, e.clientY))))}
            onKeyDown={keys}
          >
            {[-1, 0, 1].map((side) => {
              const page = images[index + side];
              if (!page || page.missing || opensAsFile(page.mimeType)) return null;
              const here = side === 0;
              return (
                <img
                  key={index + side}
                  className={slideClass(side)}
                  src={page.url}
                  alt={here ? t("actEntry.imageAlt", { name: page.fileName }) : ""}
                  aria-hidden={!here}
                  draggable={false}
                  style={here && view.scale > 1 ? { transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` } : undefined}
                />
              );
            })}
          </div>
        ) : (
          <div className={`act-image-frame act-image-none${images.length > 1 ? " with-arrows" : ""}`}>
            {image ? (
              <>
                <IconFile size={40} aria-hidden="true" />
                <p>{t("actEntry.asFile")}</p>
                <a className="secondary button" href={image.url} target="_blank" rel="noopener">
                  <IconExternalLink size={16} /> {t("sourceImages.newTab")}
                </a>
              </>
            ) : (
              children
            )}
          </div>
        )}
        <PageArrows previous={previous} next={next} onTurn={swipe.turn} />
      </div>
      <Divider />
    </div>
  );
}

// ---------------------------------------------------------------- Le partage

const SHARE_KEY = "stemma84.actShare";
const DEFAULTS = { side: 50, stacked: 42 };
type Shares = typeof DEFAULTS;
const readShares = (): Shares => {
  try {
    return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(SHARE_KEY) ?? "{}") as Partial<Shares>) };
  } catch {
    return DEFAULTS;
  }
};

/** Le bord de l'image : à tirer, ou aux flèches du clavier. */
function Divider() {
  const [shares, setShares] = useState(readShares);
  const bar = useRef<HTMLDivElement>(null);
  const [stacked, setStacked] = useState(() => matchMedia(STACKED).matches);
  useEffect(() => {
    const query = matchMedia(STACKED);
    const changed = () => setStacked(query.matches);
    query.addEventListener("change", changed);
    return () => query.removeEventListener("change", changed);
  }, []);
  const side = stacked ? "stacked" : "side";
  useEffect(() => {
    const body = bar.current?.closest<HTMLElement>(".act-body");
    body?.style.setProperty("--act-side", `${shares.side}%`);
    body?.style.setProperty("--act-stacked", `${shares.stacked}dvh`);
  }, [shares]);
  const set = (value: number, keep: boolean) => {
    const next = { ...shares, [side]: Math.round(Math.min(stacked ? 65 : 70, Math.max(20, value)) * 10) / 10 };
    setShares(next);
    if (keep)
      try {
        localStorage.setItem(SHARE_KEY, JSON.stringify(next));
      } catch {
        // Stockage plein ou fermé : le partage vaut pour cette fois.
      }
  };
  const at = (e: PointerEvent): number => {
    const pane = bar.current!.parentElement!.getBoundingClientRect();
    const body = bar.current!.closest(".act-body")!.getBoundingClientRect();
    return stacked ? ((e.clientY - pane.top) / innerHeight) * 100 : ((e.clientX - body.left) / body.width) * 100;
  };
  return (
    <div
      ref={bar}
      className="act-divider"
      role="separator"
      tabIndex={0}
      aria-orientation={stacked ? "horizontal" : "vertical"}
      aria-valuenow={Math.round(shares[side])}
      aria-valuemin={20}
      aria-valuemax={stacked ? 65 : 70}
      aria-label={t("actEntry.divider")}
      title={t("actEntry.divider")}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && set(at(e), false)}
      onPointerUp={(e) => set(at(e), true)}
      onDoubleClick={() => set(DEFAULTS[side], true)}
      onKeyDown={(e) => {
        const step = { ArrowLeft: -3, ArrowUp: -3, ArrowRight: 3, ArrowDown: 3 }[e.key];
        if (step === undefined) return;
        e.preventDefault();
        set(shares[side] + step, true);
      }}
    />
  );
}
