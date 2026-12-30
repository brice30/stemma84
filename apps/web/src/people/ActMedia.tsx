/**
 * Images de l'acte, dans l'événement lui-même : les vignettes des sources citées
 * (un clic ouvre la visionneuse), et en mode Modifier « Ajouter l'image de
 * l'acte » (bouton, ou fichier déposé sur la zone). L'image va dans la source
 * citée ; s'il y en a plusieurs, on choisit laquelle ; s'il n'y en a aucune, la
 * source de l'acte est créée avec son titre standard, comme depuis le formulaire.
 *
 * En mode Modifier, la corbeille d'une vignette retire l'image de son acte (useImageRemoval).
 *
 * La visionneuse montre les images d'une source à la fois, avec sa transcription
 * à côté ; qui peut modifier y transcrit et y annote l'image (Apple Pencil compris).
 */
import { useRef, useState } from "react";
import { IconFile, IconFileTypePdf, IconFolderOpen, IconLibraryPhoto, IconPhotoPlus, IconTrash } from "@tabler/icons-react";
import { MediaPicker } from "../media/MediaPicker.tsx";
import { ImportPicker } from "../media/ImportPicker.tsx";
import { useImportFiles, useImportSuggestions } from "../media/importFiles.ts";
import { useImageRemoval } from "../media/DeleteMedia.tsx";
import { api, isLimitedToBranch } from "../api.ts";
import { errorText, t } from "../i18n.ts";
import { emptySource, sourceBody } from "../sources/forms.tsx";
import { ACCEPTED_TYPES, MAX_BYTES, Viewer, fileUrl, formatNotices, opensAsFile, readAsDataUrl, thumbUrl, type SourceImage } from "../sources/SourceImages.tsx";
import { MoveImage, OrderWarning, ThumbTools, useImageDrag } from "../sources/ImageOrder.tsx";
import { useFileDrop } from "../sources/fileDrop.ts";

interface CitedSource {
  sourceId: string;
  title: string;
  transcription: string | null;
  images: { id: string; fileName: string; mimeType: string }[];
  /** Ordre attendu des images d'après leurs noms, quand il diffère (sinon null). */
  imageOrder?: string[] | null;
}

