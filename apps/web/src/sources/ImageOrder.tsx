/**
 * Ordre et place des images d'un acte : les faire glisser pour changer leur
 * ordre (ou vers une autre source de l'événement), les flèches pour avancer ou
 * reculer une image (au doigt, au clavier), « Déplacer » vers n'importe quelle
 * source, et l'avertissement quand l'ordre ne suit pas les noms des fichiers
 * d'origine (voir core/media-order.ts), avec de quoi le rétablir.
 *
 * Serveur : POST /api/media/:id/place {sourceId?, before?} et
 * POST /api/sources/:id/images/order {mediaIds}.
 */
import { useEffect, useMemo, useState, type DragEvent } from "react";
import { IconArrowsMove, IconCopyPlus, IconChevronLeft, IconChevronRight, IconAlertTriangle, IconX } from "@tabler/icons-react";
import { api } from "../api.ts";
import { errorText, t } from "../i18n.ts";
import type { SourceSummary } from "./forms.tsx";

/** Type des données glissées : l'identifiant d'une image d'acte (à distinguer des fichiers déposés). */
export const MEDIA_DRAG = "application/x-stemma84-media";

/** Place l'image dans la source donnée, avant l'image « before » (à la fin si null). */
export const placeImage = (mediaId: string, sourceId: string, before: string | null) => api("POST", `/api/media/${mediaId}/place`, { sourceId, before });

export const isMediaDrag = (e: DragEvent) => e.dataTransfer.types.includes(MEDIA_DRAG);

/** Une image glissable, dans une liste d'images d'une même source. */
export interface Slot {
  id: string;
  sourceId: string;
}

/**
 * Glisser-déposer des vignettes. `slots` : toutes les images montrées, dans
 * l'ordre, avec leur source. Renvoie les propriétés à poser sur chaque <li>
 * et l'image survolée (pour la marque d'insertion).
 */
export function useImageDrag(slots: Slot[], enabled: boolean, onChanged: () => void, onError: (message: string) => void) {
  const [dragging, setDragging] = useState<string | null>(null);
  const [target, setTarget] = useState<{ id: string; after: boolean } | null>(null);

  const drop = (slot: Slot, after: boolean, dragged: string) => {
    const same = slots.filter((s) => s.sourceId === slot.sourceId);
    const at = same.findIndex((s) => s.id === slot.id);
    const before = after ? (same[at + 1]?.id ?? null) : slot.id;
    const from = slots.find((s) => s.id === dragged);
    if (!from || dragged === slot.id || before === dragged) return;
    // Déposée là où elle est déjà : rien à faire.
    if (from.sourceId === slot.sourceId && (same[same.findIndex((s) => s.id === dragged) + 1]?.id ?? null) === before) return;
    placeImage(dragged, slot.sourceId, before).then(onChanged, (e) => onError(errorText(e)));
  };

  const props = (slot: Slot) =>
    enabled
      ? {
          draggable: true,
          onDragStart: (e: DragEvent) => {
            e.dataTransfer.setData(MEDIA_DRAG, slot.id);
            e.dataTransfer.effectAllowed = "move";
            setDragging(slot.id);
          },
          onDragEnd: () => {
            setDragging(null);
            setTarget(null);
          },
          onDragOver: (e: DragEvent) => {
            if (!isMediaDrag(e)) return;
            e.preventDefault();
            e.stopPropagation();
            const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
            const after = e.clientX > box.left + box.width / 2;
            if (target?.id !== slot.id || target.after !== after) setTarget({ id: slot.id, after });
          },
          onDrop: (e: DragEvent) => {
            if (!isMediaDrag(e)) return;
            e.preventDefault();
            e.stopPropagation();
            const dragged = e.dataTransfer.getData(MEDIA_DRAG);
            const after = target?.id === slot.id ? target.after : false;
            setTarget(null);
            setDragging(null);
            if (dragged) drop(slot, after, dragged);
          },
          className: [dragging === slot.id ? "dragging" : "", target?.id === slot.id ? (target.after ? "drop-after" : "drop-before") : ""].filter(Boolean).join(" ") || undefined,
        }
      : {};

  /** Avance (-1) ou recule (+1) une image d'un cran dans sa source. */
  const step = (slot: Slot, delta: -1 | 1) => {
    const same = slots.filter((s) => s.sourceId === slot.sourceId);
    const at = same.findIndex((s) => s.id === slot.id);
    const goal = at + delta;
    if (goal < 0 || goal >= same.length) return;
    const ids = same.map((s) => s.id);
    ids.splice(at, 1);
    ids.splice(goal, 0, slot.id);
    api("POST", `/api/sources/${slot.sourceId}/images/order`, { mediaIds: ids }).then(onChanged, (e) => onError(errorText(e)));
  };
  /** Première et dernière de sa source : pas de flèche de ce côté. */
  const edges = (slot: Slot) => {
    const same = slots.filter((s) => s.sourceId === slot.sourceId);
    return { first: same[0]?.id === slot.id, last: same[same.length - 1]?.id === slot.id };
  };
  return { props, step, edges };
}

