/**
 * Forms for sources and citations: the fields of a source (shared by the
 * citation form and the Sources screen), citing a source on an event, a
 * person or a couple, and changing a source.
 */
import { useEffect, useState, type FormEvent } from "react";
import { IconCheck, IconX } from "@tabler/icons-react";
import { parseDateInput } from "@stemma84/core";
import { api } from "../api.ts";
import { dateForInput, dateText, t } from "../i18n.ts";
import { Buttons, Field, useSave } from "../people/editing.tsx";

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
  newRepository: null,
});

/** The source as sent to the server; creates the typed repository first. */
export async function sourceBody(d: SourceDraft): Promise<Record<string, unknown>> {
  let repositoryId = d.repositoryId || null;
  if (d.newRepository && d.newRepository.name.trim()) {
    repositoryId = (await api<{ id: string }>("POST", "/api/repositories", d.newRepository)).id;
  }
  const { newRepository: _ignored, ...rest } = d;
  return { ...rest, repositoryId };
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
  const date = parseDateInput(value.documentDate);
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
      <Field label={t("source.callNumber")}>
        <input value={value.callNumber} onChange={(e) => set({ callNumber: e.target.value })} />
      </Field>
      <Field label={t("source.view")}>
        <input value={value.view} onChange={(e) => set({ view: e.target.value })} />
      </Field>
      <Field label={t("source.recordNumber")}>
        <input value={value.recordNumber} onChange={(e) => set({ recordNumber: e.target.value })} />
      </Field>
      <Field
        label={t("source.documentDate")}
        hint={value.documentDate.trim() === "" ? undefined : date === null ? <span className="error">{t("edit.dateUnreadable")}</span> : <span className="date-preview">→ {dateText(date)}</span>}
      >
        <input value={value.documentDate} onChange={(e) => set({ documentDate: e.target.value })} aria-invalid={date === null} />
      </Field>
      <Field label={t("source.url")} hint={t("source.urlHint")} wide>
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
          <Field label={t("source.document")}>
            <input value={value.document} onChange={(e) => set({ document: e.target.value })} />
          </Field>
          <Field label={t("source.author")}>
            <input value={value.author} onChange={(e) => set({ author: e.target.value })} />
          </Field>
          <Field label={t("source.classification")}>
            <input value={value.classification} onChange={(e) => set({ classification: e.target.value })} />
          </Field>
          <Field label={t("source.transcription")} wide>
            <textarea rows={6} value={value.transcription} onChange={(e) => set({ transcription: e.target.value })} />
          </Field>
          <Field label={t("source.notes")} wide>
            <textarea rows={3} value={value.notes} onChange={(e) => set({ notes: e.target.value })} />
          </Field>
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
    transcription: str(s.transcription),
    notes: str(s.notes),
    isPrivate: s.isPrivate === true,
  };
}

// ---------------------------------------------------------------------------

export type CitationTarget = { eventId: string } | { personId: string } | { familyId: string };

export interface EditableCitation {
  id: string;
  title: string;
  quality: number;
  evidence: string;
  note: string | null;
}

const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Cites a source (existing or new) on a target, or changes an existing citation. */
export function CitationForm({
  target,
  citation,
  suggestedTitle,
  suggestedKind,
  onSaved,
  onCancel,
}: {
  target: CitationTarget;
  citation: EditableCitation | null;
  suggestedTitle: string;
  suggestedKind: string;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [mode, setMode] = useState<"new" | "existing">("new");
  const [draft, setDraft] = useState(() => emptySource(suggestedTitle, suggestedKind));
  const [sources, setSources] = useState<SourceSummary[]>([]);
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<SourceSummary | null>(null);
  const [evidence, setEvidence] = useState(citation?.evidence ?? "direct");
  const [quality, setQuality] = useState(citation?.quality ?? 3);
  const [note, setNote] = useState(citation?.note ?? "");
  const { busy, error, run } = useSave(onSaved);

  useEffect(() => {
    if (mode === "existing" && sources.length === 0) void api<SourceSummary[]>("GET", "/api/sources").then(setSources);
  }, [mode, sources.length]);
  const matches = (() => {
    const q = fold(query.trim());
    if (!q) return [];
    return sources.filter((s) => fold(`${s.title} ${s.callNumber ?? ""} ${s.repository ?? ""}`).includes(q)).slice(0, 8);
  })();

  const ready = citation !== null || (mode === "existing" ? chosen !== null : draft.title.trim() !== "" && parseDateInput(draft.documentDate) !== null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    const values = { evidence, quality, note };
    void run(async () => {
      if (citation) return api("PATCH", `/api/citations/${citation.id}`, values);
      const source = mode === "existing" ? { sourceId: chosen!.id } : { newSource: await sourceBody(withTitle(draft, suggestedTitle || null)) };
      return api("POST", "/api/citations", { ...target, ...source, ...values });
    });
  };
  const remove = citation
    ? () => {
        if (confirm(t("cite.confirmDelete"))) void run(() => api("DELETE", `/api/citations/${citation.id}`));
      }
    : undefined;

  return (
    <form className="edit-form" onSubmit={submit}>
      <h3>{citation ? citation.title : t("cite.title")}</h3>
      {!citation && (
        <>
          <div className="segmented" role="radiogroup">
            {(["new", "existing"] as const).map((m) => (
              <button key={m} type="button" role="radio" aria-checked={mode === m} className={mode === m ? "on" : ""} onClick={() => setMode(m)}>
                {t(m === "new" ? "cite.new" : "cite.existing")}
              </button>
            ))}
          </div>
          {mode === "new" ? (
            <SourceFields value={draft} onChange={setDraft} standardTitle={suggestedTitle || null} />
          ) : (
            <div className="stack">
              <Field label={t("cite.search")}>
                <input
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setChosen(null);
                  }}
                  autoFocus
                />
              </Field>
              {chosen ? (
                <p className="notice">{t("cite.chosen", { title: chosen.title })}</p>
              ) : (
                query.trim() !== "" &&
                (matches.length === 0 ? (
                  <p className="hint">{t("cite.noMatch")}</p>
                ) : (
                  <ul className="source-picks">
                    {matches.map((s) => (
                      <li key={s.id}>
                        <button type="button" className="link" onClick={() => setChosen(s)}>
                          {s.title}
                        </button>
                        <span className="hint"> {[s.repositoryCode ?? s.repository, s.callNumber].filter(Boolean).join(", ")}</span>
                      </li>
                    ))}
                  </ul>
                ))
              )}
            </div>
          )}
        </>
      )}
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
      {error && <p className="error">{error}</p>}
      {citation ? (
        <Buttons busy={busy} onCancel={onCancel} onDelete={remove} />
      ) : (
        <div className="form-buttons">
          <button type="submit" className="primary" disabled={busy || !ready}>
            <IconCheck size={16} /> {busy ? t("edit.saving") : t("cite.save")}
          </button>
          <button type="button" className="secondary" onClick={onCancel} disabled={busy}>
            <IconX size={16} /> {t("edit.cancel")}
          </button>
        </div>
      )}
    </form>
  );
}
