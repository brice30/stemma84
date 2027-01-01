/**
 * Images d'un lieu (cadastre, carte ancienne, carte postale…), sur sa fiche :
 * une ligne par image, avec sa vignette, ce qu'elle est et d'où elle vient.
 *
 * Ajouter : on choisit les fichiers (ou une image déjà dans l'arbre), puis on
 * dit ce qu'ils sont ; rien n'est obligatoire. Le genre est libre : la liste ne
 * fait que proposer, avec ceux déjà employés dans l'arbre. Genre et année sont
 * devinés d'après le nom du fichier, et restent à corriger.
 */
import { useEffect, useRef, useState } from "react";
import { IconFile, IconFileTypePdf, IconLibraryPhoto, IconLock, IconPencil, IconPhoto, IconPhotoPlus, IconTrash } from "@tabler/icons-react";
import { guessPlaceImage, placeImageKindLabel, placeImageKinds } from "@stemma84/core";
import { api, isLimitedToBranch } from "../api.ts";
import { dateText, errorText, getLocale, t } from "../i18n.ts";
import { MediaPicker } from "../media/MediaPicker.tsx";
import { Buttons, DateField, Field } from "../people/editing.tsx";
import { useFileDrop } from "../sources/fileDrop.ts";
import { ACCEPTED_TYPES, fileUrl, formatNotices, MAX_BYTES, opensAsFile, readAsDataUrl, thumbUrl, Viewer } from "../sources/SourceImages.tsx";

export interface PlaceImage {
  id: string;
  mediaId: string;
  fileName: string;
  mimeType: string;
  kind: string | null;
  title: string | null;
  /** Date GEDCOM. */
  date: string | null;
  provenance: string | null;
  placeDetail: string | null;
  isPrivate: boolean;
}

/** Ce qui vaut pour toutes les images ajoutées ensemble. */
interface Shared {
  kind: string;
  provenance: string;
  isPrivate: boolean;
}
/** Une image à ajouter, ou celle qu'on modifie. */
interface Entry {
  key: string;
  name: string;
  file?: File;
  mediaId?: string;
  title: string;
  date: string;
  placeDetail: string;
}

const kindLabel = (kind: string) => placeImageKindLabel(kind, getLocale());

function ImageForm({ entries, shared: initial, kinds, details, busy, onSave, onCancel }: { entries: Entry[]; shared: Shared; kinds: string[]; details: string[]; busy: string; onSave: (entries: Entry[], shared: Shared) => void; onCancel: () => void }) {
  const [list, setList] = useState(entries);
  const [shared, setShared] = useState(initial);
  const change = (key: string, values: Partial<Entry>) => setList((l) => l.map((e) => (e.key === key ? { ...e, ...values } : e)));
  return (
    <form
      className="edit-form place-image-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(list, shared);
      }}
    >
      <Field label={t("placeImages.kind")} hint={t("placeImages.kindHint")}>
        <input value={shared.kind} onChange={(e) => setShared({ ...shared, kind: e.target.value })} list="place-image-kinds" maxLength={60} autoComplete="off" />
        <datalist id="place-image-kinds">
          {kinds.map((k) => (
            <option key={k} value={k} />
          ))}
        </datalist>
      </Field>
      {list.map((e) => (
        <fieldset key={e.key}>
          <legend>{e.name}</legend>
          <Field label={t("placeImages.title")}>
            <input value={e.title} onChange={(x) => change(e.key, { title: x.target.value })} maxLength={200} autoComplete="off" />
          </Field>
          <DateField label={t("edit.date")} value={e.date} onChange={(date) => change(e.key, { date })} compact />
          <Field label={t("placeImages.detail")} hint={t("placeImages.detailHint")}>
            <input value={e.placeDetail} onChange={(x) => change(e.key, { placeDetail: x.target.value })} list="place-image-details" maxLength={200} autoComplete="off" />
          </Field>
        </fieldset>
      ))}
      <datalist id="place-image-details">
        {details.map((d) => (
          <option key={d} value={d} />
        ))}
      </datalist>
      <Field label={t("placeImages.provenance")} hint={t("placeImages.provenanceHint")}>
        <input value={shared.provenance} onChange={(e) => setShared({ ...shared, provenance: e.target.value })} maxLength={500} autoComplete="off" />
      </Field>
      <label className="checkbox">
        <input type="checkbox" checked={shared.isPrivate} onChange={(e) => setShared({ ...shared, isPrivate: e.target.checked })} /> {t("placeImages.private")}
      </label>
      {busy && (
        <p className="hint" role="status">
          {busy}
        </p>
      )}
      <Buttons busy={Boolean(busy)} onCancel={onCancel} />
    </form>
  );
}

