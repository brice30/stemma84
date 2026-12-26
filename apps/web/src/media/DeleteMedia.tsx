/**
 * Suppression d'images : une seule question pour toute la sélection, « Supprimer
 * aussi le fichier sur le serveur ? ». Non : l'image quitte l'arbre, son fichier
 * reste dans le dossier des médias. Oui : le fichier est effacé, ce que
 * l'historique ne défait pas (une sauvegarde, si).
 */
import { useEffect, useRef, useState } from "react";
import { IconTrash } from "@tabler/icons-react";
import { api } from "../api.ts";
import { errorText, t } from "../i18n.ts";

/** La question seule ; `onAnswer` fait la suppression. */
export function EraseQuestion({ intro, onAnswer, onCancel }: { intro: string; onAnswer: (eraseFiles: boolean) => Promise<void>; onCancel: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    first.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onCancel();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const answer = async (erase: boolean) => {
    setBusy(true);
    setError("");
    try {
      await onAnswer(erase);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };
  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && !busy && onCancel()}>
      <div className="modal card stack" role="dialog" aria-modal="true" aria-labelledby="erase-title">
        <h2 id="erase-title">{t("erase.title")}</h2>
        <p>{intro}</p>
        <p>
          <strong>{t("erase.question")}</strong>
        </p>
        <p className="hint">{t("erase.hint")}</p>
        <div className="erase-answers">
          <button ref={first} type="button" className="secondary" disabled={busy} onClick={() => void answer(false)}>
            {t("erase.no")}
          </button>
          <button type="button" className="danger" disabled={busy} onClick={() => void answer(true)}>
            <IconTrash size={16} /> {t("erase.yes")}
          </button>
          <button type="button" className="link" disabled={busy} onClick={onCancel}>
            {t("common.cancel")}
          </button>
        </div>
        {error && <p className="error">{error}</p>}
      </div>
    </div>
  );
}

export function DeleteMedia({ ids, onDone, onCancel }: { ids: string[]; onDone: () => void; onCancel: () => void }) {
  return (
    <EraseQuestion
      intro={t("erase.media", { count: ids.length })}
      onCancel={onCancel}
      onAnswer={async (eraseFiles) => {
        await api("POST", "/api/media/delete", { ids, eraseFiles });
        onDone();
      }}
    />
  );
}
