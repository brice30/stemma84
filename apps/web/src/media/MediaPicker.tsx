/**
 * Choisir une image déjà dans l'arbre pour un acte (au lieu d'en envoyer une
 * nouvelle) : la médiathèque en vignettes, avec une recherche dans le nom du
 * fichier, le titre de l'acte, les personnes et la vue.
 *
 * L'image choisie reste dans son acte : une copie est rangée dans la source
 * visée, sous le nom de cet acte (POST /api/sources/:id/images/reuse), comme
 * pour une page qui porte plusieurs actes.
 */
import { useEffect, useMemo, useState } from "react";
import { IconCheck, IconFile, IconSearch, IconX } from "@tabler/icons-react";
import { fold } from "@stemma84/core";
import { api } from "../api.ts";
import { errorText, t } from "../i18n.ts";
import { opensAsFile, thumbUrl } from "../sources/SourceImages.tsx";
import { useAutoMore } from "./useAutoMore.ts";

interface MediaItem {
  id: string;
  kind: "act" | "portrait";
  fileName: string;
  mimeType: string;
  source: { id: string; title: string; view: string | null } | null;
  people: { surname: string; given: string }[];
}

const PAGE = 60;

export function MediaPicker({
  excludeSourceId,
  busy,
  onPick,
  onCancel,
}: {
  /** Les images déjà dans cette source ne sont pas proposées. */
  excludeSourceId?: string;
  busy: boolean;
  onPick: (mediaId: string) => void;
  onCancel: () => void;
}) {
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);
  useEffect(() => {
    api<MediaItem[]>("GET", "/api/media")
      .then((list) => setItems(list.filter((m) => m.kind === "act" && m.source?.id !== excludeSourceId)))
      .catch((e: unknown) => setError(errorText(e)));
  }, [excludeSourceId]);

  const shown = useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    if (!items || words.length === 0) return items ?? [];
    return items.filter((m) => {
      const text = fold([m.fileName, m.source?.title ?? "", m.source?.view ?? "", ...m.people.map((p) => `${p.given} ${p.surname}`)].join(" "));
      return words.every((w) => text.includes(w));
    });
  }, [items, query]);
  const more = useAutoMore<HTMLButtonElement>(shown.length > limit ? limit : 0, () => setLimit((l) => l + PAGE));

  return (
    <div className="media-picker card">
      <div className="media-picker-head">
        <strong>{t("picker.title")}</strong>
        <button type="button" className="icon-button" onClick={onCancel} title={t("picker.cancel")} aria-label={t("picker.cancel")}>
          <IconX size={16} />
        </button>
      </div>
      <p className="hint">{t("picker.hint")}</p>
      <label className="media-picker-search">
        <IconSearch size={16} />
        <input
          type="search"
          autoFocus
          value={query}
          placeholder={t("picker.search")}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(PAGE);
          }}
        />
      </label>
      {error && <p className="error">{error}</p>}
      {!items && !error && <p className="hint">{t("picker.loading")}</p>}
      {items && shown.length === 0 && <p className="hint">{t(items.length === 0 ? "picker.empty" : "picker.noMatch")}</p>}
      {shown.length > 0 && (
        <ul className="media-picker-grid">
          {shown.slice(0, limit).map((m) => (
            <li key={m.id}>
              <button type="button" className="media-picker-item" disabled={busy} onClick={() => onPick(m.id)} title={t("picker.choose")}>
                <span className="source-thumb">{opensAsFile(m.mimeType) ? <IconFile size={36} /> : <img src={thumbUrl(m.id)} alt="" loading="lazy" />}</span>
                <span className="media-picker-caption">
                  {m.source?.title ?? m.fileName}
                  {m.source?.view && <span className="hint"> · {t("sourceImages.viewShort", { view: m.source.view })}</span>}
                </span>
                <span className="media-picker-choose">
                  <IconCheck size={14} /> {t("picker.choose")}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {shown.length > limit && (
        <button ref={more} type="button" className="secondary small" onClick={() => setLimit((l) => l + PAGE)}>
          {t("picker.more", { count: shown.length - limit })}
        </button>
      )}
    </div>
  );
}
