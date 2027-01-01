/**
 * Choisir une image déjà dans l'arbre pour un acte (au lieu d'en envoyer une
 * nouvelle) : la médiathèque en vignettes, avec une recherche dans le nom du
 * fichier, le titre de l'acte, les personnes et la vue.
 *
 * L'image choisie reste dans son acte : une copie est rangée dans la source
 * visée, sous le nom de cet acte (POST /api/sources/:id/images/reuse), comme
 * pour une page qui porte plusieurs actes. Pour un lieu (forPlace), toutes les
 * images sont proposées, et rien n'est copié.
 */
import { useEffect, useMemo, useState } from "react";
import { IconCheck, IconFile, IconSearch, IconX } from "@tabler/icons-react";
import { fold } from "@stemma84/core";
import { api } from "../api.ts";
import { errorText, t } from "../i18n.ts";
import { opensAsFile, thumbUrl } from "../sources/SourceImages.tsx";
import { useRowsOnScroll } from "./useRowsOnScroll.ts";

interface MediaItem {
  id: string;
  kind: "act" | "portrait" | "place";
  fileName: string;
  mimeType: string;
  source: { id: string; title: string; view: string | null } | null;
  people: { surname: string; given: string }[];
  places: { id: string; name: string; kind: string | null; title: string | null }[];
}


export function MediaPicker({
  excludeSourceId,
  forPlace,
  busy,
  onPick,
  onCancel,
}: {
  /** Les images déjà dans cette source ne sont pas proposées. */
  excludeSourceId?: string;
  /** Choisir pour ce lieu : toute image de l'arbre qu'il n'a pas déjà. */
  forPlace?: string;
  busy: boolean;
  onPick: (mediaId: string, fileName: string) => void;
  onCancel: () => void;
}) {
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  useEffect(() => {
    api<MediaItem[]>("GET", "/api/media")
      .then((list) => setItems(list.filter((m) => (forPlace ? !m.places.some((p) => p.id === forPlace) : m.kind === "act" && m.source?.id !== excludeSourceId))))
      .catch((e: unknown) => setError(errorText(e)));
  }, [excludeSourceId, forPlace]);

  const shown = useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    if (!items || words.length === 0) return items ?? [];
    return items.filter((m) => {
      const text = fold([m.fileName, m.source?.title ?? "", m.source?.view ?? "", ...m.people.map((p) => `${p.given} ${p.surname}`), ...m.places.map((p) => `${p.name} ${p.kind ?? ""} ${p.title ?? ""}`)].join(" "));
      return words.every((w) => text.includes(w));
    });
  }, [items, query]);
  const list = useRowsOnScroll(shown.length);

  return (
    <div className="media-picker card">
      <div className="media-picker-head">
        <strong>{t("picker.title")}</strong>
        <button type="button" className="icon-button" onClick={onCancel} title={t("picker.cancel")} aria-label={t("picker.cancel")}>
          <IconX size={16} />
        </button>
      </div>
      <p className="hint">{t(forPlace ? "picker.hintPlace" : "picker.hint")}</p>
      <label className="media-picker-search">
        <IconSearch size={16} />
        <input
          type="search"
          autoFocus
          value={query}
          placeholder={t("picker.search")}
          onChange={(e) => {
            setQuery(e.target.value);
            list.reset();
          }}
        />
      </label>
      {error && <p className="error">{error}</p>}
      {!items && !error && <p className="hint">{t("picker.loading")}</p>}
      {items && shown.length === 0 && <p className="hint">{t(items.length === 0 ? (forPlace ? "picker.emptyPlace" : "picker.empty") : "picker.noMatch")}</p>}
      {shown.length > 0 && (
        <ul className="media-picker-grid" ref={list.grid}>
          {shown.slice(0, list.limit).map((m) => (
            <li key={m.id}>
              <button type="button" className="media-picker-item" disabled={busy} onClick={() => onPick(m.id, m.fileName)} title={t("picker.choose")}>
                <span className="source-thumb">{opensAsFile(m.mimeType) ? <IconFile size={36} /> : <img src={thumbUrl(m.id)} alt="" loading="lazy" />}</span>
                <span className="media-picker-caption">
                  {m.source?.title ?? (m.kind === "portrait" ? m.people.map((p) => `${p.given} ${p.surname}`).join(", ") : m.places[0] && [m.places[0].name, m.places[0].title].filter(Boolean).join(", ")) ?? m.fileName}
                  {m.source?.view && <span className="hint"> · {t("sourceImages.viewShort", { view: m.source.view })}</span>}
                </span>
                <span className="media-picker-choose">
                  <IconCheck size={14} /> {t("picker.choose")}
                </span>
              </button>
            </li>
          ))}
          {shown.length > list.limit && (
            <li ref={list.end} className="list-end">
              <button type="button" className="secondary small" onClick={list.more}>
                {t("picker.more", { count: shown.length - list.limit })}
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
