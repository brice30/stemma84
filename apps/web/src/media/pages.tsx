/**
 * Passer d'une image à l'autre, partout de la même façon : flèches transparentes
 * posées sur l'image, glissement (doigt ou souris) et bande de vignettes.
 *
 * Le glissement déplace directement les éléments `.slide` du cadre (attribut
 * `data-slide` et variable `--slide`, voir styles.css), sans redessiner l'écran à
 * chaque mouvement. L'image voisine est déjà dans le cadre, hors de vue : elle est
 * donc chargée à l'avance.
 */
import { useEffect, useRef, type MouseEvent, type PointerEvent, type RefObject } from "react";
import { flushSync } from "react-dom";
import { IconChevronLeft, IconChevronRight, IconFile } from "@tabler/icons-react";
import { t } from "../i18n.ts";
import { swipeOffset, swipeStep } from "./swipe.ts";

/** Durée du passage d'une page à l'autre ; la même est dans styles.css. */
const TURN_MS = 200;

interface Options {
  /** Faux quand le geste sert à autre chose : image agrandie, annotation. */
  enabled: boolean;
  previous: boolean;
  next: boolean;
  onStep: (step: -1 | 1) => void;
}

/** `beside` : la place d'une image voisine dans le cadre. */
export const slideClass = (side: number) => (side === 0 ? "slide" : `slide beside ${side < 0 ? "before" : "after"}`);

export function usePageSwipe(box: RefObject<HTMLElement | null>, options: Options) {
  const latest = useRef(options);
  latest.current = options;
  const gesture = useRef<{ id: number; x: number; y: number; at: number; swiping: boolean } | null>(null);
  const settling = useRef<{ timer: ReturnType<typeof setTimeout>; step: -1 | 0 | 1 } | null>(null);
  /** Le clic qui suit un glissement n'en est pas un. */
  const swiped = useRef(false);
  useEffect(() => () => clearTimeout(settling.current?.timer), []);

  /** Termine le passage en cours : la nouvelle page prend sa place dans la même image d'écran. */
  const finish = () => {
    const now = settling.current;
    if (!now) return;
    clearTimeout(now.timer);
    settling.current = null;
    const el = box.current;
    if (now.step) flushSync(() => latest.current.onStep(now.step as -1 | 1));
    if (el) {
      delete el.dataset.slide;
      el.style.removeProperty("--slide");
    }
  };
  const settle = (step: -1 | 0 | 1) => {
    const el = box.current;
    if (!el) return;
    settling.current = { step, timer: setTimeout(finish, TURN_MS) };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return finish();
    el.dataset.slide = "settle";
    el.style.setProperty("--slide", `${-step * el.clientWidth}px`);
  };
  const cancel = () => {
    if (gesture.current?.swiping) settle(0);
    gesture.current = null;
  };
  /** Page suivante (1) ou précédente (-1) par une flèche ou le clavier. */
  const turn = (step: -1 | 1) => {
    finish();
    gesture.current = null;
    const { enabled, previous, next, onStep } = latest.current;
    if (!(step > 0 ? next : previous)) return;
    const el = box.current;
    if (!enabled || !el) return onStep(step);
    el.dataset.slide = "settle";
    el.style.setProperty("--slide", "0px");
    void el.offsetWidth; // Le navigateur prend note du départ, sinon rien ne glisse.
    settle(step);
  };

  const down = (e: PointerEvent) => {
    swiped.current = false;
    if (e.button !== 0 || gesture.current || (e.target as Element).closest("button, a")) return;
    finish();
    if (!latest.current.enabled || (!latest.current.previous && !latest.current.next)) return;
    gesture.current = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, swiping: false };
  };
  const move = (e: PointerEvent) => {
    const g = gesture.current;
    const el = box.current;
    if (!g || g.id !== e.pointerId || !el) return;
    // Bouton relâché hors du cadre : le geste est fini depuis longtemps.
    if (e.pointerType === "mouse" && e.buttons === 0) return cancel();
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (!g.swiping) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
      if (Math.abs(dx) < Math.abs(dy) * 1.2) return void (gesture.current = null);
      g.swiping = true;
      swiped.current = true;
      el.setPointerCapture(e.pointerId);
      el.dataset.slide = "drag";
    }
    el.style.setProperty("--slide", `${swipeOffset(dx, latest.current)}px`);
  };
  const up = (e: PointerEvent) => {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    gesture.current = null;
    if (g.swiping) settle(swipeStep(e.clientX - g.x, e.timeStamp - g.at, box.current?.clientWidth ?? 1, latest.current));
  };
  const clickCapture = (e: MouseEvent) => {
    if (!swiped.current) return;
    swiped.current = false;
    e.stopPropagation();
  };
  return { down, move, up, cancel, turn, clickCapture };
}

/** Les flèches posées sur l'image ; celle qui ne mène nulle part n'est pas montrée. */
export function PageArrows({ previous, next, onTurn }: { previous: boolean; next: boolean; onTurn: (step: -1 | 1) => void }) {
  return (
    <>
      {previous && (
        <button type="button" className="page-arrow prev" onClick={(e) => (e.stopPropagation(), onTurn(-1))} title={t("sourceImages.previous")} aria-label={t("sourceImages.previous")}>
          <IconChevronLeft size={28} />
        </button>
      )}
      {next && (
        <button type="button" className="page-arrow next" onClick={(e) => (e.stopPropagation(), onTurn(1))} title={t("sourceImages.next")} aria-label={t("sourceImages.next")}>
          <IconChevronRight size={28} />
        </button>
      )}
    </>
  );
}

/** Les vignettes sous l'image, celle qu'on regarde encadrée ; null : un fichier sans aperçu (PDF). */
export function PageStrip({ thumbs, index, onOpen }: { thumbs: (string | null)[]; index: number; onOpen: (index: number) => void }) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = list.current;
    const shown = el?.children[index] as HTMLElement | undefined;
    if (el && shown) el.scrollLeft = shown.offsetLeft - (el.clientWidth - shown.offsetWidth) / 2;
  }, [index]);
  return (
    <div ref={list} className="page-strip" role="group" aria-label={t("pages.strip")}>
      {thumbs.map((url, i) => (
        <button key={i} type="button" aria-current={i === index} onClick={() => onOpen(i)} title={t("sourceImages.position", { n: i + 1, total: thumbs.length })} aria-label={t("sourceImages.position", { n: i + 1, total: thumbs.length })}>
          {url ? <img src={url} alt="" loading="lazy" draggable={false} /> : <IconFile size={24} color="#fff" />}
        </button>
      ))}
    </div>
  );
}

const STRIP_KEY = "stemma84.pageStrip";
/** Bande de vignettes montrée ou masquée : retenu sur l'appareil. */
export const readStrip = () => {
  try {
    return localStorage.getItem(STRIP_KEY) !== "0";
  } catch {
    return true;
  }
};
export const saveStrip = (shown: boolean) => {
  try {
    localStorage.setItem(STRIP_KEY, shown ? "1" : "0");
  } catch {
    // Stockage plein ou fermé : le choix vaut pour cette fois.
  }
};
