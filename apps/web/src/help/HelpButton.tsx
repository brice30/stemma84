/**
 * Aide intégrée : un petit bouton « ? » à côté du titre de chaque écran (et de
 * chaque onglet des réglages) ouvre une fenêtre qui explique l'écran pas à pas.
 *
 * Les textes sont dans i18n.ts (clés help.<sujet>.title et help.<sujet>.body),
 * écrits dans une mise en forme très simple, lue par RichText :
 *   - un paragraphe par bloc séparé d'une ligne vide ;
 *   - « - texte » : puce ; « 1. texte » : étape numérotée ;
 *   - « ## Titre » : intertitre ;
 *   - **gras** et `code` dans une ligne.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { IconX } from "@tabler/icons-react";
import { t, type TextKey } from "../i18n.ts";

export type HelpTopic =
  | "dashboard"
  | "givenNames"
  | "people"
  | "person"
  | "tree"
  | "treePrint"
  | "sources"
  | "source"
  | "deed"
  | "actEntry"
  | "media"
  | "places"
  | "research"
  | "census"
  | "searchLog"
  | "roadmap"
  | "entourage"
  | "corrections"
  | "proposals"
  | "contributions"
  | "history"
  | "chronology"
  | "checks"
  | "cleanup"
  | "gedcom"
  | "calendar"
  | "story"
  | "settings.backups"
  | "settings.storage"
  | "settings.trees"
  | "settings.about"
  | "settings.accounts"
  | "settings.tokens"
  | "settings.dictionaries"
  | "settings.display"
  | "settings.places"
  | "settings.security"
  | "settings.devices"
  | "settings.sync"
  | "settings.activity";

/** Ligne avec **gras** et `code`. */
function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const pattern = /\*\*(.+?)\*\*|`(.+?)`/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = pattern.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(
      m[1] !== undefined ? (
        <strong key={`${key}-${i++}`}>{m[1]}</strong>
      ) : (
        <code key={`${key}-${i++}`}>{m[2]}</code>
      ),
    );
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** Texte d'aide mis en forme (voir l'en-tête du fichier), lu ligne par ligne. */
export function RichText({ text }: { text: string }) {
  type Block = { kind: "p" | "ul" | "ol" | "h"; lines: string[] };
  const blocks: Block[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    const kind: Block["kind"] | null = line === "" ? null : line.startsWith("## ") ? "h" : /^- /.test(line) ? "ul" : /^\d+\. /.test(line) ? "ol" : "p";
    const prev = blocks[blocks.length - 1];
    if (kind === null) {
      if (prev) blocks.push({ kind: "p", lines: [] }); // ligne vide : nouveau paragraphe
    } else if (prev && prev.kind === kind && kind !== "h") prev.lines.push(line);
    else blocks.push({ kind, lines: [line] });
  }
  return (
    <>
      {blocks
        .filter((b) => b.lines.length > 0)
        .map((block, b) => {
          if (block.kind === "h") return <h3 key={b}>{inline(block.lines[0]!.slice(3), `${b}`)}</h3>;
          if (block.kind === "ul")
            return (
              <ul key={b}>
                {block.lines.map((l, i) => (
                  <li key={i}>{inline(l.slice(2), `${b}-${i}`)}</li>
                ))}
              </ul>
            );
          if (block.kind === "ol")
            return (
              <ol key={b} start={Number(/^(\d+)\./.exec(block.lines[0]!)![1])}>
                {block.lines.map((l, i) => (
                  <li key={i}>{inline(l.replace(/^\d+\. /, ""), `${b}-${i}`)}</li>
                ))}
              </ol>
            );
          return <p key={b}>{inline(block.lines.join(" "), `${b}`)}</p>;
        })}
    </>
  );
}

/** Le bouton « ? » et sa fenêtre d'aide. */
export function HelpButton({ topic }: { topic: HelpTopic }) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const title = t(`help.${topic}.title` as TextKey);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <>
      <button
        type="button"
        className="help-button"
        onClick={() => setOpen(true)}
        title={t("help.open", { title })}
        aria-label={t("help.open", { title })}
        aria-haspopup="dialog"
      >
        ?
      </button>
      {createPortal(
        <dialog
          ref={dialog}
          className="help-dialog"
          aria-labelledby={`help-${topic}`}
          onClose={() => setOpen(false)}
          onClick={(e) => {
            // Un clic sur le fond (hors de la fenêtre) ferme l'aide.
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          {open && (
            <div className="help-content">
              <div className="help-head">
                <h2 id={`help-${topic}`}>{title}</h2>
                <button
                  type="button"
                  className="icon-button"
                  onClick={() => setOpen(false)}
                  aria-label={t("help.close")}
                  title={t("help.close")}
                >
                  <IconX size={18} />
                </button>
              </div>
              <div className="help-body">
                <RichText text={t(`help.${topic}.body` as TextKey)} />
              </div>
              <div className="form-buttons">
                <button
                  type="button"
                  className="secondary"
                  onClick={() => setOpen(false)}
                >
                  {t("help.close")}
                </button>
              </div>
            </div>
          )}
        </dialog>,
        // Hors du titre où se trouve le bouton : la fenêtre ne fait pas partie du titre.
        document.body,
      )}
    </>
  );
}
