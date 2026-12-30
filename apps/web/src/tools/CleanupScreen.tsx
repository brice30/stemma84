/**
 * Outils → Ménage : les naissances et décès sans source, en double avec un autre
 * qui en a une (à réunir), les sources citées nulle part, les images rattachées à rien
 * et, pour le propriétaire, les fichiers du dossier des médias que l'arbre ne
 * connaît pas. Listes à trier et à cocher ; rien n'est changé sans confirmation.
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { IconGitMerge, IconRefresh, IconTrash } from "@tabler/icons-react";
import { fold } from "@stemma84/core";
import { api } from "../api.ts";
import { dateText, errorText, localeTag, t, type TextKey } from "../i18n.ts";
import { HelpButton } from "../help/HelpButton.tsx";
import { EraseQuestion } from "../media/DeleteMedia.tsx";
import { eventLabel } from "../research/ResearchScreen.tsx";
import { fileUrl, opensAsFile, thumbUrl } from "../sources/SourceImages.tsx";

interface VitalSide {
  id: string;
  date: string | null;
  place: string | null;
  placeDetail: string | null;
}
interface RepeatedVital {
  personId: string;
  person: { surname: string; given: string };
  type: string;
  kept: VitalSide & { sources: { id: string; title: string }[] };
  dropped: VitalSide;
  comparison: "same" | "completes" | "differs";
}
interface UnusedSource {
  id: string;
  title: string;
  kind: string;
  callNumber: string | null;
  repository: string | null;
  addedAt: string;
  images: number;
  transcribed: boolean;
}
interface UnusedMedia {
  id: string;
  path: string;
  fileName: string;
  mimeType: string;
  size: number;
  addedAt: string;
}
interface LooseFile {
  path: string;
  size: number;
}
interface Cleanup {
  events: RepeatedVital[];
  sources: UnusedSource[];
  media: UnusedMedia[];
  files: LooseFile[];
}
interface Column<T> {
  label: TextKey;
  value: (row: T) => string | number;
  show?: (row: T) => ReactNode;
}
/** Lignes dessinées ; les suivantes viennent à la demande, et la sélection porte sur toute la liste filtrée. */
const PAGE = 200;

const day = (iso: string) => new Date(iso).toLocaleDateString(localeTag());
const weight = (bytes: number) => {
  const mb = bytes / 1024 / 1024;
  return mb >= 1 ? t("cleanup.mb", { n: mb.toLocaleString(localeTag(), { maximumFractionDigits: 1 }) }) : t("cleanup.kb", { n: Math.max(1, Math.round(bytes / 1024)).toLocaleString(localeTag()) });
};

const personName = (r: RepeatedVital) => `${r.person.surname} ${r.person.given}`.trim() || t("people.unknownName");
const sideText = (e: VitalSide) => [dateText(e.date) ?? e.date, e.placeDetail, e.place].filter(Boolean).join(", ") || t("cleanup.noDatePlace");

