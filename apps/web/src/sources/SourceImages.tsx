/**
 * Images d'un acte dans la fiche d'une source : vignettes, ajout (plusieurs
 * fichiers à la fois) et retrait pour le propriétaire et les éditeurs, et une
 * visionneuse plein écran qui montre l'image à côté de la transcription.
 * Les PDF s'ouvrent dans un nouvel onglet.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { IconChevronLeft, IconChevronRight, IconFileTypePdf, IconPhotoPlus, IconTrash, IconX, IconZoomIn, IconZoomOut } from "@tabler/icons-react";
import { api } from "../api.ts";
import { errorText, t } from "../i18n.ts";

/** Taille maximale acceptée par le serveur pour l'image d'un acte (30 Mo). */
export const MAX_BYTES = 30 * 1024 * 1024;

export interface SourceImage {
  id: string;
  fileName: string;
  originalName: string | null;
  mimeType: string;
  view: string | null;
}

const fileUrl = (id: string) => `/api/media/${id}/file`;
const isPdf = (image: SourceImage) => image.mimeType === "application/pdf";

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
  transcription,
  canEdit,
  onChanged,
}: {
  sourceId: string;
  title: string;
  images: SourceImage[];
  transcription: string | null;
  canEdit: boolean;
  onChanged: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  const pictures = images.filter((i) => !isPdf(i));

  if (!canEdit && images.length === 0) return null;

  const send = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError("");
    const errors: string[] = [];
    const list = [...files];
    for (const [n, file] of list.entries()) {
      setBusy(t("sourceImages.sending", { n: n + 1, total: list.length }));
      try {
        if (file.size > MAX_BYTES) throw new Error("too_large");
        await api("POST", `/api/sources/${sourceId}/images`, { data: await readAsDataUrl(file), fileName: file.name });
      } catch (e) {
        errors.push(`${file.name} : ${e instanceof Error && e.message === "too_large" ? t("error.too_large") : errorText(e)}`);
      }
    }
    setBusy("");
    if (input.current) input.current.value = "";
    setError(errors.join("\n"));
    onChanged();
  };

  const remove = async (image: SourceImage) => {
    if (!confirm(t("sourceImages.confirmRemove"))) return;
    try {
      await api("DELETE", `/api/sources/${sourceId}/images/${image.id}`, {});
      onChanged();
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <section className="record-section">
      <h2>{t("sourceImages.title")}</h2>
      {images.length === 0 && <p className="hint">{t("sourceImages.none")}</p>}
      <ul className="source-images">
        {images.map((image) => (
          <li key={image.id}>
            {isPdf(image) ? (
              <a className="source-thumb pdf" href={fileUrl(image.id)} target="_blank" rel="noopener" title={t("sourceImages.openPdf")}>
                <IconFileTypePdf size={32} />
                <span>{image.fileName}</span>
              </a>
            ) : (
              <button type="button" className="source-thumb" onClick={() => setOpen(pictures.indexOf(image))} title={t("sourceImages.open")}>
                <img src={fileUrl(image.id)} alt={t("sourceImages.alt", { title, n: pictures.indexOf(image) + 1 })} loading="lazy" />
              </button>
            )}
            {canEdit && (
              <button type="button" className="icon-button thumb-remove" onClick={() => void remove(image)} title={t("sourceImages.remove")} aria-label={t("sourceImages.remove")}>
                <IconTrash size={14} />
              </button>
            )}
          </li>
        ))}
      </ul>
      {canEdit && (
        <p>
          <input ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" hidden onChange={(e) => void send(e.target.files)} />
          <button type="button" className="secondary" onClick={() => input.current?.click()} disabled={Boolean(busy)}>
            <IconPhotoPlus size={16} /> {busy || t("sourceImages.add")}
          </button>
          <span className="hint add-hint">{t("sourceImages.addHint")}</span>
        </p>
      )}
      {error && <p className="error pre">{error}</p>}
      {open !== null && pictures[open] && (
        <Viewer images={pictures} index={open} title={title} transcription={transcription} onIndex={setOpen} onClose={() => setOpen(null)} />
      )}
    </section>
  );
}

/** Visionneuse plein écran : image (ajustée ou à taille réelle) et transcription à côté. */
function Viewer({
  images,
  index,
  title,
  transcription,
  onIndex,
  onClose,
}: {
  images: SourceImage[];
  index: number;
  title: string;
  transcription: string | null;
  onIndex: (i: number) => void;
  onClose: () => void;
}) {
  const [zoomed, setZoomed] = useState(false);
  const closeButton = useRef<HTMLButtonElement>(null);
  const image = images[index]!;
  const go = useCallback(
    (step: number) => {
      const next = index + step;
      if (next >= 0 && next < images.length) {
        setZoomed(false);
        onIndex(next);
      }
    },
    [index, images.length, onIndex],
  );

  // À la fermeture, le clavier revient sur la vignette qui a ouvert la visionneuse.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    return () => opener?.focus();
  }, []);

  useEffect(() => {
    closeButton.current?.focus();
    const keys = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "ArrowRight") go(1);
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [go, onClose]);

  return (
    <div className="viewer" role="dialog" aria-modal="true" aria-label={title}>
      <div className="viewer-bar">
        <span className="viewer-title">
          {title}
          {images.length > 1 && <span className="hint"> · {t("sourceImages.position", { n: index + 1, total: images.length })}</span>}
        </span>
        <button type="button" className="icon-button" onClick={() => go(-1)} disabled={index === 0} title={t("sourceImages.previous")} aria-label={t("sourceImages.previous")}>
          <IconChevronLeft size={18} />
        </button>
        <button type="button" className="icon-button" onClick={() => go(1)} disabled={index === images.length - 1} title={t("sourceImages.next")} aria-label={t("sourceImages.next")}>
          <IconChevronRight size={18} />
        </button>
        <button type="button" className="icon-button" onClick={() => setZoomed((z) => !z)} title={t(zoomed ? "sourceImages.fit" : "sourceImages.zoom")} aria-label={t(zoomed ? "sourceImages.fit" : "sourceImages.zoom")}>
          {zoomed ? <IconZoomOut size={18} /> : <IconZoomIn size={18} />}
        </button>
        <a className="viewer-file" href={fileUrl(image.id)} target="_blank" rel="noopener">
          {t("sourceImages.newTab")}
        </a>
        <button ref={closeButton} type="button" className="icon-button" onClick={onClose} title={t("common.close")} aria-label={t("common.close")}>
          <IconX size={18} />
        </button>
      </div>
      <div className={`viewer-body ${transcription ? "with-text" : ""}`}>
        <div className={`viewer-image ${zoomed ? "zoomed" : ""}`} onDoubleClick={() => setZoomed((z) => !z)}>
          <img src={fileUrl(image.id)} alt={t("sourceImages.alt", { title, n: index + 1 })} />
        </div>
        {transcription && (
          <aside className="viewer-text">
            <h2>{t("source.transcription")}</h2>
            <p className="pre">{transcription}</p>
          </aside>
        )}
      </div>
    </div>
  );
}
