/**
 * Photo d'une personne dans l'en-tête de la fiche : la photo si elle existe,
 * sinon les initiales. En mode « Modifier », de quoi choisir une photo ou la
 * retirer. Un clic sur la photo l'ouvre en grand dans un nouvel onglet.
 */
import { apiUrl } from "../treeBase.ts";
import { useRef, useState } from "react";
import { IconPhotoPlus, IconTrash } from "@tabler/icons-react";
import { api } from "../api.ts";
import { errorText, t } from "../i18n.ts";

/** Taille maximale acceptée par le serveur (10 Mo). */
const MAX_BYTES = 10 * 1024 * 1024;

/** Photo d'origine, puis sa petite copie (partout où elle est montrée en vignette). */
const originalUrl = (mediaId: string) => apiUrl(`/api/media/${mediaId}/file`);
export const portraitUrl = (mediaId: string) => apiUrl(`/api/media/${mediaId}/thumb`);

/** Lit un fichier choisi en « data URL » (base64), comme le serveur l'attend. */
const readAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

export function Portrait({
  name,
  personId,
  portraitId,
  initials,
  sex,
  changing,
  onChanged,
}: {
  /** Nom de la personne, texte de remplacement de la photo. */
  name: string;
  personId: string;
  portraitId: string | null;
  initials: string;
  sex: string;
  changing: boolean;
  onChanged: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const send = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    if (file.size > MAX_BYTES) return setError(t("error.too_large"));
    setBusy(true);
    try {
      await api("PUT", `/api/persons/${personId}/portrait`, { data: await readAsDataUrl(file), fileName: file.name });
      onChanged();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  const remove = async () => {
    if (!confirm(t("portrait.confirmRemove"))) return;
    setBusy(true);
    try {
      await api("DELETE", `/api/persons/${personId}/portrait`, {});
      onChanged();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="portrait">
      {portraitId ? (
        <a href={originalUrl(portraitId)} target="_blank" rel="noopener" title={t("portrait.open")}>
          <img className="avatar photo" src={portraitUrl(portraitId)} alt={t("portrait.alt", { name })} />
        </a>
      ) : (
        <span className={`avatar sex-${sex}`}>{initials}</span>
      )}
      {changing && (
        <div className="portrait-actions">
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => void send(e.target.files?.[0])} />
          <button type="button" className="icon-button" onClick={() => input.current?.click()} disabled={busy} title={t(portraitId ? "portrait.change" : "portrait.add")} aria-label={t(portraitId ? "portrait.change" : "portrait.add")}>
            <IconPhotoPlus size={16} />
          </button>
          {portraitId && (
            <button type="button" className="icon-button" onClick={() => void remove()} disabled={busy} title={t("portrait.remove")} aria-label={t("portrait.remove")}>
              <IconTrash size={16} />
            </button>
          )}
        </div>
      )}
      {error && <p className="error small">{error}</p>}
    </div>
  );
}
