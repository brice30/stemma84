/**
 * Sources screen: every source of the tree on the left (search on the title,
 * the call number and the repository), the selected source on the right with
 * what cites it. Owners and editors change or delete it, and create new ones.
 * Filtres du catalogue : sans transcription, sans image, sans cote, non citées,
 * privées ; repères T (transcription) et M (images) sur chaque ligne, ou les
 * signes choisis dans Réglages → Affichage (voir flags.ts).
 * « Transcrire » ouvre l'image et le texte côte à côte (Viewer).
 */
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { IconBook2, IconExternalLink, IconLock, IconPencil, IconPlus, IconSearch, IconWriting } from "@tabler/icons-react";
import { api } from "../api.ts";
import { NoteText } from "../notes/NoteText.tsx";
import { errorText, hasText, t } from "../i18n.ts";
import { Buttons, useSave } from "../people/editing.tsx";
import { draftOf, emptySource, SourceFields, sourceBody, withTitle, type SourceSummary } from "./forms.tsx";
import { opensAsFile, SourceImages, Viewer, type SourceImage } from "./SourceImages.tsx";
import { readSourceFlags } from "./flags.ts";
import { HelpButton } from "../help/HelpButton.tsx";

const FILTERS = ["all", "noTranscription", "noImage", "noCallNumber", "unused", "private"] as const;
type Filter = (typeof FILTERS)[number];
const keep: Record<Filter, (s: SourceSummary) => boolean> = {
  all: () => true,
  noTranscription: (s) => !s.hasTranscription,
  noImage: (s) => s.images === 0,
  noCallNumber: (s) => !s.callNumber,
  unused: (s) => s.citations === 0,
  private: (s) => s.isPrivate,
};

interface SourceDetail extends Record<string, unknown> {
  id: string;
  title: string;
  titleAuto: boolean;
  titleOriginal: string | null;
  standardTitle: string | null;
  kind: string;
  callNumber: string | null;
  view: string | null;
  recordNumber: string | null;
  documentDateText: string | null;
  url: string | null;
  transcription: string | null;
  certainty: number;
  nature: string;
  author: string | null;
  document: string | null;
  classification: string | null;
  notes: string | null;
  isPrivate: boolean;
  repositoryId: string | null;
  repository: string | null;
  repositoryEmail?: string | null;
  images: SourceImage[];
  /** Ordre attendu des images d'après leurs noms, quand il diffère (sinon null). */
  imageOrder?: string[] | null;
  citations: {
    id: string;
    quality: number;
    evidence: string;
    note: string | null;
    eventType: string | null;
    eventLabel: string | null;
    eventDate: string | null;
    people: { id: string; name: string }[];
  }[];
}

