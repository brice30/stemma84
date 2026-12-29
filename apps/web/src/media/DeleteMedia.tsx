/**
 * Suppression d'images : une seule question pour toute la sélection, « Supprimer
 * aussi le fichier sur le serveur ? ». Non : l'image quitte l'arbre, son fichier
 * reste dans le dossier des médias. Oui : le fichier est effacé, ce que
 * l'historique ne défait pas (une sauvegarde, si).
 *
 * useImageRemoval : la même question pour l'image d'un acte, retirée de cet acte
 * seulement, puis « Remettre l'image ». Sert à la fiche d'une source et à
 * l'événement déplié de la fiche d'une personne.
 */
import { useEffect, useRef, useState } from "react";
import { IconTrash } from "@tabler/icons-react";
import { api, isLimitedToBranch } from "../api.ts";
import { errorText, t } from "../i18n.ts";

/** La question seule ; `onAnswer` fait la suppression. */
export function EraseQuestion({
  intro,
  onAnswer,
  onCancel,
  title = t("erase.title"),
  question = t("erase.question"),
  hint = t("erase.hint"),
  no = t("erase.no"),
  yes = t("erase.yes"),
}: {
  intro: string;
  onAnswer: (eraseFiles: boolean) => Promise<void>;
  onCancel: () => void;
  title?: string;
  question?: string;
  hint?: string;
  no?: string;
  yes?: string;
}) {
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
        <h2 id="erase-title">{title}</h2>
        <p>{intro}</p>
        <p>
          <strong>{question}</strong>
        </p>
        <p className="hint">{hint}</p>
        <div className="erase-answers">
          <button ref={first} type="button" className="secondary" disabled={busy} onClick={() => void answer(false)}>
            {no}
          </button>
          <button type="button" className="secondary danger" disabled={busy} onClick={() => void answer(true)}>
            <IconTrash size={16} /> {yes}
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

/** Image d'un acte à retirer. */
export interface RemovableImage {
  id: string;
  sourceId: string;
  name: string;
}

/** Retirer une image de son acte ; `onDone` reçoit la révision à annuler, ou null si le fichier a été effacé. */
function RemoveImage({ image, onDone, onCancel }: { image: RemovableImage; onDone: (revisionId: string | null) => void; onCancel: () => void }) {
  const { id, sourceId, name } = image;
  /** Les autres actes de la même page, relus au moment de demander. */
  const [otherActs, setOtherActs] = useState<string[]>([]);
  useEffect(() => {
    api<{ images: { id: string; otherActs?: { title: string }[] }[] }>("GET", `/api/sources/${sourceId}`).then(
      (s) => setOtherActs((s.images.find((i) => i.id === id)?.otherActs ?? []).map((a) => a.title)),
      () => {},
    );
  }, [id, sourceId]);
  return (
    <EraseQuestion
      title={t("removeImage.title")}
      question={name}
      intro={otherActs.length ? t("removeImage.introShared", { acts: otherActs.join(", ") }) : t("removeImage.intro")}
      hint={t("removeImage.hint")}
      no={t("removeImage.keep")}
      yes={t("removeImage.erase")}
      onCancel={onCancel}
      onAnswer={async (eraseFile) => {
        const result = await api<{ revisionId: string | null; erased: number }>("POST", `/api/media/${id}/remove`, { eraseFile });
        onDone(result.erased ? null : result.revisionId);
      }}
    />
  );
}

/**
 * Retirer l'image d'un acte, puis la remettre. `ask` pose la question, `clear`
 * efface le message, `view` montre la question et « Remettre l'image ».
 */
export function useImageRemoval(onChanged: () => void) {
  const [asked, setAsked] = useState<RemovableImage | null>(null);
  /** Image tout juste retirée : la révision à annuler (null : fichier effacé, rien à remettre). */
  const [removed, setRemoved] = useState<{ revisionId: string | null } | null>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const clear = () => {
    setRemoved(null);
    setMessage(null);
  };
  const undo = async () => {
    if (!removed?.revisionId) return;
    try {
      await api("POST", `/api/revisions/${removed.revisionId}/undo`, {});
      setMessage({ text: t("removeImage.undone"), error: false });
    } catch (e) {
      setMessage({ text: errorText(e), error: true });
    }
    setRemoved(null);
    onChanged();
  };
  const view = (
    <>
      {asked && (
        <RemoveImage
          image={asked}
          onCancel={() => setAsked(null)}
          onDone={(revisionId) => {
            setAsked(null);
            setMessage(null);
            setRemoved({ revisionId });
            onChanged();
          }}
        />
      )}
      {removed && (
        <p className="notice" role="status">
          {t(removed.revisionId ? "removeImage.done" : "removeImage.erased")}{" "}
          {removed.revisionId && !isLimitedToBranch() && (
            <button type="button" className="link" onClick={() => void undo()}>
              {t("removeImage.undo")}
            </button>
          )}
        </p>
      )}
      {message && <p className={message.error ? "error" : "notice"}>{message.text}</p>}
    </>
  );
  return { ask: setAsked, clear, view };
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