export function PlaceImages({ placeId, placeName, images, details, canAdd, canEdit, onChanged }: { placeId: string; placeName: string; images: PlaceImage[]; /** Lieux-dits déjà saisis ici. */ details: string[]; canAdd: boolean; canEdit: boolean; onChanged: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [adding, setAdding] = useState<{ entries: Entry[]; shared: Shared; batch: number } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [own, setOwn] = useState<string[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [removed, setRemoved] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const batch = useRef(0);

  useEffect(() => {
    if (canAdd) api<string[]>("GET", "/api/places/image-kinds").then(setOwn, () => setOwn([]));
  }, [canAdd, images]);
  const kinds = [...new Set([...placeImageKinds(getLocale()), ...own.map(kindLabel)])];

  const clear = () => {
    setError("");
    setNotice("");
    setRemoved(null);
  };
  /** Ouvre le formulaire pour ces images ; le genre n'est proposé que s'il vaut pour toutes. */
  const prepare = (found: { name: string; file?: File; mediaId?: string }[]) => {
    if (found.length === 0) return;
    clear();
    setPicking(false);
    setEditing(null);
    const guesses = found.map((f) => guessPlaceImage(f.name, own));
    const kind = guesses.every((g) => g.kind === guesses[0]!.kind) ? guesses[0]!.kind : "";
    batch.current++;
    setAdding({
      batch: batch.current,
      shared: { kind: kind && kindLabel(kind), provenance: "", isPrivate: false },
      entries: found.map((f, i) => ({ ...f, key: String(i), title: "", date: guesses[i]!.year, placeDetail: "" })),
    });
  };
  const choose = (files: FileList | File[] | null) => {
    prepare([...(files ?? [])].map((file) => ({ name: file.name, file })));
    if (input.current) input.current.value = "";
  };
  const drop = useFileDrop(canAdd && !busy && !adding, choose);

  const add = async (entries: Entry[], shared: Shared) => {
    clear();
    const errors: string[] = [];
    const sent: { name: string; notice?: string }[] = [];
    const failed: Entry[] = [];
    for (const [n, e] of entries.entries()) {
      setBusy(t("sourceImages.sending", { n: n + 1, total: entries.length }));
      const values = { ...shared, title: e.title, date: e.date, placeDetail: e.placeDetail };
      try {
        if (e.file && e.file.size > MAX_BYTES) throw new Error("too_large");
        const answer = e.file
          ? await api<{ notice?: string }>("POST", `/api/places/${placeId}/images`, { ...values, data: await readAsDataUrl(e.file), fileName: e.name })
          : await api<{ notice?: string }>("POST", `/api/places/${placeId}/images/reuse`, { ...values, mediaId: e.mediaId });
        sent.push({ name: e.name, notice: answer.notice });
      } catch (x) {
        failed.push(e);
        errors.push(`${e.name} : ${x instanceof Error && x.message === "too_large" ? t("error.too_large") : errorText(x)}`);
      }
    }
    setBusy("");
    setError(errors.join("\n"));
    setNotice(formatNotices(sent));
    // Celles qui n'ont pas pu partir restent dans le formulaire, avec ce qui a été tapé.
    setAdding(failed.length ? { entries: failed, shared, batch: ++batch.current } : null);
    if (sent.length) onChanged();
  };
  const update = async (image: PlaceImage, [entry]: Entry[], shared: Shared) => {
    clear();
    setBusy(t("placeImages.saving"));
    try {
      await api("PATCH", `/api/places/images/${image.id}`, { ...shared, title: entry!.title, date: entry!.date, placeDetail: entry!.placeDetail });
      setEditing(null);
      onChanged();
    } catch (e) {
      setError(errorText(e));
    }
    setBusy("");
  };
  const remove = async (image: PlaceImage) => {
    clear();
    try {
      setRemoved((await api<{ revisionId: string }>("DELETE", `/api/places/images/${image.id}`)).revisionId);
      onChanged();
    } catch (e) {
      setError(errorText(e));
    }
  };
  const undo = async () => {
    try {
      await api("POST", `/api/revisions/${removed}/undo`, {});
      clear();
      onChanged();
    } catch (e) {
      setError(errorText(e));
    }
  };

  if (!canAdd && images.length === 0) return null;
  const pictures = images.filter((i) => !opensAsFile(i.mimeType));
  const nameOf = (i: PlaceImage) => i.title || (i.kind ? kindLabel(i.kind) : i.fileName);
  const factsOf = (i: PlaceImage) => [i.title && i.kind ? kindLabel(i.kind) : "", dateText(i.date), i.placeDetail].filter(Boolean).join(" · ");
  const shown = open === null ? undefined : pictures[open];

  return (
    <section className={`place-images file-drop${drop.over ? " drop-over" : ""}`} {...drop.props}>
      <h3>
        <IconPhoto size={16} /> {t("placeImages.heading", { count: images.length })}
      </h3>
      {images.length > 0 && (
        <ul>
          {images.map((i) =>
            editing === i.id ? (
              <li key={i.id} className="editing">
                <ImageForm
                  entries={[{ key: i.id, name: i.fileName, title: i.title ?? "", date: dateText(i.date, false) ?? "", placeDetail: i.placeDetail ?? "" }]}
                  shared={{ kind: i.kind ? kindLabel(i.kind) : "", provenance: i.provenance ?? "", isPrivate: i.isPrivate }}
                  kinds={kinds}
                  details={details}
                  busy={busy}
                  onSave={(entries, shared) => void update(i, entries, shared)}
                  onCancel={() => setEditing(null)}
                />
              </li>
            ) : (
              <li key={i.id}>
                {opensAsFile(i.mimeType) ? (
                  <a className="source-thumb pdf" href={fileUrl(i.mediaId)} target="_blank" rel="noopener" title={t(i.mimeType === "application/pdf" ? "sourceImages.openPdf" : "sourceImages.openFile")} aria-label={nameOf(i)}>
                    {i.mimeType === "application/pdf" ? <IconFileTypePdf size={28} /> : <IconFile size={28} />}
                  </a>
                ) : (
                  <button type="button" className="source-thumb" onClick={() => setOpen(pictures.indexOf(i))} title={t("sourceImages.open")}>
                    <img src={thumbUrl(i.mediaId)} alt={nameOf(i)} loading="lazy" />
                  </button>
                )}
                <span className="place-image-text">
                  <strong>{nameOf(i)}</strong>
                  {factsOf(i) && <span>{factsOf(i)}</span>}
                  {i.provenance && <span className="hint">{i.provenance}</span>}
                  {i.isPrivate && (
                    <span className="hint">
                      <IconLock size={12} aria-hidden="true" /> {t("placeImages.privateShort")}
                    </span>
                  )}
                </span>
                {canEdit && (
                  <span className="place-image-actions">
                    <button
                      type="button"
                      className="icon-button"
                      onClick={() => {
                        clear();
                        setAdding(null);
                        setEditing(i.id);
                      }}
                      title={t("placeImages.edit")}
                      aria-label={t("placeImages.edit")}
                    >
                      <IconPencil size={16} />
                    </button>
                    <button type="button" className="icon-button" onClick={() => void remove(i)} title={t("placeImages.remove")} aria-label={t("placeImages.remove")}>
                      <IconTrash size={16} />
                    </button>
                  </span>
                )}
              </li>
            ),
          )}
        </ul>
      )}
      {removed && (
        <p className="notice" role="status">
          {t("placeImages.removed")}{" "}
          {!isLimitedToBranch() && (
            <button type="button" className="link" onClick={() => void undo()}>
              {t("removeImage.undo")}
            </button>
          )}
        </p>
      )}
      {error && <p className="error pre">{error}</p>}
      {notice && <p className="notice pre">{notice}</p>}
      {adding ? (
        <ImageForm key={adding.batch} entries={adding.entries} shared={adding.shared} kinds={kinds} details={details} busy={busy} onSave={(entries, shared) => void add(entries, shared)} onCancel={() => (clear(), setAdding(null))} />
      ) : (
        canAdd && (
          <div className="row-actions">
            <input ref={input} type="file" multiple accept={ACCEPTED_TYPES} hidden onChange={(e) => choose(e.target.files)} />
            <button type="button" className="secondary small" onClick={() => input.current?.click()} title={t("placeImages.addHint")}>
              <IconPhotoPlus size={15} /> {t("placeImages.add")}
            </button>
            <button type="button" className="secondary small" onClick={() => setPicking((v) => !v)} aria-expanded={picking} title={t("picker.openHint")}>
              <IconLibraryPhoto size={15} /> {t("picker.open")}
            </button>
          </div>
        )
      )}
      {picking && !adding && <MediaPicker forPlace={placeId} busy={false} onPick={(mediaId, name) => prepare([{ name, mediaId }])} onCancel={() => setPicking(false)} />}
      {shown && open !== null && (
        <Viewer
          images={pictures.map((i) => ({ id: i.mediaId, fileName: i.fileName, originalName: i.fileName, mimeType: i.mimeType, view: null }))}
          index={open}
          title={[placeName, nameOf(shown), factsOf(shown), shown.provenance].filter(Boolean).join(" · ")}
          transcription={null}
          onIndex={setOpen}
          onClose={() => setOpen(null)}
        />
      )}
    </section>
  );
}
