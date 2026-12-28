/**
 * Forms for sources and citations: the fields of a source (shared by the
 * citation form and the Sources screen), citing a source on an event, a
 * person or a couple, and changing a source.
 */
import { useEffect, useState, type FormEvent, type KeyboardEvent } from "react";
import { IconCheck, IconX } from "@tabler/icons-react";
import { dateSortKey, linkSuggestion, parseDateInput, PRESS_GENRES, readArchiveLink, readPressLink } from "@stemma84/core";
import { api } from "../api.ts";
import { dateForInput, dateText, hasText, t } from "../i18n.ts";
import { Buttons, EditForm, Field, useSave } from "../people/editing.tsx";
import { NoteField } from "../notes/NoteText.tsx";
import { noteSource } from "../notes/format.ts";

export interface Repository {
  id: string;
  name: string;
  kind: string;
  departmentCode: string | null;
  code: string | null;
}

export interface SourceSummary {
  id: string;
  title: string;
  kind: string;
  callNumber: string | null;
  repository: string | null;
  repositoryCode: string | null;
  citations: number;
  images: number;
  hasTranscription: boolean;
  hasNotes: boolean;
  isPrivate: boolean;
  /** Ajoutée depuis moins de 30 jours. */
  recent: boolean;
}

export const SOURCE_KINDS = ["civil", "parish", "military", "notarial", "census", "press", "other"] as const;
const NATURES = ["original", "copy", "index", "transcription", "other"] as const;
const REPOSITORY_KINDS = ["AD", "AM", "AN", "SHD", "press", "private", "online", "other"] as const;
const EVIDENCE = ["direct", "indirect", "negative", "unknown"] as const;
const LEVELS = [3, 2, 1, 0] as const;

export function useRepositories(version = 0): Repository[] {
  const [list, setList] = useState<Repository[]>([]);
  useEffect(() => {
    void api<Repository[]>("GET", "/api/repositories").then(setList);
  }, [version]);
  return list;
}

/** Values of the source fields, as typed. */
export interface SourceDraft {
  title: string;
  /** Titre recalculé automatiquement (« Acte de naissance - DUPONT Jean ») ; false s'il est forcé à la main. */
  titleAuto: boolean;
  kind: string;
  repositoryId: string;
  callNumber: string;
  view: string;
  recordNumber: string;
  documentDate: string;
  url: string;
  certainty: number;
  nature: string;
  document: string;
  author: string;
  classification: string;
  transcription: string;
  notes: string;
  isPrivate: boolean;
  /** Article de presse : page et colonne du numéro, genre d'article. */
  page: string;
  pressColumn: string;
  articleGenre: string;
  /** A repository typed here, created on save. */
  newRepository: { name: string; kind: string; departmentCode: string } | null;
}

export const emptySource = (title = "", kind = "civil"): SourceDraft => ({
  title,
  titleAuto: true,
  kind,
  repositoryId: "",
  callNumber: "",
  view: "",
  recordNumber: "",
  documentDate: "",
  url: "",
  certainty: 3,
  nature: "original",
  document: "",
  author: "",
  classification: "",
  transcription: "",
  notes: "",
  isPrivate: false,
  page: "",
  pressColumn: "",
  articleGenre: "",
  newRepository: null,
});

/** Titre d'un article de presse : « Avis de décès - Le Petit Exemple - 14 juillet 1934 ». */
export function pressTitle(d: Pick<SourceDraft, "articleGenre" | "document" | "documentDate">): string {
  const date = parseDateInput(d.documentDate);
  const genre = `press.genre.${d.articleGenre}`;
  return [d.articleGenre && hasText(genre) ? t(genre) : t("press.article"), d.document.trim(), date ? dateText(date) : ""].filter(Boolean).join(" - ");
}

/** The source as sent to the server; creates the typed repository first. */
export async function sourceBody(d: SourceDraft): Promise<Record<string, unknown>> {
  let repositoryId = d.repositoryId || null;
  if (d.newRepository && d.newRepository.name.trim()) {
    repositoryId = (await api<{ id: string }>("POST", "/api/repositories", d.newRepository)).id;
  }
  const { newRepository: _ignored, ...rest } = d;
  // Article de presse en titre automatique : le titre suit le genre, le journal et la date.
  const title = d.kind === "press" && d.titleAuto ? pressTitle(d) : d.title;
  return { ...rest, title, articleGenre: d.articleGenre || null, repositoryId };
}

