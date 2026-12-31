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
import { actOpener } from "../acts/opener.ts";
import { IconBook2, IconExternalLink, IconFilter, IconForms, IconLock, IconPencil, IconPlus, IconSearch, IconWriting, IconX } from "@tabler/icons-react";
import { api, isLimitedToBranch } from "../api.ts";
import { NoteText } from "../notes/NoteText.tsx";
import { errorText, hasText, t } from "../i18n.ts";
import { eventName } from "../people/PersonRecord.tsx";
import { DeedBlock, type Deed } from "./Deed.tsx";
import { Mentions, type Mention } from "./Mentions.tsx";
import { NamePerson } from "./PressPeople.tsx";
import { Buttons, useSave } from "../people/editing.tsx";
import { draftOf, emptySource, SourceFields, sourceBody, useRepositories, withTitle, type SourceSummary } from "./forms.tsx";
import { opensAsFile, SourceImages, Viewer, type PageSuggestion, type SourceImage } from "./SourceImages.tsx";
import { readSourceFlags } from "./flags.ts";
import { countTypes, typeLabel, typeRank } from "./actTypes.ts";
import { CRITERION_KEYS, FILTERS_KEY, matches, readFilters, typeOf, type Criterion, type Filters } from "./sourceFilters.ts";
import { HelpButton } from "../help/HelpButton.tsx";
import { Highlight, useTextSearch } from "./textSearch.tsx";