const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function SourcesScreen({ initialId, canEdit, onOpenPerson }: { initialId?: string; canEdit: boolean; onOpenPerson: (id: string) => void }) {
  const [sources, setSources] = useState<SourceSummary[] | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [flags] = useState(readSourceFlags);
  const [selectedId, setSelectedId] = useState<string | null>(initialId ?? null);
  const [creating, setCreating] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    api<SourceSummary[]>("GET", "/api/sources")
      .then(setSources)
      .catch((e) => setError(errorText(e)));
  }, [version]);
  useEffect(() => {
    if (initialId) requestAnimationFrame(() => document.getElementById(`source-${initialId}`)?.scrollIntoView({ block: "nearest" }));
  }, [initialId, sources]);

  const shown = useMemo(() => {
    if (!sources) return [];
    const q = fold(query.trim());
    return sources.filter((s) => keep[filter](s) && (!q || fold(`${s.title} ${s.callNumber ?? ""} ${s.repository ?? ""} ${s.repositoryCode ?? ""}`).includes(q)));
  }, [sources, query, filter]);

  if (error) return <p className="error">{error}</p>;
  if (!sources) return <p className="hint">{t("common.loading")}</p>;
  const refresh = () => setVersion((v) => v + 1);

  return (
    <div className="people">
      <div className="card people-list">
        <label className="people-search">
          <IconSearch size={18} />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("sources.search")} aria-label={t("sources.search")} />
          <HelpButton topic="sources" />
        </label>
        <select className="sources-filter" value={filter} onChange={(e) => setFilter(e.target.value as Filter)} aria-label={t("sources.filter")}>
          {FILTERS.map((f) => (
            <option key={f} value={f}>
              {t(`sources.filter.${f}`)} ({sources.filter(keep[f]).length})
            </option>
          ))}
        </select>
        <div className="people-count">
          {t("sources.count", { shown: shown.length, total: sources.length })}
          {canEdit && (
            <button className="link" onClick={() => setCreating(true)}>
              <IconPlus size={14} /> {t("sources.new")}
            </button>
          )}
        </div>
        <div className="people-rows">
          {sources.length === 0 && <p className="hint pad">{t("sources.empty")}</p>}
          {shown.map((s) => (
            <button
              key={s.id}
              id={`source-${s.id}`}
              className={`person-row ${s.id === selectedId ? "selected" : ""}`}
              onClick={() => {
                setCreating(false);
                setSelectedId(s.id);
              }}
            >
              <span>
                {s.title}
                <span className="years">
                  {[s.repositoryCode ?? s.repository, s.callNumber].filter(Boolean).join(", ")}
                  {s.repositoryCode || s.repository || s.callNumber ? " · " : ""}
                  {t("sources.citations", { count: s.citations })}
                </span>
              </span>
              <span className="source-flags">
                {s.hasTranscription && <abbr title={t("sources.flag.transcription")}>{flags.transcription}</abbr>}
                {s.images > 0 && <abbr title={t("sources.flag.images", { count: s.images })}>{flags.media}</abbr>}
                {s.isPrivate && <IconLock size={14} />}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="card">
        {creating ? (
          <NewSource
            onCreated={(id) => {
              setCreating(false);
              refresh();
              setSelectedId(id);
            }}
            onCancel={() => setCreating(false)}
          />
        ) : selectedId ? (
          <SourceView
            key={selectedId}
            id={selectedId}
            canEdit={canEdit}
            onOpenPerson={onOpenPerson}
            onChanged={refresh}
            onDeleted={() => {
              setSelectedId(null);
              refresh();
            }}
          />
        ) : (
          <p className="hint">{t("sources.choose")}</p>
        )}
      </div>
    </div>
  );
}

function NewSource({ onCreated, onCancel }: { onCreated: (id: string) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState(() => emptySource());
  const { busy, error, run } = useSave(() => undefined);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!draft.title.trim()) return;
    void run(async () => {
      const { id } = await api<{ id: string }>("POST", "/api/sources", await sourceBody(draft));
      onCreated(id);
    });
  };
  return (
    <form className="edit-form plain" onSubmit={submit}>
      <h2>{t("sources.new")}</h2>
      <SourceFields value={draft} onChange={setDraft} full />
      {error && <p className="error">{error}</p>}
      <Buttons busy={busy} onCancel={onCancel} />
    </form>
  );
}