/** `merges` : le bouton réunit les lignes cochées au lieu de les supprimer. */
function Section<T>({ title, intro, empty, rows, idOf, columns, onDelete, merges = false }: { title: string; intro: string; empty: string; rows: T[]; idOf: (row: T) => string; columns: Column<T>[]; onDelete: (rows: T[]) => void; merges?: boolean }) {
  const [sort, setSort] = useState({ column: 0, up: true });
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [limit, setLimit] = useState(PAGE);
  const shown = useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    const value = columns[sort.column]!.value;
    return rows
      .filter((r) => words.length === 0 || words.every((w) => fold(columns.map((c) => c.value(r)).join(" ")).includes(w)))
      .sort((a, b) => {
        const [x, y] = [value(a), value(b)];
        return (sort.up ? 1 : -1) * (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), localeTag(), { numeric: true }));
      });
  }, [rows, query, sort]); // eslint-disable-line react-hooks/exhaustive-deps
  // Seulement ce qui est affiché par la recherche : rien de caché n'est supprimé.
  const selected = shown.filter((r) => picked.has(idOf(r)));
  const all = shown.length > 0 && selected.length === shown.length;
  const toggle = (id: string) => {
    const next = new Set(picked);
    if (!next.delete(id)) next.add(id);
    setPicked(next);
  };
  return (
    <section className="card stack">
      <h2>
        {title} <span className="count">{rows.length.toLocaleString(localeTag())}</span>
      </h2>
      <p className="hint">{rows.length ? intro : empty}</p>
      {rows.length > 0 && (
        <>
          <div className="media-toolbar">
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("cleanup.search")} aria-label={t("cleanup.search")} />
            <button type="button" className={merges ? "primary" : "danger"} disabled={selected.length === 0} onClick={() => onDelete(selected)}>
              {merges ? <IconGitMerge size={16} /> : <IconTrash size={16} />} {t(merges ? "cleanup.merge" : "cleanup.delete", { count: selected.length })}
            </button>
          </div>
          <div className="table-scroll folder-table">
            <table className="table data-table">
              <thead>
                <tr>
                  <th className="narrow center select-cell" scope="col">
                    <input type="checkbox" checked={all} onChange={() => setPicked(all ? new Set() : new Set(shown.map(idOf)))} aria-label={t("cleanup.selectAll")} title={t("cleanup.selectAll")} />
                  </th>
                  {columns.map((c, i) => (
                    <th key={c.label} scope="col" aria-sort={sort.column === i ? (sort.up ? "ascending" : "descending") : undefined}>
                      <button type="button" className="link" onClick={() => setSort({ column: i, up: sort.column === i ? !sort.up : true })}>
                        {t(c.label)} {sort.column === i && <span aria-hidden="true">{sort.up ? "▲" : "▼"}</span>}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.slice(0, limit).map((r) => {
                  const id = idOf(r);
                  return (
                    <tr key={id} className={picked.has(id) ? "selected" : undefined}>
                      <td className="narrow center select-cell">
                        <input type="checkbox" checked={picked.has(id)} onChange={() => toggle(id)} aria-label={t("table.selectRow")} />
                      </td>
                      {columns.map((c) => (
                        <td key={c.label}>{c.show ? c.show(r) : c.value(r)}</td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {shown.length > limit && (
            <button type="button" className="secondary small" onClick={() => setLimit((l) => l + PAGE)}>
              {t("media.more", { count: Math.min(PAGE, shown.length - limit) })}
            </button>
          )}
        </>
      )}
    </section>
  );
}

export function CleanupScreen({ isOwner, onOpenPerson, onOpenSource }: { isOwner: boolean; onOpenPerson: (id: string) => void; onOpenSource: (id: string) => void }) {
  const [data, setData] = useState<Cleanup | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [asking, setAsking] = useState<{ intro: string; body: Record<string, string[]> } | null>(null);
  const load = useCallback(() => api<Cleanup>("GET", "/api/cleanup").then(setData, (e) => setError(errorText(e))), []);
  useEffect(() => void load(), [load]);

  const remove = async (body: Record<string, unknown>) => {
    const done = await api<{ sources: number; media: number; erased: number }>("POST", "/api/cleanup/delete", body);
    setMessage(t("cleanup.done", done));
    setAsking(null);
    await load();
  };
  const now = (question: string, body: Record<string, unknown>) => {
    if (confirm(question)) remove(body).catch((e) => setError(errorText(e)));
  };

  const merge = async (rows: RepeatedVital[]) => {
    const differs = rows.filter((r) => r.comparison === "differs").length;
    if (!confirm([t("cleanup.confirmEvents", { count: rows.length }), differs && t("cleanup.confirmDiffers", { count: differs })].filter(Boolean).join("\n\n"))) return;
    try {
      const done = await api<{ merged: number }>("POST", "/api/cleanup/events", { pairs: rows.map((r) => ({ keptId: r.kept.id, droppedId: r.dropped.id })) });
      setError("");
      setMessage(t("cleanup.merged", { count: done.merged }));
      await load();
    } catch (e) {
      setError(errorText(e));
    }
  };

  if (!data) return error ? <p className="error">{error}</p> : <p className="hint">{t("common.loading")}</p>;
  return (
    <div className="stack cleanup-screen">
      <div className="tracking-head">
        <h1>
          {t("nav.cleanup")} <HelpButton topic="cleanup" />
        </h1>
        <span className="tracking-actions">
          <button type="button" className="secondary" onClick={() => void load()}>
            <IconRefresh size={16} /> {t("cleanup.refresh")}
          </button>
        </span>
      </div>
      <p className="hint">{t("cleanup.intro")}</p>
      {message && <p className="notice">{message}</p>}
      {error && <p className="error">{error}</p>}
      <Section
        merges
        title={t("cleanup.events")}
        intro={t("cleanup.eventsIntro")}
        empty={t("cleanup.eventsNone")}
        rows={data.events}
        idOf={(r) => r.dropped.id}
        columns={[
          { label: "cleanup.person", value: personName, show: (r) => <button type="button" className="link" onClick={() => onOpenPerson(r.personId)}>{personName(r)}</button> },
          { label: "cleanup.event", value: (r) => eventLabel(r.type) },
          {
            label: "cleanup.kept",
            value: (r) => [sideText(r.kept), ...r.kept.sources.map((s) => s.title)].join(" "),
            show: (r) => (
              <>
                {sideText(r.kept)}
                {r.kept.sources.map((s) => (
                  <div key={s.id}>
                    <button type="button" className="link" onClick={() => onOpenSource(s.id)}>{s.title}</button>
                  </div>
                ))}
              </>
            ),
          },
          { label: "cleanup.dropped", value: (r) => sideText(r.dropped) },
          { label: "cleanup.comparison", value: (r) => t(`cleanup.comparison.${r.comparison}`), show: (r) => (r.comparison === "differs" ? <strong>{t("cleanup.comparison.differs")}</strong> : t(`cleanup.comparison.${r.comparison}`)) },
        ]}
        onDelete={(rows) => void merge(rows)}
      />
      <Section
        title={t("cleanup.sources")}
        intro={t("cleanup.sourcesIntro")}
        empty={t("cleanup.sourcesNone")}
        rows={data.sources}
        idOf={(s) => s.id}
        columns={[
          { label: "cleanup.title", value: (s) => s.title, show: (s) => <button type="button" className="link" onClick={() => onOpenSource(s.id)}>{s.title}</button> },
          { label: "cleanup.repository", value: (s) => s.repository ?? "" },
          { label: "cleanup.callNumber", value: (s) => s.callNumber ?? "" },
          { label: "cleanup.images", value: (s) => s.images },
          { label: "cleanup.transcribed", value: (s) => (s.transcribed ? 1 : 0), show: (s) => (s.transcribed ? "✓" : "") },
          { label: "cleanup.added", value: (s) => s.addedAt, show: (s) => day(s.addedAt) },
        ]}
        onDelete={(rows) => {
          const images = rows.reduce((n, s) => n + s.images, 0);
          const body = { sourceIds: rows.map((s) => s.id) };
          if (images > 0) setAsking({ intro: t("cleanup.askSources", { count: rows.length, images }), body });
          else now(t("cleanup.confirmSources", { count: rows.length }), body);
        }}
      />
      <Section
        title={t("cleanup.media")}
        intro={t("cleanup.mediaIntro")}
        empty={t("cleanup.mediaNone")}
        rows={data.media}
        idOf={(m) => m.id}
        columns={[
          {
            label: "cleanup.file",
            value: (m) => m.path,
            show: (m) => (
              <a className="cleanup-file" href={fileUrl(m.id)} target="_blank" rel="noopener">
                {!opensAsFile(m.mimeType) && <img src={thumbUrl(m.id)} alt="" loading="lazy" />} {m.path}
              </a>
            ),
          },
          { label: "cleanup.original", value: (m) => m.fileName },
          { label: "cleanup.size", value: (m) => m.size, show: (m) => weight(m.size) },
          { label: "cleanup.added", value: (m) => m.addedAt, show: (m) => day(m.addedAt) },
        ]}
        onDelete={(rows) => setAsking({ intro: t("erase.media", { count: rows.length }), body: { mediaIds: rows.map((m) => m.id) } })}
      />
      {isOwner && (
        <Section
          title={t("cleanup.files")}
          intro={t("cleanup.filesIntro")}
          empty={t("cleanup.filesNone")}
          rows={data.files}
          idOf={(f) => f.path}
          columns={[
            { label: "cleanup.file", value: (f) => f.path },
            { label: "cleanup.size", value: (f) => f.size, show: (f) => weight(f.size) },
          ]}
          onDelete={(rows) => now(t("cleanup.confirmFiles", { count: rows.length }), { files: rows.map((f) => f.path) })}
        />
      )}
      {asking && <EraseQuestion intro={asking.intro} onCancel={() => setAsking(null)} onAnswer={(eraseFiles) => remove({ ...asking.body, eraseFiles })} />}
    </div>
  );
}