/** Flèches et bouton Déplacer, sous une vignette. */
export function ThumbTools({
  first,
  last,
  onEarlier,
  onLater,
  onMove,
  onShare,
}: {
  first: boolean;
  last: boolean;
  onEarlier: () => void;
  onLater: () => void;
  onMove: () => void;
  /** « Rattacher aussi à un autre acte » : la même page sert à plusieurs actes. */
  onShare?: () => void;
}) {
  return (
    <span className="thumb-tools">
      <button type="button" className="icon-button" disabled={first} onClick={onEarlier} title={t("imageOrder.earlier")} aria-label={t("imageOrder.earlier")}>
        <IconChevronLeft size={14} />
      </button>
      <button type="button" className="icon-button" onClick={onMove} title={t("imageOrder.move")} aria-label={t("imageOrder.move")}>
        <IconArrowsMove size={14} />
      </button>
      {onShare && (
        <button type="button" className="icon-button" onClick={onShare} title={t("imageOrder.share")} aria-label={t("imageOrder.share")}>
          <IconCopyPlus size={14} />
        </button>
      )}
      <button type="button" className="icon-button" disabled={last} onClick={onLater} title={t("imageOrder.later")} aria-label={t("imageOrder.later")}>
        <IconChevronRight size={14} />
      </button>
    </span>
  );
}

/** « L'ordre ne suit pas les noms des fichiers » et, pour qui peut modifier, de quoi le rétablir. */
export function OrderWarning({ sourceId, expected, names, title, canEdit, onChanged }: { sourceId: string; expected: string[]; names?: string[]; title?: string; canEdit: boolean; onChanged: () => void }) {
  const [error, setError] = useState("");
  const apply = () => api("POST", `/api/sources/${sourceId}/images/order`, { mediaIds: expected }).then(onChanged, (e) => setError(errorText(e)));
  return (
    <div className="order-warning" role="status">
      <IconAlertTriangle size={16} className="age-warning" aria-hidden="true" />
      <span>
        {title ? t("imageOrder.checkOf", { title }) : t("imageOrder.check")}
        {names && names.length > 0 && <span className="hint"> {t("imageOrder.expected", { names: names.join(" → ") })}</span>}
      </span>
      {canEdit && (
        <button type="button" className="secondary small" onClick={() => void apply()}>
          {t("imageOrder.apply")}
        </button>
      )}
      {error && <span className="error">{error}</span>}
    </div>
  );
}

/**
 * Choisir la source où déplacer une image : d'abord celles proposées (les
 * autres sources de l'événement), puis une recherche sur le titre ou la cote.
 *
 * En mode « share », l'image reste où elle est et une copie est rangée dans la
 * source choisie, sous le nom de cet acte (une page de registre qui porte
 * plusieurs actes) ; les sources de la même cote sont proposées d'abord.
 */
export function MoveImage({
  mediaId,
  currentSourceId,
  suggestions = [],
  mode = "move",
  callNumber = null,
  onDone,
  onCancel,
}: {
  mediaId: string;
  currentSourceId: string;
  suggestions?: { sourceId: string; title: string }[];
  mode?: "move" | "share";
  /** Cote de la source de l'image : en mode « share », les autres sources de cette cote sont proposées. */
  callNumber?: string | null;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [sources, setSources] = useState<SourceSummary[] | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void api<SourceSummary[]>("GET", "/api/sources").then(setSources, (e) => setError(errorText(e)));
  }, []);
  const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const found = useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    if (!words.length || !sources) return [];
    return sources
      .filter((s) => s.id !== currentSourceId && words.every((w) => fold(`${s.title} ${s.callNumber ?? ""} ${(s.callNumber ?? "").replace(/\s+/g, "")}`).includes(w)))
      .slice(0, 20);
  }, [query, sources, currentSourceId]);
  const compact = (s: string | null | undefined) => (s ?? "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  const sameCall =
    mode === "share" && compact(callNumber) && sources
      ? sources.filter((s) => s.id !== currentSourceId && compact(s.callNumber) === compact(callNumber)).map((s) => ({ sourceId: s.id, title: s.title }))
      : [];
  const others = [...suggestions, ...sameCall].filter((s, i, all) => s.sourceId !== currentSourceId && all.findIndex((o) => o.sourceId === s.sourceId) === i).slice(0, 15);
  const move = async (sourceId: string) => {
    setBusy(true);
    try {
      if (mode === "share") await api("POST", `/api/sources/${sourceId}/images/reuse`, { mediaId });
      else await placeImage(mediaId, sourceId, null);
      onDone();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };
  return (
    <div className="move-image" role="dialog" aria-label={t(mode === "share" ? "imageOrder.shareTitle" : "imageOrder.moveTitle")}>
      <div className="move-image-head">
        <strong>{t(mode === "share" ? "imageOrder.shareTitle" : "imageOrder.moveTitle")}</strong>
        <button type="button" className="icon-button" onClick={onCancel} title={t("common.close")} aria-label={t("common.close")}>
          <IconX size={16} />
        </button>
      </div>
      {others.length > 0 && (
        <>
          <p className="hint">{t(mode === "share" ? "imageOrder.sameCallNumber" : "imageOrder.sameEvent")}</p>
          <ul className="source-picks">
            {others.map((s) => (
              <li key={s.sourceId}>
                <button type="button" className="link" disabled={busy} onClick={() => void move(s.sourceId)}>
                  {s.title}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("imageOrder.search")} aria-label={t("imageOrder.search")} autoFocus />
      {query.trim() && sources && found.length === 0 && <p className="hint">{t("imageOrder.none")}</p>}
      {found.length > 0 && (
        <ul className="source-picks">
          {found.map((s) => (
            <li key={s.id}>
              <button type="button" className="link" disabled={busy} onClick={() => void move(s.id)}>
                {s.title}
              </button>
              <span className="hint"> {[s.repositoryCode ?? s.repository, s.callNumber].filter(Boolean).join(", ")}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="hint">{t(mode === "share" ? "imageOrder.shareHint" : "imageOrder.moveHint")}</p>
      {error && <p className="error">{error}</p>}
    </div>
  );
}