function SourceView({
  id,
  canEdit,
  onOpenPerson,
  onChanged,
  onDeleted,
}: {
  id: string;
  canEdit: boolean;
  onOpenPerson: (id: string) => void;
  onChanged: () => void;
  onDeleted: () => void;
}) {
  const [source, setSource] = useState<SourceDetail | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [version, setVersion] = useState(0);
  /** Image ouverte pour transcrire (sa place parmi les images), ou -1 : le texte seul, sans image. */
  const [transcribing, setTranscribing] = useState<number | null>(null);

  useEffect(() => {
    api<SourceDetail>("GET", `/api/sources/${id}`)
      .then(setSource)
      .catch((e) => setError(errorText(e)));
  }, [id, version]);

  if (error) return <p className="error">{error}</p>;
  if (!source) return <p className="hint">{t("common.loading")}</p>;

  if (editing) {
    return (
      <EditSource
        source={source}
        onSaved={() => {
          setEditing(false);
          setVersion((v) => v + 1);
          onChanged();
        }}
        onCancel={() => setEditing(false)}
        onDeleted={onDeleted}
      />
    );
  }

  const pictures = source.images.filter((i) => !opensAsFile(i.mimeType));
  const facts: [string, string | null][] = [
    [t("source.kind"), t(`source.kind.${source.kind}` as "source.kind.civil")],
    [t("source.repository"), source.repository],
    [t("source.repositoryEmail"), source.repositoryEmail ?? null],
    [t("source.callNumber"), source.callNumber],
    [t("source.view"), source.view],
    [t("source.recordNumber"), source.recordNumber],
    [t("source.documentDate"), source.documentDateText],
    [t("source.certainty"), t(`quality.${source.certainty}` as "quality.3")],
    [t("source.nature"), t(`source.nature.${source.nature}` as "source.nature.original")],
    [t("source.document"), source.document],
    [t("source.author"), source.author],
    [t("source.classification"), source.classification],
    [t("source.titleOriginal"), source.titleOriginal && source.titleOriginal !== source.title ? source.titleOriginal : null],
  ];
  return (
    <div className="record">
      <div className="record-head">
        <span className="avatar">
          <IconBook2 size={24} />
        </span>
        <div className="record-identity">
          <h1>
            {source.title} <HelpButton topic="source" />
          </h1>
          {source.isPrivate && (
            <span className="hint inline-flag">
              <IconLock size={14} /> {t("source.private")}
            </span>
          )}
          {source.url && /^https?:\/\//i.test(source.url) && (
            <a className="external" href={source.url} target="_blank" rel="noopener noreferrer">
              {t("record.open")} <IconExternalLink size={13} />
            </a>
          )}
        </div>
        {canEdit && (
          <span className="record-tools">
            <button type="button" className="secondary" onClick={() => setTranscribing(pictures.length > 0 ? 0 : -1)} title={t("transcribe.hint")}>
              <IconWriting size={16} /> {t("transcribe.start")}
            </button>
            <button className="icon-button" onClick={() => setEditing(true)} title={t("edit.edit")} aria-label={t("edit.edit")}>
              <IconPencil size={16} />
            </button>
          </span>
        )}
      </div>
      {transcribing !== null && (
        <Viewer
          images={transcribing >= 0 ? pictures : []}
          index={Math.max(0, transcribing)}
          title={source.title}
          transcription={source.transcription}
          onIndex={setTranscribing}
          onClose={() => {
            setTranscribing(null);
            setVersion((v) => v + 1);
          }}
          sourceId={source.id}
          editable
          startEditing
          onSaved={onChanged}
        />
      )}
      <dl className="relatives facts">
        {facts
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k} className="fact">
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
      </dl>
      <SourceImages
        sourceId={source.id}
        title={source.title}
        images={source.images}
        imageOrder={source.imageOrder ?? null}
        transcription={source.transcription}
        canEdit={canEdit}
        onChanged={() => setVersion((v) => v + 1)}
      />
      {source.transcription && (
        <section className="record-section">
          <h2>{t("source.transcription")}</h2>
          <p className="pre">{source.transcription}</p>
        </section>
      )}
      {source.notes && (
        <section className="record-section">
          <h2>{t("source.notes")}</h2>
          <NoteText text={source.notes} />
        </section>
      )}
      <section className="record-section">
        <h2>{t("source.citedBy")}</h2>
        {source.citations.length === 0 ? (
          <p className="hint">{t("source.notCited")}</p>
        ) : (
          <ul className="plain-list">
            {source.citations.map((c) => {
              const key = `event.${c.eventType}`;
              const what = c.eventType ? (c.eventLabel && (c.eventType === "EVEN" || c.eventType === "FACT") ? c.eventLabel : hasText(key) ? t(key) : c.eventType) : null;
              return (
                <li key={c.id}>
                  <strong>{what ?? (c.people.length > 1 ? t("source.forCouple") : t("source.forPerson"))}</strong>
                  {c.eventDate && <span className="hint"> · {c.eventDate}</span>}
                  {" — "}
                  {c.people.map((p, i) => (
                    <span key={p.id}>
                      {i > 0 && " et "}
                      <button className="link" onClick={() => onOpenPerson(p.id)}>
                        {p.name}
                      </button>
                    </span>
                  ))}
                  <span className="chip">{t(`evidence.${c.evidence}` as "evidence.direct")}</span>
                  {c.note && <span className="hint"> · {c.note}</span>}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function EditSource({ source, onSaved, onCancel, onDeleted }: { source: SourceDetail; onSaved: () => void; onCancel: () => void; onDeleted: () => void }) {
  const [draft, setDraft] = useState(() => draftOf(source));
  const { busy, error, run } = useSave(onSaved);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!draft.title.trim()) return;
    void run(async () => api("PATCH", `/api/sources/${source.id}`, await sourceBody(withTitle(draft, source.standardTitle))));
  };
  const remove = () => {
    if (!confirm(t("source.confirmDelete", { title: source.title, count: source.citations.length }))) return;
    void run(async () => {
      await api("DELETE", `/api/sources/${source.id}`);
      onDeleted();
    });
  };
  return (
    <form className="edit-form plain" onSubmit={submit}>
      <SourceFields value={draft} onChange={setDraft} full standardTitle={source.standardTitle} />
      {error && <p className="error">{error}</p>}
      <Buttons busy={busy} onCancel={onCancel} onDelete={remove} deleteLabel={t("source.deleteSource")} />
    </form>
  );
}
