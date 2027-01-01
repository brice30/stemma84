/**
 * Images d'un acte dans la fiche d'une source : vignettes, ajout (plusieurs
 * fichiers à la fois) et retrait pour le propriétaire et les éditeurs, et une
 * visionneuse plein écran qui montre l'image à côté de la transcription, et
 * où l'on tape la transcription en regardant l'image (Viewer).
 * Les PDF et les TIFF (que la plupart des navigateurs n'affichent pas)
 * s'ouvrent dans un nouvel onglet ; un TIFF ou un BMP ajouté fait afficher un
 * conseil de conversion en JPEG.
 */
import { apiUrl } from "../treeBase.ts";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { MAX_ZOOM, nextZoom, type Point } from "../acts/zoom.ts";
import { actOpener } from "../acts/opener.ts";
import { IconCheck, IconEye, IconEyeOff, IconForms, IconFile, IconFileTypePdf, IconPhotoPlus, IconScribble, IconTrash, IconWriting, IconX, IconZoomIn, IconZoomOut, IconCopyPlus, IconFiles, IconFolderOpen, IconLibraryPhoto } from "@tabler/icons-react";
import { MediaPicker } from "../media/MediaPicker.tsx";
import { ImportPicker } from "../media/ImportPicker.tsx";
import { PageArrows, PageStrip, readStrip, saveStrip, slideClass, usePageSwipe } from "../media/pages.tsx";
import { useImportFiles, useImportSuggestions } from "../media/importFiles.ts";
import { useImageRemoval } from "../media/DeleteMedia.tsx";
import { useFileDrop } from "./fileDrop.ts";
import { AnnotationLayer, AnnotationTools, useAnnotations, type Color, type Tool } from "./Annotations.tsx";
import { api } from "../api.ts";
import { errorText, t } from "../i18n.ts";
import { MoveImage, OrderWarning, ThumbTools, useImageDrag } from "./ImageOrder.tsx";

/** Taille maximale acceptée par le serveur pour l'image d'un acte (30 Mo). */
export const MAX_BYTES = 30 * 1024 * 1024;

export interface SourceImage {
  id: string;
  fileName: string;
  originalName: string | null;
  mimeType: string;
  view: string | null;
  /** Source de l'image, quand la visionneuse en montre plusieurs à la suite. */
  sourceId?: string;
  /** Les autres actes de la même page (le même fichier rangé dans d'autres sources). */
  otherActs?: { sourceId: string; title: string }[];
}

/** Une page déjà dans l'arbre, rangée pour un autre acte de la même cote et de la même vue. */
export interface PageSuggestion {
  mediaId: string;
  fileName: string;
  view: string | null;
  sourceId: string;
  title: string;
}

export const fileUrl = (id: string) => apiUrl(`/api/media/${id}/file`);
/** Petite copie de l'image, pour les vignettes ; l'original ne sert qu'à l'ouvrir en grand. */
export const thumbUrl = (id: string) => apiUrl(`/api/media/${id}/thumb`);
const isPdf = (image: SourceImage) => image.mimeType === "application/pdf";

/** PDF ou TIFF : ouvert comme un fichier, pas d'aperçu ni de visionneuse. */
export const opensAsFile = (mimeType: string) => mimeType === "application/pdf" || mimeType === "image/tiff";

/** Formats que le serveur accepte pour l'image d'un acte (sélecteur de fichiers). */
export const ACCEPTED_TYPES = "image/jpeg,image/png,image/webp,image/tiff,image/bmp,application/pdf,.tif,.tiff,.bmp";