/** Filtres « avec / sans » du catalogue ; le nombre de sources qu'on obtiendrait à côté de chaque choix. */
function SourceFilters({
  sources,
  filters,
  open,
  onOpen,
  onToggle,
  onToggleType,
  onClear,
}: {
  sources: SourceSummary[];
  filters: Filters;
  open: boolean;
  onOpen: (open: boolean) => void;
  onToggle: (k: Criterion, value: boolean) => void;
  onToggleType: (type: string) => void;
  onClear: () => void;
}) {
  const active = CRITERION_KEYS.filter((k) => filters[k] !== undefined);
  const chosen = filters.types ?? [];
  const activeCount = active.length + chosen.length;
  // Les types présents, et ceux déjà choisis même s'il n'en reste aucun, pour pouvoir les retirer.
  const types = [...new Set([...countTypes(sources.map(typeOf)).map(([x]) => x), ...chosen])].sort((a, b) => typeRank(a) - typeRank(b));
  const label = (k: Criterion, value: boolean) => t(`sources.filter.${k}.${value ? "yes" : "no"}` as "sources.filter.image.yes");
  return (
    <div className="sources-filters">
      <div className="sources-filters-bar">
        <button type="button" className="secondary small" aria-expanded={open} onClick={() => onOpen(!open)}>
          <IconFilter size={15} /> {t("sources.filters")}
          {activeCount > 0 && <span className="nav-count">{activeCount}</span>}
        </button>
        {!open &&
          chosen.map((x) => (
            <button key={x} type="button" className="chip filter-chip on" onClick={() => onToggleType(x)} title={t("sources.filters.remove")}>
              {typeLabel(x)} <IconX size={12} aria-hidden="true" />
            </button>
          ))}
        {!open &&
          active.map((k) => (
            <button key={k} type="button" className="chip filter-chip on" onClick={() => onToggle(k, filters[k]!)} title={t("sources.filters.remove")}>
              {label(k, filters[k]!)} <IconX size={12} aria-hidden="true" />
            </button>
          ))}
        {activeCount > 0 && (
          <button type="button" className="link" onClick={onClear}>
            {t("sources.filters.clear")}
          </button>
        )}
      </div>
      {open && (
        <div className="filter-groups">
          <div className="filter-group filter-types" role="group" aria-label={t("media.type")}>
            <span className="hint">{t("media.type")}</span>
            {types.map((x) => {
              const on = chosen.includes(x);
              return (
                <button key={x} type="button" className={`chip filter-chip${on ? " on" : ""}`} aria-pressed={on} onClick={() => onToggleType(x)}>
                  {typeLabel(x)} <span className="filter-count">{sources.filter((s) => matches(s, { ...filters, types: [x] })).length}</span>
                </button>
              );
            })}
          </div>
          {CRITERION_KEYS.map((k) => (
            <div key={k} className="filter-group" role="group" aria-label={t(`sources.filter.${k}` as "sources.filter.image")}>
              {[true, false].map((value) => {
                const on = filters[k] === value;
                const count = sources.filter((s) => matches(s, { ...filters, [k]: value })).length;
                return (
                  <button key={String(value)} type="button" className={`chip filter-chip${on ? " on" : ""}`} aria-pressed={on} onClick={() => onToggle(k, value)}>
                    {label(k, value)} <span className="filter-count">{count}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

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
  page?: string | null;
  pressColumn?: string | null;
  articleGenre?: string | null;
  repositoryId: string | null;
  repository: string | null;
  repositoryEmail?: string | null;
  images: SourceImage[];
  pageSuggestions?: PageSuggestion[];
  /** Ordre attendu des images d'après leurs noms, quand il diffère (sinon null). */
  imageOrder?: string[] | null;
  citations: {
    id: string;
    quality: number;
    evidence: string;
    note: string | null;
    eventId?: string | null;
    eventType: string | null;
    eventLabel: string | null;
    eventDate: string | null;
    people: { id: string; name: string }[];
  }[];
  /** Personnes nommées dans l'acte sans en être le sujet. */
  mentions?: Mention[];
  deed?: Deed | null;
}

const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function SourcesScreen({ initialId, canEdit, onOpenPerson }: { initialId?: string; canEdit: boolean; onOpenPerson: (id: string) => void }) {
  const [sources, setSources] = useState<SourceSummary[] | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const texts = useTextSearch(query);
  const [filters, setFilters] = useState<Filters>(readFilters);
  const [filtersOpen, setFiltersOpen] = useState(false);
  useEffect(() => sessionStorage.setItem(FILTERS_KEY, JSON.stringify(filters)), [filters]);
  /** Un second clic sur le même choix l'enlève ; « avec » et « sans » s'excluent. */
  const toggleFilter = (k: Criterion, value: boolean) =>
    setFilters((f) => {
      const next = { ...f };
      if (next[k] === value) delete next[k];
      else next[k] = value;
      return next;
    });
  /** Plusieurs types à la fois : naissances et baptêmes, par exemple. */
  const toggleType = (type: string) =>
    setFilters(({ types = [], ...rest }) => {
      const next = types.includes(type) ? types.filter((x) => x !== type) : [...types, type];
      return next.length ? { ...rest, types: next } : rest;
    });
  const [flags] = useState(readSourceFlags);
  const [selectedId, setSelectedId] = useState<string | null>(initialId ?? null);
  const [creating, setCreating] = useState(false);
  const openNewAct = actOpener();
  const [version, setVersion] = useState(0);

  useEffect(() => {
    api<SourceSummary[]>("GET", "/api/sources")
      .then(setSources)
      .catch((e) => setError(errorText(e)));
  }, [version]);
  // Une fois la liste arrivée, pas à chaque mise à jour : elle ne doit pas défiler pendant qu'on travaille.
  const listed = sources !== null;
  useEffect(() => {
    if (initialId && listed) requestAnimationFrame(() => document.getElementById(`source-${initialId}`)?.scrollIntoView({ block: "nearest" }));
  }, [initialId, listed]);

  const shown = useMemo(() => {
    if (!sources) return [];
    const q = fold(query.trim());
    return sources.filter((s) => matches(s, filters) && (!q || fold(`${s.title} ${s.callNumber ?? ""} ${s.repository ?? ""} ${s.repositoryCode ?? ""}`).includes(q) || texts.hits.has(s.id)));
  }, [sources, query, filters, texts.hits]);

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
        {texts.options}
        <SourceFilters
          sources={sources}
          filters={filters}
          open={filtersOpen}
          onOpen={setFiltersOpen}
          onToggle={toggleFilter}
          onToggleType={toggleType}
          onClear={() => setFilters({})}
        />
        <div className="people-count">
          {t("sources.count", { shown: shown.length, total: sources.length })}
          {canEdit && !isLimitedToBranch() && (
            <button className="link" onClick={() => setCreating(true)}>
              <IconPlus size={14} /> {t("sources.new")}
            </button>
          )}
          {canEdit && openNewAct && (
            <button className="link" onClick={() => openNewAct()} title={t("actEntry.openHint")}>
              <IconForms size={14} /> {t("actEntry.title")}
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
                {texts.hits.get(s.id)?.snippets.map((x, i) => (
                  <span key={i} className="text-snippet">
                    <Highlight text={x} words={texts.hits.get(s.id)!.words} />
                  </span>
                ))}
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
            words={texts.hits.get(selectedId)?.words}
            canEdit={canEdit}
            onOpenPerson={onOpenPerson}
            onOpenSource={setSelectedId}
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
    if (!draft.title.trim() && !(draft.kind === "press" && draft.titleAuto)) return;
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
  words,
  canEdit,
  onOpenPerson,
  onOpenSource,
  onChanged,
  onDeleted,
}: {
  id: string;
  /** Mots cherchés, à surligner dans la transcription. */
  words?: string[];
  canEdit: boolean;
  onOpenPerson: (id: string) => void;
  onOpenSource: (id: string) => void;
  onChanged: () => void;
  onDeleted: () => void;
}) {
  const [source, setSource] = useState<SourceDetail | null>(null);
  const repositories = useRepositories();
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
  const press = source.kind === "press";
  const openAct = actOpener();
  /** Événements que l'acte prouve : une personne nommée est reliée à l'un d'eux. */
  const targets = source.citations.flatMap((c) =>
    c.eventId && c.eventType ? [{ eventId: c.eventId, label: `${eventName(c.eventType, c.eventLabel)} — ${c.people.map((p) => p.name).join(` ${t("common.and")} `)}` }] : [],
  );
  const genre = `press.genre.${source.articleGenre ?? ""}`;
  const facts: [string, string | null][] = [
    [t("source.kind"), t(`source.kind.${source.kind}` as "source.kind.civil")],
    ...(press
      ? ([
          [t("press.newspaper"), source.document],
          [t("press.issueDate"), source.documentDateText],
          [t("press.genre"), source.articleGenre && hasText(genre) ? t(genre) : null],
          [t("press.page"), source.page ?? null],
          [t("press.column"), source.pressColumn ?? null],
        ] as [string, string | null][])
      : []),
    [t("source.repository"), source.repository],
    [t("source.repositoryEmail"), source.repositoryEmail ?? null],
    [t("source.callNumber"), source.callNumber],
    [t("source.view"), source.view],
    [t("source.recordNumber"), source.recordNumber],
    [t("source.documentDate"), press ? null : source.documentDateText],
    [t("source.certainty"), t(`quality.${source.certainty}` as "quality.3")],
    [t("source.nature"), t(`source.nature.${source.nature}` as "source.nature.original")],
    [t("source.document"), press ? null : source.document],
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
            {openAct && !press && (
              <button type="button" className="secondary" onClick={() => openAct(source.id)} title={t("actEntry.openHint")}>
                <IconForms size={16} /> {t("actEntry.open")}
              </button>
            )}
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
        pageSuggestions={source.pageSuggestions ?? []}
        callNumber={source.callNumber}
        view={source.view}
        url={source.url}
        date={source.documentDateText}
        department={repositories.find((r) => r.id === source.repositoryId)?.departmentCode ?? null}
        census={source.kind === "census"}
        onOpenSource={onOpenSource}
        transcription={source.transcription}
        canEdit={canEdit}
        // La liste aussi : repères M (images) et T (transcription) à jour tout de suite.
        onChanged={() => {
          setVersion((v) => v + 1);
          onChanged();
        }}
      />
      {source.transcription && (
        <section className="record-section">
          <h2>{t("source.transcription")}</h2>
          <p className="pre">
            <Highlight text={source.transcription} words={words} />
          </p>
        </section>
      )}
      <DeedBlock
        sourceId={source.id}
        deed={source.deed ?? null}
        notarial={source.kind === "notarial"}
        subjects={source.citations}
        // Un compte limité à une branche ne voit pas toujours l'acte entier : il ne le modifie pas.
        canEdit={canEdit && !isLimitedToBranch()}
        onOpenPerson={onOpenPerson}
        onChanged={() => setVersion((v) => v + 1)}
      />
      {source.notes && (
        <section className="record-section">
          <h2>{t("source.notes")}</h2>
          <NoteText text={source.notes} />
        </section>
      )}
      <section className="record-section">
        <h2>{t(press ? "press.people" : "source.citedBy")}</h2>
        {press && <p className="hint">{t("press.peopleHint")}</p>}
        {source.citations.length === 0 ? (
          <p className="hint">{t(press ? "press.noPeople" : "source.notCited")}</p>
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
        {press && canEdit && (
          <NamePerson
            sourceId={source.id}
            onAdded={() => {
              setVersion((v) => v + 1);
              onChanged();
            }}
          />
        )}
      </section>
      {!press && (canEdit || (source.mentions ?? []).length > 0) && (
        <section className="record-section">
          <h2>{t("mention.title")}</h2>
          {canEdit && <p className="hint">{t(targets.length > 0 ? "mention.hint" : "mention.noEvent")}</p>}
          <Mentions
            key={source.id}
            mentions={source.mentions ?? []}
            targets={targets}
            sourceId={source.transcription ? source.id : undefined}
            canEdit={canEdit}
            onOpenPerson={onOpenPerson}
            onChanged={() => setVersion((v) => v + 1)}
          />
        </section>
      )}
    </div>
  );
}

function EditSource({ source, onSaved, onCancel, onDeleted }: { source: SourceDetail; onSaved: () => void; onCancel: () => void; onDeleted: () => void }) {
  const [draft, setDraft] = useState(() => draftOf(source));
  const { busy, error, run } = useSave(onSaved);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!draft.title.trim() && !(draft.kind === "press" && draft.titleAuto)) return;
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