export function ActMedia({
  eventId,
  sources,
  canAdd,
  canEdit,
  newSourceTitle,
  newSourceKind,
  documentDate,
  onChanged,
}: {
  eventId: string;
  /** Sources citées par l'événement, avec leurs images. */
  sources: CitedSource[];
  /** Mode Modifier : ajouter des images. */
  canAdd: boolean;
  /** Droit de modifier : transcrire et annoter dans la visionneuse. */
  canEdit: boolean;
  /** Titre et type de la source créée si l'événement n'en a pas. */
  newSourceTitle: string;
  newSourceKind: string;
  /** Date de l'événement, reprise comme date du document créé. */
  documentDate: string;
  onChanged: () => void;
}) {
  // Une même source citée deux fois ne montre ses images qu'une fois.
  const unique = sources.filter((s, i) => sources.findIndex((o) => o.sourceId === s.sourceId) === i);
  const all = unique.flatMap((s) => s.images.map((image) => ({ ...image, sourceId: s.sourceId, title: s.title })));
  const pictures = all.filter((i) => !opensAsFile(i.mimeType));
  const [target, setTarget] = useState(unique[0]?.sourceId ?? "");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  /** Image ouverte : sa source et sa place parmi les images de cette source. */
  const [open, setOpen] = useState<{ sourceId: string; index: number } | null>(null);
  const [moving, setMoving] = useState<{ id: string; sourceId: string; mode: "move" | "share" } | null>(null);
  const removal = useImageRemoval(onChanged);
  const input = useRef<HTMLInputElement>(null);
  const [picking, setPicking] = useState(false);
  const [importing, setImporting] = useState(false);
  // Lu seulement à l'ouverture : la fiche a un bloc comme celui-ci par événement.
  const importFiles = useImportFiles(canAdd && importing);
  const importSuggestions = useImportSuggestions(importFiles, { date: documentDate, people: newSourceTitle });
  // En mode Modifier : glisser une image pour changer sa place, ou la poser sur une autre source de l'événement.
  const drag = useImageDrag(
    all.map((i) => ({ id: i.id, sourceId: i.sourceId })),
    canAdd && all.length > 1,
    onChanged,
    setError,
  );

  const fileDrop = useFileDrop(canEdit && !busy, (files) => void send(files));

  if (all.length === 0 && !canEdit) return null;

  /** La source où ranger l'image : celle choisie, ou une nouvelle, citée par l'événement. */
  const targetSource = async (): Promise<string> => {
    const existing = unique.find((s) => s.sourceId === target)?.sourceId ?? unique[0]?.sourceId;
    if (existing) return existing;
    setBusy(t("act.creatingSource"));
    const draft = { ...emptySource(newSourceTitle, newSourceKind), documentDate };
    return (await api<{ sourceId: string }>("POST", "/api/citations", { eventId, newSource: await sourceBody(draft) })).sourceId;
  };
  /** Range dans l'acte une image déjà dans l'arbre, ou un fichier du dossier d'import (qui le quitte). */
  const pick = async (image: { mediaId: string } | { importFile: string }) => {
    removal.clear();
    setError("");
    setNotice("");
    try {
      const sourceId = await targetSource();
      setBusy(t("picker.attaching"));
      if ("mediaId" in image) await api("POST", `/api/sources/${sourceId}/images/reuse`, image);
      else {
        const answer = await api<{ notice?: string; importFileKept?: boolean }>("POST", "/api/media/import/attach", { file: image.importFile, sourceId });
        setNotice([formatNotices([{ name: image.importFile, notice: answer.notice }]), answer.importFileKept ? t("importPicker.kept") : ""].filter(Boolean).join("\n"));
      }
      setPicking(false);
      setImporting(false);
    } catch (e) {
      setError(errorText(e));
    }
    setBusy("");
    onChanged();
  };

  const send = async (files: File[]) => {
    if (files.length === 0) return;
    removal.clear();
    setError("");
    setNotice("");
    const errors: string[] = [];
    const sent: { name: string; notice?: string }[] = [];
    try {
      const sourceId = await targetSource();
      for (const [n, file] of files.entries()) {
        setBusy(t("sourceImages.sending", { n: n + 1, total: files.length }));
        try {
          if (file.size > MAX_BYTES) throw new Error("too_large");
          const answer = await api<{ notice?: string }>("POST", `/api/sources/${sourceId}/images`, { data: await readAsDataUrl(file), fileName: file.name });
          sent.push({ name: file.name, notice: answer?.notice });
        } catch (e) {
          errors.push(`${file.name} : ${e instanceof Error && e.message === "too_large" ? t("error.too_large") : errorText(e)}`);
        }
      }
    } catch (e) {
      errors.push(errorText(e));
    }
    setBusy("");
    if (input.current) input.current.value = "";
    setError(errors.join("\n"));
    setNotice(formatNotices(sent));
    onChanged();
  };
  const openSource = open ? unique.find((s) => s.sourceId === open.sourceId) : undefined;
  const viewerImages: SourceImage[] = pictures
    .filter((p) => p.sourceId === open?.sourceId)
    .map((p) => ({ id: p.id, fileName: p.fileName, originalName: null, mimeType: p.mimeType, view: null }));
  const openImage = (image: (typeof pictures)[number]) =>
    setOpen({ sourceId: image.sourceId, index: pictures.filter((p) => p.sourceId === image.sourceId).indexOf(image) });

  return (
    <div
      className={`act-media${fileDrop.over ? " drop-over" : ""}`}
      {...fileDrop.props}
    >
      {canEdit &&
        unique
          .filter((s) => s.imageOrder)
          .map((s) => <OrderWarning key={s.sourceId} sourceId={s.sourceId} expected={s.imageOrder!} title={unique.length > 1 ? s.title : undefined} canEdit={canEdit} onChanged={onChanged} />)}
      {all.length > 0 && (
        <ul className="source-images small">
          {all.map((image) => (
            <li key={image.id} {...drag.props({ id: image.id, sourceId: image.sourceId })}>
              {opensAsFile(image.mimeType) ? (
                <a className="source-thumb pdf" href={fileUrl(image.id)} target="_blank" rel="noopener" title={image.title}>
                  {image.mimeType === "application/pdf" ? <IconFileTypePdf size={24} /> : <IconFile size={24} />}
                  <span>{image.fileName}</span>
                </a>
              ) : (
                <button type="button" className="source-thumb" onClick={() => openImage(image)} title={`${image.title} — ${t("sourceImages.open")}`}>
                  <img src={thumbUrl(image.id)} alt={t("sourceImages.alt", { title: image.title, n: pictures.indexOf(image) + 1 })} loading="lazy" />
                </button>
              )}
              {canAdd && (
                <button
                  type="button"
                  className="icon-button thumb-remove"
                  onClick={() => removal.ask({ id: image.id, sourceId: image.sourceId, name: image.fileName })}
                  title={t("sourceImages.remove")}
                  aria-label={t("sourceImages.remove")}
                >
                  <IconTrash size={14} />
                </button>
              )}
              {canAdd && (
                <ThumbTools
                  {...drag.edges({ id: image.id, sourceId: image.sourceId })}
                  onEarlier={() => drag.step({ id: image.id, sourceId: image.sourceId }, -1)}
                  onLater={() => drag.step({ id: image.id, sourceId: image.sourceId }, 1)}
                  onMove={() => setMoving({ id: image.id, sourceId: image.sourceId, mode: "move" })}
                  onShare={() => setMoving({ id: image.id, sourceId: image.sourceId, mode: "share" })}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      {removal.view}
      {moving && (
        <MoveImage
          mediaId={moving.id}
          currentSourceId={moving.sourceId}
          mode={moving.mode}
          suggestions={unique.map((s) => ({ sourceId: s.sourceId, title: s.title }))}
          onDone={() => {
            setMoving(null);
            onChanged();
          }}
          onCancel={() => setMoving(null)}
        />
      )}
      {canAdd && (
        <div className="act-media-add">
          <input ref={input} type="file" multiple accept={ACCEPTED_TYPES} hidden onChange={(e) => void send([...(e.target.files ?? [])])} />
          {unique.length > 1 && (
            <select value={target} onChange={(e) => setTarget(e.target.value)} aria-label={t("act.target")} disabled={Boolean(busy)}>
              {unique.map((s) => (
                <option key={s.sourceId} value={s.sourceId}>
                  {s.title}
                </option>
              ))}
            </select>
          )}
          <button type="button" className="add-button small" onClick={() => input.current?.click()} disabled={Boolean(busy)}>
            <IconPhotoPlus size={14} /> {busy || t("act.addImage")}
          </button>
          <button type="button" className="add-button small" onClick={() => setPicking((v) => !v)} disabled={Boolean(busy)} title={t("picker.openHint")}>
            <IconLibraryPhoto size={14} /> {t("picker.open")}
          </button>
          {!isLimitedToBranch() && (
            <button type="button" className="add-button small" onClick={() => setImporting((v) => !v)} disabled={Boolean(busy)} aria-expanded={importing}>
              <IconFolderOpen size={14} /> {t("importPicker.openPlain")}
            </button>
          )}
          <span className="hint">{t(unique.length === 0 ? "act.addHintNew" : "act.addHint")}</span>
        </div>
      )}
      {!canAdd && canEdit && <span className="hint">{busy || t("act.dropHint")}</span>}
      {canAdd && picking && (
        <MediaPicker excludeSourceId={unique.length === 1 ? unique[0]!.sourceId : undefined} busy={Boolean(busy)} onPick={(mediaId) => void pick({ mediaId })} onCancel={() => setPicking(false)} />
      )}
      {canAdd && importing && (
        <ImportPicker files={importFiles} suggestions={importSuggestions} busy={Boolean(busy)} hint={t("importPicker.hint")} onPick={(importFile) => void pick({ importFile })} onCancel={() => setImporting(false)} />
      )}
      {error && <p className="error pre">{error}</p>}
      {notice && <p className="notice pre">{notice}</p>}
      {open && openSource && viewerImages[open.index] && (
        <Viewer
          images={viewerImages}
          index={open.index}
          title={openSource.title}
          transcription={openSource.transcription}
          onIndex={(index) => setOpen({ ...open, index })}
          onClose={() => setOpen(null)}
          sourceId={openSource.sourceId}
          editable={canEdit}
          onSaved={onChanged}
        />
      )}
    </div>
  );
}