/** Ce que le serveur a fait des fichiers envoyés : un TIFF ou un BMP est rangé en JPEG (une image par page). */
export function formatNotices(sent: { name: string; notice?: string }[]): string {
  const names = (notice: string) => sent.filter((s) => s.notice === notice).map((s) => s.name);
  const converted = names("converted");
  const pages = names("converted_pages");
  return [
    converted.length ? t("sourceImages.convertedNotice", { files: converted.join(", ") }) : "",
    pages.length ? t("sourceImages.convertedPagesNotice", { files: pages.join(", ") }) : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/** Lit un fichier choisi en « data URL » (base64), comme le serveur l'attend. */
export const readAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

export function SourceImages({
  sourceId,
  title,
  images,
  imageOrder = null,
  transcription,
  canEdit,
  onChanged,
  pageSuggestions = [],
  callNumber = null,
  view = null,
  url = null,
  date = null,
  department = null,
  census = false,
  onOpenSource,
}: {
  sourceId: string;
  title: string;
  images: SourceImage[];
  /** Pages déjà dans l'arbre pour la même cote et la même vue, à reprendre pour cet acte. */
  pageSuggestions?: PageSuggestion[];
  callNumber?: string | null;
  /** Avec la cote et le titre, de quoi reconnaître le fichier de l'acte dans le dossier d'import. */
  view?: string | null;
  url?: string | null;
  date?: string | null;
  /** Département du dépôt d'archives. */
  department?: string | null;
  census?: boolean;
  /** Ouvre un autre acte de la même page. */
  onOpenSource?: (id: string) => void;
  /** Ordre attendu d'après les noms des fichiers, quand il diffère de l'ordre actuel. */
  imageOrder?: string[] | null;
  transcription: string | null;
  canEdit: boolean;
  onChanged: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  const [moving, setMoving] = useState<{ id: string; mode: "move" | "share" } | null>(null);
  const [reusing, setReusing] = useState("");
  const [picking, setPicking] = useState(false);
  const [importing, setImporting] = useState(false);
  const importFiles = useImportFiles(canEdit, importing);
  const importSuggestions = useImportSuggestions(importFiles, { url, callNumber, view, date, people: title, department, census });
  /** Range ici un fichier du dossier d'import ; il quitte ce dossier. */
  const attach = async (file: string) => {
    setReusing(file);
    removal.clear();
    setError("");
    setNotice("");
    try {
      const answer = await api<{ notice?: string; importFileKept?: boolean }>("POST", "/api/media/import/attach", { file, sourceId });
      setImporting(false);
      setNotice([formatNotices([{ name: file, notice: answer.notice }]), answer.importFileKept ? t("importPicker.kept") : ""].filter(Boolean).join("\n"));
      onChanged();
    } catch (e) {
      setError(errorText(e));
    }
    setReusing("");
  };
  const removal = useImageRemoval(onChanged);
  const reuse = async (mediaId: string) => {
    setReusing(mediaId);
    removal.clear();
    setError("");
    try {
      await api("POST", `/api/sources/${sourceId}/images/reuse`, { mediaId });
      setPicking(false);
      onChanged();
    } catch (e) {
      setError(errorText(e));
    }
    setReusing("");
  };
  const pictures = images.filter((i) => !opensAsFile(i.mimeType));
  const drag = useImageDrag(
    images.map((i) => ({ id: i.id, sourceId })),
    canEdit && images.length > 1,
    onChanged,
    setError,
  );

  const fileDrop = useFileDrop(canEdit && !busy, (files) => void send(files));

  if (!canEdit && images.length === 0) return null;
  const nameOf = (id: string) => {
    const image = images.find((i) => i.id === id);
    return image?.originalName || image?.fileName || "";
  };

  const send = async (files: FileList | File[] | null) => {
    if (!files || files.length === 0) return;
    setError("");
    setNotice("");
    removal.clear();
    const errors: string[] = [];
    const sent: { name: string; notice?: string }[] = [];
    const list = [...files];
    for (const [n, file] of list.entries()) {
      setBusy(t("sourceImages.sending", { n: n + 1, total: list.length }));
      try {
        if (file.size > MAX_BYTES) throw new Error("too_large");
        const answer = await api<{ notice?: string }>("POST", `/api/sources/${sourceId}/images`, { data: await readAsDataUrl(file), fileName: file.name });
        sent.push({ name: file.name, notice: answer?.notice });
      } catch (e) {
        errors.push(`${file.name} : ${e instanceof Error && e.message === "too_large" ? t("error.too_large") : errorText(e)}`);
      }
    }
    setBusy("");
    if (input.current) input.current.value = "";
    setError(errors.join("\n"));
    setNotice(formatNotices(sent));
    onChanged();
  };

  return (
    <section className={`record-section file-drop${fileDrop.over ? " drop-over" : ""}`} {...fileDrop.props}>
      <h2>{t("sourceImages.title")}</h2>
      {images.length === 0 && <p className="hint">{t("sourceImages.none")}</p>}
      {canEdit && <p className="hint">{t("sourceImages.dropHint")}</p>}
      {imageOrder && <OrderWarning sourceId={sourceId} expected={imageOrder} names={imageOrder.map(nameOf)} canEdit={canEdit} onChanged={onChanged} />}
      <ul className="source-images">
        {images.map((image) => (
          <li key={image.id} {...drag.props({ id: image.id, sourceId })}>
            {opensAsFile(image.mimeType) ? (
              <a className="source-thumb pdf" href={fileUrl(image.id)} target="_blank" rel="noopener" title={t(isPdf(image) ? "sourceImages.openPdf" : "sourceImages.openFile")}>
                {isPdf(image) ? <IconFileTypePdf size={32} /> : <IconFile size={32} />}
                <span>{image.fileName}</span>
              </a>
            ) : (
              <button type="button" className="source-thumb" onClick={() => setOpen(pictures.indexOf(image))} title={t("sourceImages.open")}>
                <img src={thumbUrl(image.id)} alt={t("sourceImages.alt", { title, n: pictures.indexOf(image) + 1 })} loading="lazy" />
              </button>
            )}
            {canEdit && (
              <button type="button" className="icon-button thumb-remove" onClick={() => removal.ask({ id: image.id, sourceId, name: image.originalName || image.fileName })} title={t("sourceImages.remove")} aria-label={t("sourceImages.remove")}>
                <IconTrash size={14} />
              </button>
            )}
            {canEdit && (
              <ThumbTools
                {...drag.edges({ id: image.id, sourceId })}
                onEarlier={() => drag.step({ id: image.id, sourceId }, -1)}
                onLater={() => drag.step({ id: image.id, sourceId }, 1)}
                onMove={() => setMoving({ id: image.id, mode: "move" })}
                onShare={() => setMoving({ id: image.id, mode: "share" })}
              />
            )}
            {image.otherActs && image.otherActs.length > 0 && (
              <p className="page-acts" title={t("sourceImages.samePageHint")}>
                <IconFiles size={13} aria-hidden="true" /> {t("sourceImages.samePage")}{" "}
                {image.otherActs.map((a, i) => (
                  <span key={a.sourceId}>
                    {i > 0 && ", "}
                    {onOpenSource ? (
                      <button type="button" className="link" onClick={() => onOpenSource(a.sourceId)}>
                        {a.title}
                      </button>
                    ) : (
                      a.title
                    )}
                  </span>
                ))}
              </p>
            )}
          </li>
        ))}
      </ul>
      {canEdit && images.length > 1 && <p className="hint">{t("imageOrder.dragHint")}</p>}
      {canEdit && pageSuggestions.length > 0 && (
        <div className="page-suggestions">
          <p className="hint">{t("sourceImages.suggestions")}</p>
          <ul className="source-images">
            {pageSuggestions.map((p) => (
              <li key={p.mediaId}>
                <span className="source-thumb">
                  <img src={thumbUrl(p.mediaId)} alt={p.fileName} loading="lazy" />
                </span>
                <p className="page-acts">
                  {onOpenSource ? (
                    <button type="button" className="link" onClick={() => onOpenSource(p.sourceId)}>
                      {p.title}
                    </button>
                  ) : (
                    p.title
                  )}
                  {p.view && <span className="hint"> · {t("sourceImages.viewShort", { view: p.view })}</span>}
                </p>
                <button type="button" className="secondary small" disabled={reusing !== ""} onClick={() => void reuse(p.mediaId)}>
                  <IconCopyPlus size={14} /> {t("sourceImages.reuse")}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {removal.view}
      {moving && (
        <MoveImage
          mediaId={moving.id}
          mode={moving.mode}
          callNumber={callNumber}
          currentSourceId={sourceId}
          onDone={() => {
            setMoving(null);
            onChanged();
          }}
          onCancel={() => setMoving(null)}
        />
      )}
      {canEdit && (
        <p>
          <input ref={input} type="file" multiple accept={ACCEPTED_TYPES} hidden onChange={(e) => void send(e.target.files)} />
          <button type="button" className="secondary" onClick={() => input.current?.click()} disabled={Boolean(busy)}>
            <IconPhotoPlus size={16} /> {busy || t("sourceImages.add")}
          </button>{" "}
          <button type="button" className="secondary" onClick={() => setPicking((v) => !v)} disabled={Boolean(busy)} title={t("picker.openHint")}>
            <IconLibraryPhoto size={16} /> {t("picker.open")}
          </button>{" "}
          {importFiles.length > 0 && (
            <button type="button" className="secondary" onClick={() => setImporting((v) => !v)} disabled={Boolean(busy)} aria-expanded={importing}>
              <IconFolderOpen size={16} /> {t("importPicker.open", { count: importFiles.length })}
            </button>
          )}
          <span className="hint add-hint">{t("sourceImages.addHint")}</span>
        </p>
      )}
      {picking && <MediaPicker excludeSourceId={sourceId} busy={reusing !== ""} onPick={(id) => void reuse(id)} onCancel={() => setPicking(false)} />}
      {importing && <ImportPicker files={importFiles} suggestions={importSuggestions} busy={reusing !== ""} hint={t("importPicker.hint")} onPick={(file) => void attach(file)} onCancel={() => setImporting(false)} />}
      {error && <p className="error pre">{error}</p>}
      {notice && <p className="notice pre">{notice}</p>}
      {open !== null && pictures[open] && (
        <Viewer
          images={pictures}
          index={open}
          title={title}
          transcription={transcription}
          onIndex={setOpen}
          onClose={() => setOpen(null)}
          sourceId={sourceId}
          editable={canEdit}
          onSaved={onChanged}
        />
      )}
    </section>
  );
}

/** Un clic sur − ou + ; la molette va plus doucement encore. */
const ZOOM_STEP = 1.2;
/** Signes à insérer d'un clic pendant la transcription (conventions de paléographie). */
const MARKS = ["[illisible]", "[?]", "[sic]", "[…]"];

/**
 * Visionneuse plein écran : l'image (entière, ou zoomée et déplaçable à la souris)
 * et la transcription à côté. En mode « transcrire », le texte se tape à côté de
 * l'image, qui reste zoomable et déplaçable pendant la frappe ; Ctrl+S ou le
 * bouton enregistre, et rien n'est perdu en fermant sans enregistrer : on le demande.
 *
 * « Annoter » pose un calque de dessin sur l'image (stylo, surligneur, gomme ;
 * voir Annotations.tsx) ; les traits se montrent ensuite à tous, et peuvent être masqués.
 *
 * On passe d'une page à l'autre par les flèches posées sur l'image, en la faisant
 * glisser, au clavier ou par les vignettes (media/pages.tsx). Une image agrandie se
 * déplace sous le doigt au lieu de changer de page ; deux doigts l'agrandissent.
 */
export function Viewer({
  images,
  index,
  title,
  transcription,
  onIndex,
  onClose,
  sourceId,
  editable = false,
  startEditing = false,
  onSaved,
  filter,
}: {
  images: SourceImage[];
  index: number;
  title: string;
  transcription: string | null;
  onIndex: (i: number) => void;
  onClose: () => void;
  sourceId?: string;
  editable?: boolean;
  startEditing?: boolean;
  onSaved?: (text: string) => void;
  /** Choix des images montrées (par type d'acte), dans la barre. */
  filter?: { value: string; label: string; options: { value: string; label: string }[]; onChange: (value: string) => void };
}) {
  /** En part de la taille réelle de l'image ; null : l'image entière à l'écran. */
  const [zoom, setZoom] = useState<number | null>(null);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [editing, setEditing] = useState(startEditing && editable);
  const [saved, setSaved] = useState(transcription ?? "");
  const [draft, setDraft] = useState(transcription ?? "");
  const [status, setStatus] = useState<"" | "saving" | "saved" | "error">("");
  const closeButton = useRef<HTMLButtonElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLImageElement>(null);
  const image = images[index];
  /** L'image si elle s'affiche ici ; un PDF ou un TIFF s'ouvre dans un onglet. */
  const shownImage = image && !opensAsFile(image.mimeType) ? image : undefined;
  const [annotating, setAnnotating] = useState(false);
  const [showMarks, setShowMarks] = useState(true);
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState<Color>("red");
  const marks = useAnnotations(shownImage ? shownImage.id : null, editable);
  /** Place de l'image affichée dans la boîte qui défile : le calque d'annotations s'y pose. */
  const [rect, setRect] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  useEffect(() => {
    const img = picture.current;
    if (!img) return;
    const measure = () => setRect({ left: img.offsetLeft, top: img.offsetTop, width: img.offsetWidth, height: img.offsetHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(img);
    if (box.current) observer.observe(box.current);
    return () => observer.disconnect();
  }, [index, image?.id, zoom, natural]);
  // L'image voisine est souvent déjà chargée quand elle prend la place : pas de « load » à attendre.
  useLayoutEffect(() => {
    const img = picture.current;
    setNatural(img?.complete && img.naturalWidth ? { w: img.naturalWidth, h: img.naturalHeight } : null);
  }, [index, image?.id]);
  const [strip, setStrip] = useState(readStrip);
  const dirty = draft !== saved;
  const openAct = actOpener();

  const goTo = (next: number) => {
    const target = images[next];
    if (!target || next === index) return;
    // L'image d'une autre source vient avec sa propre transcription.
    if (dirty && target.sourceId !== image?.sourceId && !confirm(t("transcribe.unsaved"))) return;
    setZoom(null);
    onIndex(next);
  };
  const [previous, next] = [index > 0, index < images.length - 1];
  const swipe = usePageSwipe(box, { enabled: zoom === null && !annotating, previous, next, onStep: (step) => goTo(index + step) });
  const turn = useRef(swipe.turn);
  turn.current = swipe.turn;
  const save = useCallback(async () => {
    if (!sourceId || !dirty) return;
    setStatus("saving");
    try {
      await api("PATCH", `/api/sources/${sourceId}`, { transcription: draft });
      setSaved(draft);
      setStatus("saved");
      onSaved?.(draft);
    } catch {
      setStatus("error");
    }
  }, [sourceId, dirty, draft, onSaved]);
  const close = useCallback(() => {
    if (dirty && !confirm(t("transcribe.unsaved"))) return;
    onClose();
  }, [dirty, onClose]);

  // À la fermeture, le clavier revient sur le bouton qui a ouvert la visionneuse.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    return () => opener?.focus();
  }, []);

  useEffect(() => {
    (editing ? area.current : closeButton.current)?.focus();
  }, [editing]);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void save();
        return;
      }
      if (e.key === "Escape") close();
      // Pendant la frappe, les flèches déplacent le curseur dans le texte, pas l'image.
      if (e.target instanceof HTMLTextAreaElement) return;
      if (annotating && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        marks.undo();
        return;
      }
      if (e.key === "ArrowLeft") turn.current(-1);
      else if (e.key === "ArrowRight") turn.current(1);
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [close, save, annotating, marks]);

  // Zoom : l'image entière, puis toute taille jusqu'à MAX_ZOOM. Le point visé (le curseur,
  // sinon le milieu de l'écran) reste en place : on le note avant, on défile après le rendu.
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const aim = useRef<{ x: number; y: number; fx: number; fy: number } | null>(null);
  /** `from` : où était le point visé, quand les doigts se sont aussi déplacés. */
  const zoomTo = (next: number | null, at?: Point, from = at) => {
    const el = box.current;
    const img = picture.current;
    if (!el || !img || next === zoomRef.current) return;
    const frame = el.getBoundingClientRect();
    const r = img.getBoundingClientRect();
    const x = at?.x ?? frame.left + el.clientWidth / 2;
    const y = at?.y ?? frame.top + el.clientHeight / 2;
    aim.current = { x, y, fx: ((from?.x ?? x) - r.left) / r.width, fy: ((from?.y ?? y) - r.top) / r.height };
    zoomRef.current = next;
    setZoom(next);
  };
  useLayoutEffect(() => {
    const el = box.current;
    const img = picture.current;
    const to = aim.current;
    aim.current = null;
    if (!el || !img || !to) return;
    const r = img.getBoundingClientRect();
    el.scrollLeft += r.left + to.fx * r.width - to.x;
    el.scrollTop += r.top + to.fy * r.height - to.y;
  }, [zoom]);
  const zoomBy = (factor: number, at?: Point, from = at) => {
    const el = box.current;
    if (!el || !natural) return;
    // Une petite image n'est pas agrandie d'office : entière, elle est à sa taille réelle.
    const fit = Math.min(1, el.clientWidth / natural.w, el.clientHeight / natural.h);
    zoomTo(nextZoom(zoomRef.current, factor, fit), at, from);
  };
  // La molette zoome doucement autour du curseur : React ne permet pas d'arrêter le défilement.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if (e.shiftKey) return;
      e.preventDefault();
      // Pincement sur un pavé tactile : annoncé avec Ctrl, par très petits pas.
      const speed = e.deltaMode === 1 ? 0.03 : e.ctrlKey && Math.abs(e.deltaY) < 50 ? 0.01 : 0.001;
      zoomBy(Math.exp(-e.deltaY * speed), { x: e.clientX, y: e.clientY });
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [image?.id, natural]); // eslint-disable-line react-hooks/exhaustive-deps

  // Glisser : déplace l'image quand elle est zoomée, change de page sinon ; deux doigts zooment.
  const fingers = useRef(new Map<number, Point>());
  const dragging = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "touch") fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.current.size > 1) {
      swipe.cancel();
      dragging.current = null;
      return;
    }
    swipe.down(e);
    if (zoom === null || !box.current) return;
    dragging.current = { x: e.clientX, y: e.clientY, left: box.current.scrollLeft, top: box.current.scrollTop };
    box.current.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (fingers.current.size > 1) {
      if (!fingers.current.has(e.pointerId)) return;
      const spread = () => {
        const [a, b] = [...fingers.current.values()] as [Point, Point];
        return { gap: Math.hypot(a.x - b.x, a.y - b.y), middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
      };
      const before = spread();
      fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const now = spread();
      zoomBy(now.gap / Math.max(1, before.gap), now.middle, before.middle);
      return;
    }
    swipe.move(e);
    const d = dragging.current;
    if (!d || !box.current) return;
    box.current.scrollLeft = d.left - (e.clientX - d.x);
    box.current.scrollTop = d.top - (e.clientY - d.y);
  };
  const onPointerUp = (e: React.PointerEvent) => {
    fingers.current.delete(e.pointerId);
    if (e.type === "pointercancel") swipe.cancel();
    else swipe.up(e);
    dragging.current = null;
  };

  const insert = (mark: string) => {
    const el = area.current;
    if (!el) return;
    const { selectionStart: a, selectionEnd: b } = el;
    const text = draft.slice(0, a) + mark + draft.slice(b);
    setDraft(text);
    requestAnimationFrame(() => {
      el.focus();
      el.selectionStart = el.selectionEnd = a + mark.length;
    });
  };

  const showText = editing || Boolean(saved);
  const size = zoom !== null && natural ? { width: natural.w * zoom, height: natural.h * zoom } : undefined;
  return (
    <div className="viewer" role="dialog" aria-modal="true" aria-label={title}>
      <div className="viewer-bar">
        <span className="viewer-title">
          {title}
          {images.length > 1 && <span className="hint"> · {t("sourceImages.position", { n: index + 1, total: images.length })}</span>}
        </span>
        {images.length > 1 && (
          <button
            type="button"
            className="icon-button"
            aria-pressed={strip}
            onClick={() => {
              setStrip(!strip);
              saveStrip(!strip);
            }}
            title={t("pages.showStrip")}
            aria-label={t("pages.showStrip")}
          >
            <IconLibraryPhoto size={18} />
          </button>
        )}
        {filter && (
          <label className="media-choice">
            {filter.label}
            <select
              value={filter.value}
              onChange={(e) => {
                if (dirty && !confirm(t("transcribe.unsaved"))) return;
                setZoom(null);
                filter.onChange(e.target.value);
              }}
            >
              {filter.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        )}
        {shownImage && (
          <>
            <button type="button" className="icon-button" onClick={() => zoomBy(1 / ZOOM_STEP)} disabled={zoom === null} title={t("sourceImages.zoomOut")} aria-label={t("sourceImages.zoomOut")}>
              <IconZoomOut size={18} />
            </button>
            <button type="button" className="link viewer-zoom" onClick={() => zoomTo(zoom === null ? 1 : null)} title={t(zoom === null ? "sourceImages.zoom" : "sourceImages.fit")}>
              {zoom === null ? t("sourceImages.fitShort") : `${Math.round(zoom * 100)} %`}
            </button>
            <button type="button" className="icon-button" onClick={() => zoomBy(ZOOM_STEP)} disabled={zoom !== null && zoom >= MAX_ZOOM} title={t("sourceImages.zoomIn")} aria-label={t("sourceImages.zoomIn")}>
              <IconZoomIn size={18} />
            </button>
            <a className="viewer-file" href={fileUrl(shownImage.id)} target="_blank" rel="noopener">
              {t("sourceImages.newTab")}
            </a>
          </>
        )}
        {shownImage && !annotating && marks.strokes.length > 0 && (
          <button type="button" className="icon-button" onClick={() => setShowMarks((v) => !v)} aria-pressed={!showMarks} title={t(showMarks ? "annotate.hide" : "annotate.show")} aria-label={t(showMarks ? "annotate.hide" : "annotate.show")}>
            {showMarks ? <IconEyeOff size={18} /> : <IconEye size={18} />}
          </button>
        )}
        {shownImage && editable && (
          <button type="button" className={annotating ? "primary" : "secondary"} aria-pressed={annotating} onClick={() => setAnnotating((v) => !v)}>
            <IconScribble size={16} /> {t(annotating ? "annotate.done" : "annotate.start")}
          </button>
        )}
        {editable && !editing && (
          <button type="button" className="secondary" onClick={() => setEditing(true)}>
            <IconWriting size={16} /> {t("transcribe.start")}
          </button>
        )}
        {editable && sourceId && openAct && (
          <button
            type="button"
            className="secondary"
            title={t("actEntry.openHint")}
            onClick={() => {
              if (dirty && !confirm(t("transcribe.unsaved"))) return;
              openAct(sourceId);
            }}
          >
            <IconForms size={16} /> {t("actEntry.open")}
          </button>
        )}
        <button ref={closeButton} type="button" className="icon-button" onClick={close} title={t("common.close")} aria-label={t("common.close")}>
          <IconX size={18} />
        </button>
      </div>
      {annotating && shownImage && (
        <AnnotationTools tool={tool} color={color} onTool={setTool} onColor={setColor} onUndo={marks.undo} canUndo={marks.canUndo} status={marks.status} />
      )}
      <div className={`viewer-body ${showText ? "with-text" : ""}${image ? "" : " text-only"}`}>
        {image && (
          <div className="page-stage">
            <div className="page-frame">
              <div
                ref={box}
                className={`viewer-image ${zoom !== null ? "zoomed" : ""}`}
                onDoubleClick={(e) => !annotating && zoomTo(zoom === null ? 1 : null, { x: e.clientX, y: e.clientY })}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
              >
                {[-1, 0, 1].map((side) => {
                  const page = images[index + side];
                  if (!page) return null;
                  const here = side === 0;
                  if (opensAsFile(page.mimeType))
                    return (
                      <div key={index + side} className={`${slideClass(side)} viewer-document`} aria-hidden={!here}>
                        {isPdf(page) ? <IconFileTypePdf size={64} /> : <IconFile size={64} />}
                        <span>{page.fileName}</span>
                        <a href={fileUrl(page.id)} target="_blank" rel="noopener" tabIndex={here ? undefined : -1}>
                          {t("sourceImages.openFile")}
                        </a>
                      </div>
                    );
                  return (
                    <img
                      key={index + side}
                      ref={here ? picture : undefined}
                      className={slideClass(side)}
                      src={fileUrl(page.id)}
                      alt={here ? t("sourceImages.alt", { title, n: index + 1 }) : ""}
                      aria-hidden={!here}
                      style={here ? size : undefined}
                      draggable={false}
                      onLoad={here ? (e) => setNatural({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight }) : undefined}
                    />
                  );
                })}
                {natural && rect && (annotating || showMarks) && (
                  <div className="slide viewer-marks">
                    <AnnotationLayer rect={rect} natural={natural} strokes={marks.strokes} drawing={annotating ? { tool, color } : null} onChange={marks.change} />
                  </div>
                )}
              </div>
              <PageArrows previous={previous} next={next} onTurn={swipe.turn} />
            </div>
            {strip && images.length > 1 && <PageStrip thumbs={images.map((i) => (opensAsFile(i.mimeType) ? null : thumbUrl(i.id)))} index={index} onOpen={goTo} />}
          </div>
        )}
        {showText && (
          <aside className="viewer-text">
            <h2>{t("source.transcription")}</h2>
            {editing ? (
              <>
                <div className="transcribe-marks" role="group" aria-label={t("transcribe.marks")}>
                  {MARKS.map((m) => (
                    <button key={m} type="button" className="chip" onClick={() => insert(m)} title={t("transcribe.insert", { mark: m })}>
                      {m}
                    </button>
                  ))}
                </div>
                <textarea
                  ref={area}
                  className="transcribe-area"
                  value={draft}
                  onChange={(e) => {
                    setDraft(e.target.value);
                    setStatus("");
                  }}
                  spellCheck={false}
                  aria-label={t("source.transcription")}
                  placeholder={t("transcribe.placeholder")}
                />
                <div className="transcribe-bar">
                  <button type="button" className="primary" onClick={() => void save()} disabled={!dirty || status === "saving"}>
                    <IconCheck size={16} /> {t("transcribe.save")}
                  </button>
                  <span className={`hint${status === "error" ? " error" : ""}`}>
                    {status === "saving" ? t("edit.saving") : status === "saved" && !dirty ? t("transcribe.saved") : status === "error" ? t("transcribe.error") : dirty ? t("transcribe.dirty") : t("transcribe.shortcut")}
                  </span>
                </div>
              </>
            ) : (
              <p className="pre">{saved}</p>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
