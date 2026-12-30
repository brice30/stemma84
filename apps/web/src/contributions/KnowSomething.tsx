/**
 * « Je sais quelque chose » : un visiteur (lien de partage ou compte lecteur, si le
 * propriétaire l'a permis) lui écrit ce qu'il sait, depuis une fiche ou l'accueil.
 * Rien n'entre dans l'arbre : le message attend le propriétaire (ContributionsScreen).
 */
import { useEffect, useRef, useState, type FormEvent } from "react";
import { IconMessagePlus } from "@tabler/icons-react";
import { api } from "../api.ts";
import { errorText, t } from "../i18n.ts";

export const TOPICS = ["add", "correct", "document"] as const;
/** Le nom saisi, repris au message suivant tant que l'onglet reste ouvert. */
const SENDER_KEY = "stemma84.contribution.sender";
const lastSender = () => {
  try {
    return sessionStorage.getItem(SENDER_KEY) ?? "";
  } catch {
    return "";
  }
};

export function KnowSomething({ person }: { person?: { id: string; name: string } }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  return (
    <>
      <button ref={button} type="button" className="secondary mode-button" onClick={() => setOpen(true)} title={t("contribute.hint")}>
        <IconMessagePlus size={16} /> {t("contribute.open")}
      </button>
      {open && <ContributionDialog person={person} onClose={close} />}
    </>
  );
}

function ContributionDialog({ person, onClose }: { person?: { id: string; name: string }; onClose: () => void }) {
  const [topic, setTopic] = useState<(typeof TOPICS)[number]>("add");
  const [message, setMessage] = useState("");
  const [sender, setSender] = useState(lastSender);
  const [contact, setContact] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("POST", "/api/contributions", { personId: person?.id, topic, message, sender, contact });
      try {
        sessionStorage.setItem(SENDER_KEY, sender);
      } catch {
        // navigation privée : le nom sera à retaper
      }
      setSent(true);
    } catch (e) {
      setError(errorText(e));
    }
    setBusy(false);
  };
  const cancel = () => (sent || !message.trim() || confirm(t("contribute.discard"))) && onClose();

  return (
    <dialog
      ref={dialog}
      className="card contribute-dialog"
      aria-labelledby="contribute-title"
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
    >
      <h2 id="contribute-title">{person ? t("contribute.about", { name: person.name }) : t("contribute.open")}</h2>
      {sent ? (
        <>
          <p role="status">{t("contribute.sent")}</p>
          <div className="form-buttons">
            <button type="button" className="primary" autoFocus onClick={onClose}>
              {t("contribute.close")}
            </button>
          </div>
        </>
      ) : (
        <form className="edit-form" onSubmit={submit}>
          <p className="hint">{t("contribute.intro")}</p>
          <fieldset className="role-choice">
            <legend>{t("contribute.topic")}</legend>
            {TOPICS.map((k) => (
              <label key={k} className="radio">
                <input type="radio" name="topic" checked={topic === k} onChange={() => setTopic(k)} />
                <span>{t(`contribute.topic.${k}`)}</span>
              </label>
            ))}
          </fieldset>
          <label>
            {t("contribute.message")}
            <textarea value={message} onChange={(e) => setMessage(e.target.value)} required maxLength={4000} rows={6} placeholder={t("contribute.messageExample")} />
          </label>
          <label>
            {t("contribute.sender")}
            <input value={sender} onChange={(e) => setSender(e.target.value)} required maxLength={100} autoComplete="name" />
          </label>
          <label>
            {t("contribute.contact")}
            <input value={contact} onChange={(e) => setContact(e.target.value)} maxLength={200} />
          </label>
          <p className="hint">{t("contribute.privacy")}</p>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <div className="form-buttons">
            <button className="primary" disabled={busy}>
              {t("contribute.send")}
            </button>
            <button type="button" className="secondary" onClick={cancel}>
              {t("common.cancel")}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
