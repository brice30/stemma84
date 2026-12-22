/**
 * Modification sur place, en mode Modifier : un clic sur la date, le lieu, le
 * prénom ou le nom de la fiche le transforme en champ. Entrée enregistre, Échap
 * annule, quitter le champ enregistre si la valeur est valable (sinon le champ
 * reste ouvert avec l'erreur). Tab enregistre et passe à la valeur suivante.
 * Les lecteurs ne voient jamais ce composant : la fiche affiche le texte seul.
 */
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { IconCheck } from "@tabler/icons-react";
import { errorText, t } from "../i18n.ts";

export function InlineField({
  value,
  display,
  label,
  placeholder,
  className,
  title,
  listId,
  validate,
  preview,
  onSave,
}: {
  /** Valeur à modifier, telle qu'on la tape (« 12 mars 1825 », « Lyon »). */
  value: string;
  /** Texte affiché hors saisie (date courte, lieu court) ; vide : le texte d'appel. */
  display: string;
  /** Ce que l'on modifie (« la date »), pour les lecteurs d'écran. */
  label: string;
  /** Texte d'appel quand il n'y a rien (« + date »). */
  placeholder: string;
  className?: string;
  /** Infobulle hors saisie (date ou lieu complets). */
  title?: string;
  /** Liste de propositions (lieux de l'arbre). */
  listId?: string;
  /** Message d'erreur, ou null si la valeur est acceptée. */
  validate?: (text: string) => string | null;
  /** Relecture sous le champ (« → 12 mars 1825 »). */
  preview?: (text: string) => string | null;
  onSave: (text: string) => Promise<unknown>;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(value);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  /** Coche affichée un instant après l'enregistrement. */
  const [done, setDone] = useState(false);
  /** Texte enregistré, montré jusqu'à ce que la fiche relue arrive (pas de retour à l'ancienne valeur). */
  const [shown, setShown] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  /** Échap ou Entrée ont déjà traité la sortie : le blur qui suit ne refait rien. */
  const handled = useRef(false);

  useEffect(() => setShown(null), [display]);
  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => setDone(false), 1000);
    return () => clearTimeout(timer);
  }, [done]);
  useEffect(() => {
    if (editing) {
      input.current?.focus();
      input.current?.select();
    }
  }, [editing]);

  const open = () => {
    setText(value);
    setError("");
    handled.current = false;
    setEditing(true);
  };
  const close = (refocus: boolean) => {
    setEditing(false);
    setError("");
    if (refocus) requestAnimationFrame(() => button.current?.focus());
  };
  /** Enregistre si la valeur a changé et qu'elle est valable ; true si le champ peut se fermer. */
  const commit = async (refocus: boolean): Promise<boolean> => {
    if (busy) return false;
    if (text.trim() === value.trim()) {
      close(refocus);
      return true;
    }
    const problem = validate?.(text) ?? null;
    if (problem) {
      setError(problem);
      return false;
    }
    setBusy(true);
    try {
      await onSave(text.trim());
      setShown(preview?.(text) ?? text.trim());
      setDone(true);
      close(refocus);
      return true;
    } catch (e) {
      setError(errorText(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const keyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    e.stopPropagation();
    if (e.key === "Escape") {
      e.preventDefault();
      handled.current = true;
      close(true);
    } else if (e.key === "Enter") {
      e.preventDefault();
      handled.current = true;
      void commit(true).then((ok) => {
        if (!ok) handled.current = false;
      });
    } else if (e.key === "Tab") {
      // Le focus passe à la valeur suivante ; on enregistre en chemin.
      handled.current = true;
      void commit(false).then((ok) => {
        if (!ok) handled.current = false;
      });
    }
  };

  if (editing) {
    const hint = error || (preview && text.trim() ? preview(text) : null);
    return (
      <span className={`inline-edit ${className ?? ""}`} onClick={(e) => e.stopPropagation()}>
        <input
          ref={input}
          value={text}
          list={listId}
          autoComplete="off"
          aria-label={label}
          aria-invalid={error !== ""}
          disabled={busy}
          onChange={(e) => {
            setText(e.target.value);
            setError("");
          }}
          onKeyDown={keyDown}
          onBlur={() => {
            if (!handled.current) void commit(false);
          }}
        />
        {hint && <span className={error ? "inline-hint error" : "inline-hint date-preview"}>{error || `→ ${hint}`}</span>}
      </span>
    );
  }
  const current = shown ?? display;
  return (
    <button
      ref={button}
      type="button"
      className={`inline-value ${className ?? ""}${current ? "" : " empty"}`}
      title={title ?? t("inline.edit", { what: label })}
      aria-label={`${t("inline.edit", { what: label })}${current ? ` : ${current}` : ""}`}
      onClick={(e) => {
        e.stopPropagation();
        open();
      }}
    >
      {current || placeholder}
      {done && <IconCheck size={13} className="inline-done" aria-hidden="true" />}
    </button>
  );
}
