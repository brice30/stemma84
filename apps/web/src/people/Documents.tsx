/**
 * Images des actes d'une personne, hors du bloc d'un événement (voir ActMedia) :
 * les vignettes sous une source citée par la fiche ou par le couple, et le bouton
 * « Documents » qui ouvre toutes ses images à la suite, par date, avec un choix
 * du type d'acte. La visionneuse montre à côté la transcription de chaque acte.
 */
import { useState } from "react";
import { IconFile, IconFileTypePdf, IconFiles } from "@tabler/icons-react";
import { api } from "../api.ts";
import { errorText, t } from "../i18n.ts";
import { countTypes, typeLabel } from "../sources/actTypes.ts";
import { Viewer, fileUrl, opensAsFile, thumbUrl, type SourceImage } from "../sources/SourceImages.tsx";

interface Act {
  sourceId: string;
  title: string;
  transcription: string | null;
  images: { id: string; fileName: string; mimeType: string }[];
}
interface PersonDocument extends Act {
  type: string;
}

const pagesOf = (acts: Act[]): SourceImage[] => acts.flatMap((a) => a.images.map((i) => ({ ...i, originalName: null, view: null, sourceId: a.sourceId })));

export function CitedImages({ citation, canEdit, onChanged }: { citation: Act; canEdit: boolean; onChanged: () => void }) {
  const [open, setOpen] = useState<number | null>(null);
  const pictures = pagesOf([citation]).filter((i) => !opensAsFile(i.mimeType));
  if (citation.images.length === 0) return null;
  return (
    <>
      <ul className="source-images small">
        {citation.images.map((image) => {
          const n = pictures.findIndex((p) => p.id === image.id);
          return (
            <li key={image.id}>
              {n < 0 ? (
                <a className="source-thumb pdf" href={fileUrl(image.id)} target="_blank" rel="noopener" title={t("sourceImages.openFile")}>
                  {image.mimeType === "application/pdf" ? <IconFileTypePdf size={24} /> : <IconFile size={24} />}
                  <span>{image.fileName}</span>
                </a>
              ) : (
                <button type="button" className="source-thumb" onClick={() => setOpen(n)} title={t("sourceImages.open")}>
                  <img src={thumbUrl(image.id)} alt={t("sourceImages.alt", { title: citation.title, n: n + 1 })} loading="lazy" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {open !== null && pictures[open] && (
        <Viewer
          images={pictures}
          index={open}
          title={citation.title}
          transcription={citation.transcription}
          onIndex={setOpen}
          onClose={() => setOpen(null)}
          sourceId={citation.sourceId}
          editable={canEdit}
          onSaved={onChanged}
        />
      )}
    </>
  );
}

export function PersonDocuments({ personId, count, canEdit, onChanged }: { personId: string; count: number; canEdit: boolean; onChanged: () => void }) {
  /** Lus au clic seulement ; null : visionneuse fermée. */
  const [acts, setActs] = useState<PersonDocument[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [type, setType] = useState("");
  const [index, setIndex] = useState(0);

  const show = async () => {
    setBusy(true);
    try {
      const found = await api<PersonDocument[]>("GET", `/api/persons/${personId}/documents`);
      setType("");
      setIndex(0);
      setActs(found);
    } catch (e) {
      alert(errorText(e));
    }
    setBusy(false);
  };

  const types = countTypes((acts ?? []).map((a) => a.type));
  const pages = pagesOf((acts ?? []).filter((a) => !type || a.type === type));
  const act = acts?.find((a) => a.sourceId === pages[index]?.sourceId);
  return (
    <>
      <button type="button" className="secondary mode-button" onClick={() => void show()} disabled={busy} title={t("record.documentsHint")}>
        <IconFiles size={16} /> {t("record.documents", { count })}
      </button>
      {acts && act && (
        <Viewer
          key={act.sourceId}
          images={pages}
          index={index}
          title={act.title}
          transcription={act.transcription}
          onIndex={setIndex}
          onClose={() => setActs(null)}
          sourceId={act.sourceId}
          editable={canEdit}
          onSaved={(text) => {
            // Le texte enregistré doit se retrouver en revenant sur cet acte.
            setActs((list) => list && list.map((a) => (a.sourceId === act.sourceId ? { ...a, transcription: text } : a)));
            onChanged();
          }}
          filter={
            types.length > 1
              ? {
                  value: type,
                  label: t("media.type"),
                  options: [{ value: "", label: `${t("media.type.all")} (${acts.length})` }, ...types.map(([x, n]) => ({ value: x, label: `${typeLabel(x)} (${n})` }))],
                  onChange: (value) => {
                    setType(value);
                    setIndex(0);
                  },
                }
              : undefined
          }
        />
      )}
    </>
  );
}
