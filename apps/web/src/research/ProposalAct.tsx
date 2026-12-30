/**
 * L'acte d'une proposition de l'IA, sur sa carte : ce que l'IA a lu pour la
 * faire, à vérifier avant d'accepter.
 *
 * Une ligne donne le titre de l'acte, son dépôt, sa cote et sa vue, avec le
 * lien vers l'acte en ligne. La vignette de la première image (le fichier
 * lui-même, comme dans l'écran Sources) se charge quand la carte arrive à
 * l'écran (loading="lazy"). « Voir l'acte » ouvre la
 * visionneuse : l'image en grand, zoomable, et la transcription à côté, pour
 * comparer la lecture de l'IA à l'acte.
 *
 * Quand l'IA dit ce qui reste douteux dans sa lecture (doubt), un encadré
 * orange le montre au-dessus de l'acte, et la vignette est plus grande.
 */
import { useState } from "react";
import { IconAlertTriangle, IconExternalLink, IconFileText, IconZoomIn } from "@tabler/icons-react";
import { api } from "../api.ts";
import { errorText, t } from "../i18n.ts";
import { fileUrl, opensAsFile, Viewer, type SourceImage } from "../sources/SourceImages.tsx";

export interface ProposalActInfo {
  id: string;
  /** Genre de la source (civil, parish, census…). */
  kind: string;
  title: string;
  repository: string | null;
  callNumber: string | null;
  view: string | null;
  url: string | null;
  hasTranscription: boolean;
  images: number;
  firstImageId: string | null;
}

/** Adresse web sûre (http ou https), sinon null. */
export const webLink = (url: string | null) => (url && /^https?:\/\//i.test(url.trim()) ? url.trim() : null);

/** Le lien d'un acte que la proposition va créer : il n'est pas encore dans l'arbre. */
export const proposedLink = (body: Record<string, unknown>): string | null => {
  const url = (body.newSource as { url?: unknown } | null | undefined)?.url ?? body.url;
  return typeof url === "string" ? webLink(url) : null;
};

export function ProposalAct({ act, link: proposed, doubt, open }: { act: ProposalActInfo | null; link: string | null; doubt: string | null; open: boolean }) {
  const [viewer, setViewer] = useState<{ images: SourceImage[]; transcription: string | null; index: number } | null>(null);
  const [error, setError] = useState("");
  const showViewer = async () => {
    setError("");
    try {
      const s = await api<{ images: SourceImage[]; transcription: string | null }>("GET", `/api/sources/${act!.id}`);
      const images = s.images.filter((i) => !opensAsFile(i.mimeType));
      // Ouverte sur l'image de la carte : celle que la proposition vise, quand elle en vise une.
      setViewer({ images, transcription: s.transcription, index: Math.max(0, images.findIndex((i) => i.id === act!.firstImageId)) });
    } catch (e) {
      setError(errorText(e));
    }
  };
  const link = webLink(act?.url ?? null);
  const where = act ? [act.repository, act.callNumber && t("proposals.actCall", { call: act.callNumber }), act.view && t("proposals.actView", { view: act.view })].filter(Boolean).join(" · ") : "";
  return (
    <>
      {doubt && (
        <p className="proposal-doubt">
          <IconAlertTriangle size={16} aria-hidden="true" /> <strong>{t("proposals.doubt")}</strong> {doubt}
        </p>
      )}
      {act ? (
        <div className={`proposal-act${doubt ? " doubtful" : ""}`}>
          {open && act.firstImageId && (
            <button type="button" className="proposal-act-thumb" onClick={() => void showViewer()} title={t("proposals.actShow")}>
              <img src={fileUrl(act.firstImageId)} alt={t("proposals.actAlt", { title: act.title })} loading="lazy" />
            </button>
          )}
          <div className="proposal-act-text">
            <span className="hint">{t("proposals.act")}</span> <strong>{act.title}</strong>
            {where && <span className="hint"> · {where}</span>}
            <div className="proposal-act-links">
              {act.images > 0 && open && (
                <button type="button" className="link" onClick={() => void showViewer()}>
                  <IconZoomIn size={16} /> {t(act.hasTranscription ? "proposals.actShowWithText" : "proposals.actShow")}
                </button>
              )}
              {link && (
                <a href={link} target="_blank" rel="noreferrer">
                  <IconExternalLink size={16} /> {t("proposals.actOnline")}
                </a>
              )}
              {act.images === 0 && !link && <span className="hint">{t("proposals.actNoImage")}</span>}
              {act.images > 0 && !act.firstImageId && open && (
                <span className="hint">
                  <IconFileText size={14} /> {t("proposals.actFileOnly")}
                </span>
              )}
            </div>
            {error && <p className="error">{error}</p>}
          </div>
        </div>
      ) : (
        <>
          {proposed ? (
            <p>
              <a className="act-url-open" href={proposed} target="_blank" rel="noopener noreferrer">
                <IconExternalLink size={16} /> {t("proposals.actOnline")}
              </a>
            </p>
          ) : (
            doubt && <p className="hint">{t("proposals.actUnknown")}</p>
          )}
        </>
      )}
      {viewer && act && (
        <Viewer
          images={viewer.images}
          index={viewer.index}
          title={act.title}
          transcription={viewer.transcription}
          onIndex={(index) => setViewer({ ...viewer, index })}
          onClose={() => setViewer(null)}
          sourceId={act.id}
        />
      )}
    </>
  );
}