/** Le brouillon prêt à envoyer : en titre automatique, le titre est celui de la règle quand on le connaît. */
export const withTitle = (d: SourceDraft, standardTitle: string | null): SourceDraft =>
  d.titleAuto && standardTitle ? { ...d, title: standardTitle } : d;

/** Fields of a source. `full` adds the less used ones (nature, author, transcription...). */
/**
 * Champs d'une source. `full` ajoute les moins utilisés (nature, auteur, transcription…).
 * `standardTitle` : le titre que donne la règle, montré tant que le titre est automatique.
 */
export function SourceFields({
  value,
  onChange,
  full,
  standardTitle = null,
}: {
  value: SourceDraft;
  onChange: (v: SourceDraft) => void;
  full?: boolean;
  standardTitle?: string | null;
}) {
  const repositories = useRepositories();
  const set = (patch: Partial<SourceDraft>) => onChange({ ...value, ...patch });
  const press = value.kind === "press";
  if (press) standardTitle = pressTitle(value);
  const date = parseDateInput(value.documentDate);
  // Cote, vue et dépôt lus dans le lien de l'acte, quand ils diffèrent de ce qui est saisi.
  const link = press ? null : readArchiveLink(value.url);
  const suggested = press ? null : linkSuggestion(value);
  const fromLink: Partial<SourceDraft> = {};
  if (suggested?.callNumber) fromLink.callNumber = suggested.callNumber;
  if (suggested?.view) fromLink.view = suggested.view;
  // Article de presse : journal, date du numéro et page lus dans le lien (Gallica, RetroNews).
  const pressLink = press ? readPressLink(value.url) : null;
  if (pressLink?.newspaper && pressLink.newspaper.toLowerCase() !== value.document.trim().toLowerCase()) fromLink.document = pressLink.newspaper;
  if (pressLink?.date && dateSortKey(date) !== pressLink.date) {
    const [y, m, d] = pressLink.date.split("-");
    fromLink.documentDate = `${d}/${m}/${y}`;
  }
  if (pressLink?.page && pressLink.page !== value.page.trim()) fromLink.page = pressLink.page;
  const linkRepository = link?.departmentCode && !value.repositoryId ? repositories.filter((r) => r.kind === "AD" && r.departmentCode === link.departmentCode) : [];
  if (linkRepository.length === 1) fromLink.repositoryId = linkRepository[0]!.id;
  const linkHint = Object.keys(fromLink).length > 0 && (
    <span className="link-clues">
      {t("source.fromLink", {
        what: [
          fromLink.callNumber && t("source.fromLinkCall", { call: fromLink.callNumber }),
          fromLink.view && t("source.fromLinkView", { view: fromLink.view }),
          fromLink.repositoryId && linkRepository[0]!.name,
          fromLink.document && t("press.fromLinkNewspaper", { name: fromLink.document }),
          fromLink.documentDate && t("press.fromLinkDate", { date: dateText(parseDateInput(fromLink.documentDate)) ?? fromLink.documentDate }),
          fromLink.page && t("press.fromLinkPage", { page: fromLink.page }),
        ]
          .filter(Boolean)
          .join(", "),
      })}{" "}
      <button type="button" className="link" onClick={() => set(fromLink)}>
        {t("source.fromLinkApply")}
      </button>
    </span>
  );
  return (
    <div className="form-grid">
      <Field label={t("source.title")} wide>
        <input
          value={value.titleAuto && standardTitle ? standardTitle : value.title}
          readOnly={value.titleAuto && Boolean(standardTitle)}
          onChange={(e) => set({ title: e.target.value })}
        />
      </Field>
      <label className="checkbox wide">
        <input
          type="checkbox"
          checked={value.titleAuto}
          onChange={(e) => set({ titleAuto: e.target.checked, title: !e.target.checked && standardTitle && value.titleAuto ? standardTitle : value.title })}
        />
        {t("source.titleAuto")}
        <span className="hint"> {t(value.titleAuto && !standardTitle ? "source.titleAutoLater" : "source.titleAutoHint")}</span>
      </label>
      <Field label={t("source.kind")}>
        <select value={value.kind} onChange={(e) => set({ kind: e.target.value })}>
          {SOURCE_KINDS.map((k) => (
            <option key={k} value={k}>
              {t(`source.kind.${k}`)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t("source.repository")}>
        <select
          value={value.newRepository ? "__new" : value.repositoryId}
          onChange={(e) =>
            e.target.value === "__new"
              ? set({ repositoryId: "", newRepository: { name: "", kind: "AD", departmentCode: "" } })
              : set({ repositoryId: e.target.value, newRepository: null })
          }
        >
          <option value="">{t("source.noRepository")}</option>
          {repositories.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
          <option value="__new">{t("source.newRepository")}</option>
        </select>
      </Field>
      {value.newRepository && (
        <>
          <Field label={t("source.repositoryName")}>
            <input value={value.newRepository.name} onChange={(e) => set({ newRepository: { ...value.newRepository!, name: e.target.value } })} autoFocus />
          </Field>
          <Field label={t("source.repositoryKind")}>
            <select value={value.newRepository.kind} onChange={(e) => set({ newRepository: { ...value.newRepository!, kind: e.target.value } })}>
              {REPOSITORY_KINDS.map((k) => (
                <option key={k} value={k}>
                  {t(`repo.${k}`)}
                </option>
              ))}
            </select>
          </Field>
          {(value.newRepository.kind === "AD" || value.newRepository.kind === "AM") && (
            <Field label={t("source.repositoryDepartment")}>
              <input value={value.newRepository.departmentCode} maxLength={3} onChange={(e) => set({ newRepository: { ...value.newRepository!, departmentCode: e.target.value } })} />
            </Field>
          )}
        </>
      )}
      {press ? (
        <>
          <Field label={t("press.newspaper")}>
            <input value={value.document} onChange={(e) => set({ document: e.target.value })} />
          </Field>
          <Field label={t("press.genre")}>
            <select value={value.articleGenre} onChange={(e) => set({ articleGenre: e.target.value })}>
              <option value="">{t("press.genre.none")}</option>
              {PRESS_GENRES.map((g) => (
                <option key={g} value={g}>
                  {t(`press.genre.${g}`)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("press.page")}>
            <input value={value.page} onChange={(e) => set({ page: e.target.value })} />
          </Field>
          <Field label={t("press.column")}>
            <input value={value.pressColumn} onChange={(e) => set({ pressColumn: e.target.value })} />
          </Field>
        </>
      ) : (
        <>
          <Field label={t("source.callNumber")}>
            <input value={value.callNumber} onChange={(e) => set({ callNumber: e.target.value })} />
          </Field>
          <Field label={t("source.view")}>
            <input value={value.view} onChange={(e) => set({ view: e.target.value })} />
          </Field>
          <Field label={t("source.recordNumber")}>
            <input value={value.recordNumber} onChange={(e) => set({ recordNumber: e.target.value })} />
          </Field>
        </>
      )}
      <Field
        label={t(press ? "press.issueDate" : "source.documentDate")}
        hint={value.documentDate.trim() === "" ? undefined : date === null ? <span className="error">{t("edit.dateUnreadable")}</span> : <span className="date-preview">→ {dateText(date)}</span>}
      >
        <input value={value.documentDate} onChange={(e) => set({ documentDate: e.target.value })} aria-invalid={date === null} />
      </Field>
      <Field label={t("source.url")} hint={linkHint || t("source.urlHint")} wide>
        <input type="url" value={value.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://" />
      </Field>
      {full && (
        <>
          <Field label={t("source.certainty")}>
            <select value={value.certainty} onChange={(e) => set({ certainty: Number(e.target.value) })}>
              {LEVELS.map((l) => (
                <option key={l} value={l}>
                  {t(`quality.${l}`)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("source.nature")}>
            <select value={value.nature} onChange={(e) => set({ nature: e.target.value })}>
              {NATURES.map((n) => (
                <option key={n} value={n}>
                  {t(`source.nature.${n}`)}
                </option>
              ))}
            </select>
          </Field>
          {!press && (
            <Field label={t("source.document")}>
              <input value={value.document} onChange={(e) => set({ document: e.target.value })} />
            </Field>
          )}
          <Field label={t("source.author")}>
            <input value={value.author} onChange={(e) => set({ author: e.target.value })} />
          </Field>
          <Field label={t("source.classification")}>
            <input value={value.classification} onChange={(e) => set({ classification: e.target.value })} />
          </Field>
          <Field label={t("source.transcription")} wide>
            <textarea rows={6} value={value.transcription} onChange={(e) => set({ transcription: e.target.value })} />
          </Field>
          <NoteField label={t("source.notes")} value={value.notes} onChange={(notes) => set({ notes })} rows={3} />
          <label className="checkbox wide">
            <input type="checkbox" checked={value.isPrivate} onChange={(e) => set({ isPrivate: e.target.checked })} />
            {t("source.private")}
          </label>
        </>
      )}
    </div>
  );
}

/** A source as the server gives it (GET /api/sources/:id), back into editable fields. */
export function draftOf(s: Record<string, unknown>): SourceDraft {
  const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
  return {
    ...emptySource(str(s.title), str(s.kind)),
    titleAuto: s.titleAuto !== false,
    repositoryId: str(s.repositoryId),
    callNumber: str(s.callNumber),
    view: str(s.view),
    recordNumber: str(s.recordNumber),
    documentDate: dateForInput(s.documentDate as string | null),
    url: str(s.url),
    certainty: Number(s.certainty ?? 3),
    nature: str(s.nature) || "original",
    document: str(s.document),
    author: str(s.author),
    classification: str(s.classification),
    page: str(s.page),
    pressColumn: str(s.pressColumn),
    articleGenre: str(s.articleGenre),
    transcription: str(s.transcription),
    notes: noteSource(str(s.notes)),
    isPrivate: s.isPrivate === true,
  };
}

// ---------------------------------------------------------------------------

export type CitationTarget = { eventId: string } | { personId: string } | { familyId: string };

export interface EditableCitation {
  id: string;
  /** Source citée : sa cote, sa vue… se modifient depuis la citation. */
  sourceId?: string;
  title: string;
  quality: number;
  evidence: string;
  note: string | null;
}

const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/**
 * Sources proposées avant toute recherche : celles dont le titre porte le nom
 * d'une personne de l'acte, celles du type d'acte attendu en premier.
 */
export function suggestedSources(sources: SourceSummary[], surnames: string[], kind: string, max = 5): SourceSummary[] {
  const names = surnames.map((n) => fold(n.trim())).filter((n) => n.length >= 2);
  if (names.length === 0) return [];
  return sources
    .filter((s) => names.some((n) => fold(s.title).includes(n)))
    .sort((a, b) => Number(b.kind === kind) - Number(a.kind === kind))
    .slice(0, max);
}

/** Champs de la source modifiables depuis une citation. */
const SOURCE_PART = ["repositoryId", "callNumber", "view", "recordNumber"] as const;
type SourcePart = Record<(typeof SOURCE_PART)[number], string>;

/**
 * Cite une source (de l'arbre ou nouvelle) sur un événement, une personne ou un
 * couple, ou modifie une citation, avec la partie la plus changée de sa source
 * (dépôt, cote, vue, n° d'acte). Quand l'arbre a déjà des sources, l'onglet
 * « Source de l'arbre » est ouvert d'emblée, avec des suggestions.
 */
export function CitationForm({
  target,
  citation,
  suggestedTitle,
  suggestedKind,
  people = [],
  onOpenSource,
  onSaved,
  onCancel,
}: {
  target: CitationTarget;
  citation: EditableCitation | null;
  suggestedTitle: string;
  suggestedKind: string;
  /** Noms des personnes de l'acte, pour suggérer des sources. */
  people?: string[];
  /** Ouvre la source dans l'écran Sources (« Tous les champs de la source »). */
  onOpenSource?: (id: string) => void;
  onSaved: () => void;
  onCancel: () => void;
}) {
  /** null tant que la liste des sources n'est pas lue (nouvelle citation). */
  const [mode, setMode] = useState<"new" | "existing" | null>(citation ? "existing" : null);
  const [draft, setDraft] = useState(() => emptySource(suggestedTitle, suggestedKind));
  const [sources, setSources] = useState<SourceSummary[] | null>(null);
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<SourceSummary | null>(null);
  const [highlight, setHighlight] = useState(0);
  const [evidence, setEvidence] = useState(citation?.evidence ?? "direct");
  const [quality, setQuality] = useState(citation?.quality ?? 3);
  const [note, setNote] = useState(citation?.note ?? "");
  /** Modification : la source citée, telle qu'enregistrée et telle que tapée. */
  const [sourceSaved, setSourceSaved] = useState<SourcePart | null>(null);
  const [sourcePart, setSourcePart] = useState<SourcePart | null>(null);
  const [citedCount, setCitedCount] = useState(0);
  const repositories = useRepositories();
  const { busy, error, run } = useSave(onSaved);

  useEffect(() => {
    if (citation) return;
    void api<SourceSummary[]>("GET", "/api/sources")
      .then((list) => {
        setSources(list);
        setMode((m) => m ?? (list.length > 0 ? "existing" : "new"));
      })
      .catch(() => setMode((m) => m ?? "new"));
  }, [citation]);
  useEffect(() => {
    if (!citation?.sourceId) return;
    void api<Record<string, unknown>>("GET", `/api/sources/${citation.sourceId}`).then((s) => {
      const d = draftOf(s);
      const part = { repositoryId: d.repositoryId, callNumber: d.callNumber, view: d.view, recordNumber: d.recordNumber };
      setSourceSaved(part);
      setSourcePart(part);
      setCitedCount(Array.isArray(s.citations) ? s.citations.length : 0);
    });
  }, [citation?.sourceId]);

  const searching = query.trim() !== "";
  const picks = (() => {
    if (!sources) return [];
    if (!searching) return suggestedSources(sources, people, suggestedKind);
    const q = fold(query.trim());
    return sources.filter((s) => fold(`${s.title} ${s.callNumber ?? ""} ${s.repository ?? ""}`).includes(q)).slice(0, 8);
  })();
  const choose = (s: SourceSummary) => {
    setChosen(s);
    setHighlight(0);
  };
  // Flèches dans la liste, Entrée pour choisir ; une fois la source choisie, Entrée cite.
  const searchKeys = (e: KeyboardEvent<HTMLInputElement>) => {
    if (chosen || picks.length === 0) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setHighlight((h) => (h + (e.key === "ArrowDown" ? 1 : picks.length - 1)) % picks.length);
    } else if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      choose(picks[Math.min(highlight, picks.length - 1)]!);
    }
  };

  const sourceChanged = sourcePart !== null && sourceSaved !== null && SOURCE_PART.some((k) => sourcePart[k] !== sourceSaved[k]);
  const dirty =
    citation !== null
      ? evidence !== citation.evidence || quality !== citation.quality || note !== (citation.note ?? "") || sourceChanged
      : chosen !== null || query.trim() !== "" || note.trim() !== "" || JSON.stringify(draft) !== JSON.stringify(emptySource(suggestedTitle, suggestedKind));
  const ready = citation !== null || (mode === "existing" ? chosen !== null : mode === "new" && (draft.title.trim() !== "" || (draft.kind === "press" && draft.titleAuto)) && parseDateInput(draft.documentDate) !== null);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!ready) return;
    const values = { evidence, quality, note };
    void run(async () => {
      if (citation) {
        await api("PATCH", `/api/citations/${citation.id}`, values);
        if (sourceChanged && citation.sourceId) {
          const changed = Object.fromEntries(SOURCE_PART.filter((k) => sourcePart![k] !== sourceSaved![k]).map((k) => [k, sourcePart![k]]));
          await api("PATCH", `/api/sources/${citation.sourceId}`, changed);
        }
        return;
      }
      const source = mode === "existing" ? { sourceId: chosen!.id } : { newSource: await sourceBody(withTitle(draft, suggestedTitle || null)) };
      return api("POST", "/api/citations", { ...target, ...source, ...values });
    });
  };
  const remove = citation
    ? () => {
        if (confirm(t("cite.confirmDelete"))) void run(() => api("DELETE", `/api/citations/${citation.id}`));
      }
    : undefined;
  const setPart = (patch: Partial<SourcePart>) => setSourcePart((old) => (old ? { ...old, ...patch } : old));

  return (
    <EditForm onSubmit={submit} onCancel={onCancel} dirty={dirty}>
      <h3>{citation ? citation.title : t("cite.title")}</h3>
      {!citation && mode === null && <p className="hint">{t("record.loading")}</p>}
      {!citation && mode !== null && (
        <>
          <div className="segmented" role="radiogroup">
            {(["existing", "new"] as const).map((m) => (
              <button key={m} type="button" role="radio" aria-checked={mode === m} className={mode === m ? "on" : ""} onClick={() => setMode(m)}>
                {t(m === "new" ? "cite.new" : "cite.existing")}
              </button>
            ))}
          </div>
          {mode === "new" ? (
            <SourceFields value={draft} onChange={setDraft} standardTitle={suggestedTitle || null} />
          ) : (
            <div className="stack">
              <Field label={t("cite.search")} hint={!chosen && picks.length > 0 ? t("cite.keysHint") : undefined}>
                <input
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setChosen(null);
                    setHighlight(0);
                  }}
                  onKeyDown={searchKeys}
                  role="combobox"
                  aria-expanded={!chosen && picks.length > 0}
                  aria-autocomplete="list"
                  autoFocus
                />
              </Field>
              {chosen ? (
                <p className="notice">
                  {t("cite.chosen", { title: chosen.title })}{" "}
                  <button type="button" className="link" onClick={() => setChosen(null)}>
                    {t("cite.change")}
                  </button>
                </p>
              ) : picks.length === 0 ? (
                searching && <p className="hint">{t("cite.noMatch")}</p>
              ) : (
                <>
                  {!searching && <p className="hint picks-title">{t("cite.suggestions")}</p>}
                  <ul className="source-picks" role="listbox">
                    {picks.map((s, i) => (
                      <li key={s.id} role="option" aria-selected={i === highlight} className={i === highlight ? "highlight" : undefined}>
                        <button type="button" className="link" onClick={() => choose(s)} onMouseEnter={() => setHighlight(i)}>
                          {s.title}
                        </button>
                        <span className="hint"> {[s.repositoryCode ?? s.repository, s.callNumber].filter(Boolean).join(", ")}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}
        </>
      )}
      {citation && <h4 className="form-part">{t("cite.thisCitation")}</h4>}
      <div className="form-grid">
        <Field label={t("cite.evidence")}>
          <select value={evidence} onChange={(e) => setEvidence(e.target.value)}>
            {EVIDENCE.map((k) => (
              <option key={k} value={k}>
                {t(`evidence.${k}`)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("cite.quality")}>
          <select value={quality} onChange={(e) => setQuality(Number(e.target.value))}>
            {LEVELS.map((l) => (
              <option key={l} value={l}>
                {t(`quality.${l}`)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("cite.note")} hint={t("cite.noteHint")} wide>
          <input value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
      {citation && sourcePart && (
        <>
          <h4 className="form-part">{t("cite.theSource")}</h4>
          <div className="form-grid">
            <Field label={t("source.repository")}>
              <select value={sourcePart.repositoryId} onChange={(e) => setPart({ repositoryId: e.target.value })}>
                <option value="">—</option>
                {repositories.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("source.callNumber")}>
              <input value={sourcePart.callNumber} onChange={(e) => setPart({ callNumber: e.target.value })} />
            </Field>
            <Field label={t("source.view")}>
              <input value={sourcePart.view} onChange={(e) => setPart({ view: e.target.value })} />
            </Field>
            <Field label={t("source.recordNumber")}>
              <input value={sourcePart.recordNumber} onChange={(e) => setPart({ recordNumber: e.target.value })} />
            </Field>
          </div>
          {citedCount > 1 && <p className="notice warn">{t("cite.sharedSource", { count: citedCount })}</p>}
          {onOpenSource && citation.sourceId && (
            <button type="button" className="link" onClick={() => onOpenSource(citation.sourceId!)}>
              {t("cite.allSourceFields")}
            </button>
          )}
        </>
      )}
      {error && <p className="error">{error}</p>}
      {citation ? (
        <Buttons busy={busy} onCancel={onCancel} onDelete={remove} keys="enter" />
      ) : (
        <div className="form-buttons">
          <button type="submit" className="primary" disabled={busy || !ready} aria-keyshortcuts="Enter">
            <IconCheck size={16} /> {busy ? t("edit.saving") : t("cite.save")}
          </button>
          <button type="button" className="secondary" onClick={onCancel} disabled={busy} aria-keyshortcuts="Escape">
            <IconX size={16} /> {t("edit.cancel")}
          </button>
          <span className="hint keys-hint">{t("edit.keys")}</span>
        </div>
      )}
    </EditForm>
  );
}
