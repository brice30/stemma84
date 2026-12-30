/**
 * Choisir un fichier du dossier d'import du serveur comme image d'un acte : la
 * liste des fichiers, avec une recherche dans leur nom, et en tête ceux que leur
 * nom désigne pour cet acte (importFiles.ts). « Voir » ouvre le fichier dans un
 * autre onglet ; les images ne sont pas chargées ici, elles pèsent plusieurs Mo.
 */
import { useState } from "react";
import { IconCheck, IconExternalLink, IconSearch, IconX } from "@tabler/icons-react";
import { fold, type ImportSuggestion } from "@stemma84/core";
import { formatDateTime, t } from "../i18n.ts";
import { importFileUrl, type ImportFile } from "./importFiles.ts";

const SHOWN = 100;

export function ImportPicker({
  files,
  suggestions,
  busy,
  hint,
  onPick,
  onCancel,
}: {
  files: ImportFile[];
  suggestions: ImportSuggestion[];
  busy: boolean;
  /** Ce que devient le fichier choisi. */
  hint: string;
  onPick: (path: string) => void;
  onCancel: () => void;
}) {
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(SHOWN);
  const reasons = new Map(suggestions.map((s) => [s.path, s.reason]));
  const words = fold(query).split(/\s+/).filter(Boolean);
  const matching = files.filter((f) => words.every((w) => fold(f.path).includes(w)));
  const shown = [...suggestions.flatMap((s) => matching.filter((f) => f.path === s.path)), ...matching.filter((f) => !reasons.has(f.path))];

  return (
    <div className="media-picker import-picker card">
      <div className="media-picker-head">
        <strong>{t("importPicker.title")}</strong>
        <button type="button" className="icon-button" onClick={onCancel} title={t("picker.cancel")} aria-label={t("picker.cancel")}>
          <IconX size={16} />
        </button>
      </div>
      <p className="hint">{hint}</p>
      <label className="media-picker-search">
        <IconSearch size={16} />
        <input
          type="search"
          autoFocus
          value={query}
          placeholder={t("importPicker.search")}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(SHOWN);
          }}
          // Dans un formulaire, Entrée enregistrerait la page.
          onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
        />
      </label>
      {shown.length === 0 && <p className="hint">{t(files.length === 0 ? "importPicker.empty" : "importPicker.noMatch")}</p>}
      {shown.length > 0 && (
        <ul className="import-picker-list">
          {shown.slice(0, limit).map((f) => (
            <li key={f.path} className={reasons.has(f.path) ? "suggested" : undefined}>
              <span className="import-picker-name">
                {f.path}
                <span className="hint">
                  {reasons.has(f.path) && <strong>{t(`importPicker.reason.${reasons.get(f.path)!}`)} · </strong>}
                  {formatDateTime(f.modifiedAt)}
                  {f.proposed && ` · ${t("importPicker.proposed")}`}
                </span>
              </span>
              <a href={importFileUrl(f.path)} target="_blank" rel="noopener" title={t("importPicker.view")} aria-label={`${t("importPicker.view")} : ${f.path}`}>
                <IconExternalLink size={16} />
              </a>
              <button type="button" className="secondary small" disabled={busy} onClick={() => onPick(f.path)} aria-label={`${t("picker.choose")} : ${f.path}`}>
                <IconCheck size={14} /> {t("picker.choose")}
              </button>
            </li>
          ))}
        </ul>
      )}
      {shown.length > limit && (
        <button type="button" className="secondary small" onClick={() => setLimit(limit + SHOWN)}>
          {t("picker.more", { count: shown.length - limit })}
        </button>
      )}
    </div>
  );
}
