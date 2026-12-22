/**
 * Glisser vers la gauche sur un écran tactile (doigt ou Apple Pencil) pour faire
 * apparaître « Modifier » et « Supprimer », comme dans Mail sur iPhone.
 *
 * - Un glissement court laisse les deux boutons ouverts ; toucher ailleurs les referme.
 * - Un glissement long (plus de 60 % de la largeur) supprime directement :
 *   la suppression attend quelques secondes et peut être annulée (voir useUndoDelete).
 * - Un mouvement surtout vertical fait défiler la page comme d'habitude.
 * - Rien ne démarre près du bord gauche de l'écran, réservé au retour arrière de Safari.
 * - La souris n'est pas concernée : sur ordinateur, le crayon de la ligne suffit.
 */
import { IconPencil, IconTrash } from "@tabler/icons-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { t } from "../i18n.ts";

/** Largeur des deux boutons révélés (px). */
const ACTIONS_WIDTH = 152;
/** Zone du bord gauche laissée au geste « retour » du navigateur (px). */
const EDGE = 24;
/** Mouvement à partir duquel on décide entre glissement et défilement (px). */
const SLOP = 10;

/** Une seule ligne ouverte à la fois : ouvrir une ligne referme la précédente. */
let closeOpenRow: (() => void) | null = null;

export interface SwipeActions {
  onEdit?: () => void;
  onDelete?: () => void;
}

export function SwipeRow({
  actions,
  className = "",
  contentClassName = "",
  children,
}: {
  /** null : pas de glissement (lecteur, ou un formulaire est déjà ouvert). */
  actions: SwipeActions | null;
  className?: string;
  contentClassName?: string;
  children: ReactNode;
}) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const gesture = useRef<{ id: number; x: number; y: number; base: number; mode: "undecided" | "swipe" | "scroll" } | null>(null);
  /** Après un glissement, le « clic » que le navigateur envoie au relâcher est ignoré. */
  const swallowClick = useRef(false);
  const isOpen = offset !== 0 && !dragging;

  const close = () => setOffset(0);
  useEffect(() => {
    if (!isOpen) return;
    closeOpenRow?.();
    closeOpenRow = close;
    // Toucher ailleurs referme la ligne.
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) close();
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      if (closeOpenRow === close) closeOpenRow = null;
    };
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  // Les actions disparaissent (formulaire ouvert ailleurs…) : la ligne se referme.
  useEffect(() => {
    if (!actions) setOffset(0);
  }, [actions]);

  if (!actions || (!actions.onEdit && !actions.onDelete)) return <div className={`${className} ${contentClassName}`.trim()}>{children}</div>;

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" || !e.isPrimary) return;
    if (offset === 0 && e.clientX < EDGE) return;
    gesture.current = { id: e.pointerId, x: e.clientX, y: e.clientY, base: offset, mode: "undecided" };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (g.mode === "undecided") {
      if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return;
      g.mode = Math.abs(dx) > Math.abs(dy) * 1.5 ? "swipe" : "scroll";
      if (g.mode === "swipe") {
        setDragging(true);
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      }
    }
    if (g.mode !== "swipe") return;
    const width = root.current?.offsetWidth ?? 400;
    // Vers la gauche seulement ; un peu de résistance au-delà de la largeur.
    setOffset(Math.max(-width, Math.min(0, g.base + dx)));
  };
  const onPointerEnd = (e: React.PointerEvent) => {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    gesture.current = null;
    if (g.mode !== "swipe") return;
    swallowClick.current = true;
    setDragging(false);
    const width = root.current?.offsetWidth ?? 400;
    if (actions.onDelete && offset < -width * 0.6) {
      setOffset(0);
      actions.onDelete();
    } else if (offset < -ACTIONS_WIDTH / 2) setOffset(-ACTIONS_WIDTH);
    else setOffset(0);
  };
  const run = (action?: () => void) => () => {
    close();
    action?.();
  };

  const revealed = offset !== 0;
  return (
    <div
      ref={root}
      className={`swipe ${className}${revealed ? " swiped" : ""}`.trim()}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onClickCapture={(e) => {
        if (swallowClick.current) {
          swallowClick.current = false;
          e.preventDefault();
          e.stopPropagation();
        } else if (isOpen && !(e.target as HTMLElement).closest(".swipe-actions")) {
          // Ligne ouverte : toucher son contenu la referme sans rien déclencher.
          e.preventDefault();
          e.stopPropagation();
          close();
        }
      }}
    >
      {revealed && (
        <div className="swipe-actions">
          {actions.onEdit && (
            <button type="button" className="swipe-edit" onClick={run(actions.onEdit)}>
              <IconPencil size={18} aria-hidden="true" />
              {t("edit.edit")}
            </button>
          )}
          {actions.onDelete && (
            <button type="button" className="swipe-delete" onClick={run(actions.onDelete)}>
              <IconTrash size={18} aria-hidden="true" />
              {t("edit.delete")}
            </button>
          )}
        </div>
      )}
      <div className={`swipe-content ${contentClassName}${dragging ? " dragging" : ""}`.trim()} style={revealed ? { transform: `translateX(${offset}px)` } : undefined}>
        {children}
      </div>
    </div>
  );
}
