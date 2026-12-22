/**
 * Affichage et saisie d'une note mise en forme (gras, italique, listes, liens).
 * La forme du texte est décrite dans format.ts ; rien n'est inséré comme HTML.
 */
import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { IconBold, IconItalic, IconLink, IconList, IconListNumbers } from "@tabler/icons-react";
import { t } from "../i18n.ts";
import { noteSource, parseNote, shortUrl, type Inline } from "./format.ts";

function inlines(list: Inline[], key: string): ReactNode[] {
  return list.map((item, i) => {
    const k = `${key}-${i}`;
    switch (item.kind) {
      case "text":
        return item.text;
      case "strong":
        return <strong key={k}>{inlines(item.children, k)}</strong>;
      case "em":
        return <em key={k}>{inlines(item.children, k)}</em>;
      case "link": {
        // Une adresse seule s'affiche raccourcie (le site), l'adresse complète au survol.
        const bare = item.children.length === 1 && item.children[0]!.kind === "text" && item.children[0]!.text === item.href;
        return (
          <a key={k} href={item.href} target="_blank" rel="noreferrer" title={item.href}>
            {bare ? shortUrl(item.href) : inlines(item.children, k)}
          </a>
        );
      }
    }
  });
}

/** Une note affichée avec sa mise en forme ; `className` s'ajoute à « note-text ». */
export function NoteText({ text, className }: { text: string | null | undefined; className?: string }) {
  const blocks = parseNote(noteSource(text));
  if (blocks.length === 0) return null;
  return (
    <div className={`note-text${className ? ` ${className}` : ""}`}>
      {blocks.map((b, i) => {
        const key = String(i);
        if (b.kind === "heading") return <h4 key={key}>{inlines(b.content, key)}</h4>;
        if (b.kind === "list") {
          const items = b.items.map((item, j) => <li key={j}>{inlines(item, `${key}-${j}`)}</li>);
          return b.ordered ? <ol key={key}>{items}</ol> : <ul key={key}>{items}</ul>;
        }
        return (
          <p key={key}>
            {b.lines.map((line, j) => (
              <span key={j}>
                {j > 0 && <br />}
                {inlines(line, `${key}-${j}`)}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}

/**
 * Zone de saisie d'une note avec une petite barre : gras, italique, liste à puces,
 * liste numérotée, lien. Ctrl+B et Ctrl+I (Cmd sur Mac et iPad) marchent aussi.
 * La valeur est le texte avec ses marques (**gras**, *italique*, - liste…).
 */
export function NoteEditor({
  value,
  onChange,
  rows = 4,
  autoFocus,
  label,
}: {
  value: string;
  onChange: (text: string) => void;
  rows?: number;
  autoFocus?: boolean;
  /** Nom du champ, pour les lecteurs d'écran (la barre le reprend). */
  label?: string;
}) {
  const area = useRef<HTMLTextAreaElement>(null);

  /** Remplace la sélection par ce que donne `make`, puis resélectionne le texte touché. */
  const edit = (make: (selected: string) => { text: string; selectFrom: number; selectTo: number }) => {
    const el = area.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const { text, selectFrom, selectTo } = make(value.slice(start, end));
    onChange(value.slice(0, start) + text + value.slice(end));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + selectFrom, start + selectTo);
    });
  };
  const surround = (mark: string) =>
    edit((selected) => {
      // Les espaces sélectionnés restent hors des marques : « **mot** », pas « **mot **».
      const lead = /^\s*/.exec(selected)![0];
      const trail = /\s*$/.exec(selected)![0];
      const body = selected.trim() || t("notes.sample");
      const text = `${lead}${mark}${body}${mark}${trail}`;
      return { text, selectFrom: lead.length + mark.length, selectTo: lead.length + mark.length + body.length };
    });
  /** Liste : chaque ligne de la sélection (ou la ligne du curseur) reçoit sa marque, ou la perd. */
  const list = (ordered: boolean) => {
    const el = area.current;
    if (!el) return;
    const lineStart = value.lastIndexOf("\n", el.selectionStart - 1) + 1;
    const nextBreak = value.indexOf("\n", Math.max(el.selectionEnd, el.selectionStart));
    const lineEnd = nextBreak < 0 ? value.length : nextBreak;
    const lines = value.slice(lineStart, lineEnd).split("\n");
    const marked = ordered ? /^\s*\d{1,3}[.)]\s+/ : /^\s*[-*•]\s+/;
    const all = lines.every((l) => marked.test(l));
    const changed = lines.map((l, i) => (all ? l.replace(marked, "") : `${ordered ? `${i + 1}.` : "-"} ${l.replace(/^\s*([-*•]|\d{1,3}[.)])\s+/, "")}`)).join("\n");
    onChange(value.slice(0, lineStart) + changed + value.slice(lineEnd));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(lineStart, lineStart + changed.length);
    });
  };
  const link = () => {
    const el = area.current;
    if (!el) return;
    const url = prompt(t("notes.linkPrompt"), "https://")?.trim();
    if (!url || !/^https?:\/\/\S+$/i.test(url)) return;
    edit((selected) => {
      const body = selected.trim() || t("notes.linkText");
      return { text: `[${body}](${url})`, selectFrom: 1, selectTo: 1 + body.length };
    });
  };
  const keyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
    const key = e.key.toLowerCase();
    if (key === "b") surround("**");
    else if (key === "i") surround("*");
    else return;
    e.preventDefault();
  };
  const tools: [string, ReactNode, () => void, string?][] = [
    [t("notes.bold"), <IconBold size={16} />, () => surround("**"), "Ctrl+B"],
    [t("notes.italic"), <IconItalic size={16} />, () => surround("*"), "Ctrl+I"],
    [t("notes.bullets"), <IconList size={16} />, () => list(false)],
    [t("notes.numbers"), <IconListNumbers size={16} />, () => list(true)],
    [t("notes.link"), <IconLink size={16} />, link],
  ];
  return (
    <div className="note-editor">
      <div className="note-tools" role="toolbar" aria-label={label ? `${t("notes.tools")} : ${label}` : t("notes.tools")}>
        {tools.map(([name, icon, act, keys]) => (
          <button
            key={name}
            type="button"
            className="icon-button"
            title={keys ? `${name} (${keys})` : name}
            aria-label={name}
            aria-keyshortcuts={keys?.replace("Ctrl", "Control")}
            // Le clic ne doit pas faire perdre la sélection de la zone de texte.
            onMouseDown={(e) => e.preventDefault()}
            onClick={act}
          >
            {icon}
          </button>
        ))}
      </div>
      <textarea ref={area} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={keyDown} autoFocus={autoFocus} aria-label={label} />
    </div>
  );
}

/** Champ de formulaire pour une note : le nom du champ, puis la zone de saisie et sa barre. */
export function NoteField({
  label,
  value,
  onChange,
  rows,
  wide = true,
  autoFocus,
}: {
  label: string;
  value: string;
  onChange: (text: string) => void;
  rows?: number;
  wide?: boolean;
  autoFocus?: boolean;
}) {
  return (
    <div className={`note-field${wide ? " wide" : ""}`}>
      <span className="note-field-label">{label}</span>
      <NoteEditor value={value} onChange={onChange} rows={rows} autoFocus={autoFocus} label={label} />
    </div>
  );
}
