/**
 * Écran « Dépouillements » : le journal de ce qui a déjà été parcouru aux
 * archives — commune, types d'actes, années, résultat —, y compris quand rien
 * n'a été trouvé. Les filtres répondent à « ai-je déjà regardé ? » : commune
 * (ou nom cherché), type d'acte, année couverte, résultat.
 */
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { IconExternalLink, IconPencil, IconPlus, IconSearch, IconTrash } from "@tabler/icons-react";
import { api } from "../api.ts";
import { errorText, t } from "../i18n.ts";
import { Buttons, Field, useSave, usePlaces } from "../people/editing.tsx";
import { HelpButton } from "../help/HelpButton.tsx";
import { AiSearches } from "./AiSearches.tsx";
import { DataTable, type Column } from "./DataTable.tsx";

const ACTS = ["birth", "marriage", "death", "tables", "census", "military", "notary", "other"] as const;
const RESULTS = ["found", "nothing", "partial"] as const;

interface Entry {
  id: string;
  commune: string;
  departmentCode: string | null;
  acts: string[];
  yearFrom: number;
  yearTo: number;
  result: (typeof RESULTS)[number];
  searchedFor: string | null;
  register: string | null;
  url: string | null;
  searchedOn: string | null;
  notes: string | null;
}

const actLabel = (a: string) => t(`searchLog.act.${a}` as "searchLog.act.birth");
const resultLabel = (r: string) => t(`searchLog.result.${r}` as "searchLog.result.found");
const years = (e: Entry) => (e.yearFrom === e.yearTo ? String(e.yearFrom) : `${e.yearFrom} – ${e.yearTo}`);
/** « 2026-03-14 » → « 14/03/2026 », selon la langue du navigateur. */
const day = (iso: string | null) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString() : "");
const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** `own` : le journal de l'utilisateur, fermé à un compte limité à une branche, qui ne voit que celui de son IA. */
export function SearchLogScreen({ own, onOpenPerson }: { own: boolean; onOpenPerson: (id: string) => void }) {
  const [tab, setTab] = useState<"own" | "ai">(own ? "own" : "ai");
  return (
    <div className="card tracking">
      <div className="tracking-head">
        <h1>
          {t("nav.searchLog")} <HelpButton topic="searchLog" />
        </h1>
        {own && (
          <span className="segmented" role="tablist" aria-label={t("nav.searchLog")}>
            {(["own", "ai"] as const).map((k) => (
              <button key={k} type="button" role="tab" className={tab === k ? "active" : ""} aria-selected={tab === k} onClick={() => setTab(k)}>
                {t(`searchLog.tab.${k}`)}
              </button>
            ))}
          </span>
        )}
      </div>
      {tab === "ai" ? <AiSearches onOpenPerson={onOpenPerson} /> : <OwnSearches />}
    </div>
  );
}

function OwnSearches() {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const [query, setQuery] = useState("");
  const [act, setAct] = useState("");
  const [year, setYear] = useState("");
  const [result, setResult] = useState("");
  const [editing, setEditing] = useState<Entry | "new" | null>(null);

  useEffect(() => {
    api<Entry[]>("GET", "/api/search-log")
      .then(setEntries)
      .catch((e) => setError(errorText(e)));
  }, [version]);

  const shown = useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    const wanted = /^\d{4}$/.test(year) ? Number(year) : null;
    return (entries ?? []).filter(
      (e) =>
        (!act || e.acts.includes(act)) &&
        (!result || e.result === result) &&
        (wanted === null || (e.yearFrom <= wanted && wanted <= e.yearTo)) &&
        words.every((w) => fold([e.commune, e.departmentCode, e.searchedFor, e.register, e.notes].join(" ")).includes(w)),
    );
  }, [entries, query, act, year, result]);

  if (error) return <p className="error">{error}</p>;
  if (!entries) return <p className="hint">{t("common.loading")}</p>;

  const done = () => {
    setEditing(null);
    setVersion((v) => v + 1);
  };
  const remove = async (entry: Entry) => {
    if (!confirm(t("searchLog.confirmDelete"))) return;
    try {
      await api("DELETE", `/api/search-log/${entry.id}`, {});
      done();
    } catch (e) {
      setError(errorText(e));
    }
  };

  const columns: Column<Entry>[] = [
    { key: "commune", label: t("searchLog.commune"), sort: (e) => e.commune, render: (e) => (e.departmentCode ? `${e.commune} (${e.departmentCode})` : e.commune) },
    { key: "acts", label: t("searchLog.acts"), sort: (e) => e.acts.map(actLabel).join(", "), render: (e) => e.acts.map(actLabel).join(", ") },
    { key: "years", label: t("searchLog.years"), sort: (e) => e.yearFrom, render: years },
    {
      key: "result",
      label: t("searchLog.result"),
      sort: (e) => RESULTS.indexOf(e.result),
      render: (e) => <span className={`chip search-${e.result}`}>{resultLabel(e.result)}</span>,
    },
    { key: "searchedFor", label: t("searchLog.searchedFor"), sort: (e) => e.searchedFor, render: (e) => <span title={e.notes ?? undefined}>{e.searchedFor}</span>, className: "subject" },
    { key: "register", label: t("searchLog.register"), sort: (e) => e.register, render: (e) => e.register },
    { key: "date", label: t("searchLog.searchedOn"), sort: (e) => e.searchedOn, render: (e) => day(e.searchedOn) },
    {
      key: "tools",
      label: "",
      render: (e) => (
        <span className="row-tools">
          {e.url && /^https?:\/\//i.test(e.url) && (
            <a href={e.url} target="_blank" rel="noopener noreferrer" title={t("research.openUrl")} aria-label={t("research.openUrl")}>
              <IconExternalLink size={16} />
            </a>
          )}
          <button type="button" className="icon-button" onClick={() => setEditing(e)} title={t("edit.edit")} aria-label={t("edit.edit")}>
            <IconPencil size={15} />
          </button>
          <button type="button" className="icon-button" onClick={() => void remove(e)} title={t("searchLog.delete")} aria-label={t("searchLog.delete")}>
            <IconTrash size={15} />
          </button>
        </span>
      ),
    },
  ];

  return (
    <>
      <div className="tracking-head">
        <span className="hint">{t("searchLog.count", { shown: shown.length, total: entries.length })}</span>
        <span className="tracking-actions">
          <button type="button" className="primary" onClick={() => setEditing("new")}>
            <IconPlus size={16} /> {t("searchLog.new")}
          </button>
        </span>
      </div>
      {editing && (
        <EntryForm
          key={editing === "new" ? "new" : editing.id}
          entry={editing === "new" ? null : editing}
          communes={entries.map((e) => e.commune)}
          onDone={done}
          onCancel={() => setEditing(null)}
          onDelete={editing === "new" ? undefined : () => void remove(editing)}
        />
      )}
      <div className="filters">
        <label className="people-search">
          <IconSearch size={18} />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("searchLog.search")} aria-label={t("searchLog.search")} />
        </label>
        <select value={act} onChange={(e) => setAct(e.target.value)} aria-label={t("searchLog.acts")}>
          <option value="">{t("searchLog.allActs")}</option>
          {ACTS.map((a) => (
            <option key={a} value={a}>
              {actLabel(a)}
            </option>
          ))}
        </select>
        <input
          className="search-year"
          inputMode="numeric"
          maxLength={4}
          value={year}
          onChange={(e) => setYear(e.target.value.replace(/\D/g, ""))}
          placeholder={t("searchLog.year")}
          aria-label={t("searchLog.year")}
        />
        <select value={result} onChange={(e) => setResult(e.target.value)} aria-label={t("searchLog.result")}>
          <option value="">{t("searchLog.allResults")}</option>
          {RESULTS.map((r) => (
            <option key={r} value={r}>
              {resultLabel(r)}
            </option>
          ))}
        </select>
      </div>
      <DataTable
        rows={shown}
        columns={columns}
        selectedId={editing && editing !== "new" ? editing.id : null}
        empty={entries.length === 0 ? t("searchLog.empty") : t("searchLog.noneShown")}
      />
    </>
  );
}

function EntryForm({ entry, communes, onDone, onCancel, onDelete }: { entry: Entry | null; communes: string[]; onDone: () => void; onCancel: () => void; onDelete?: () => void }) {
  const places = usePlaces();
  const [d, setD] = useState({
    commune: entry?.commune ?? "",
    departmentCode: entry?.departmentCode ?? "",
    acts: entry?.acts ?? ([] as string[]),
    yearFrom: entry ? String(entry.yearFrom) : "",
    yearTo: entry ? String(entry.yearTo) : "",
    result: entry?.result ?? "nothing",
    searchedFor: entry?.searchedFor ?? "",
    register: entry?.register ?? "",
    url: entry?.url ?? "",
    searchedOn: entry ? (entry.searchedOn ?? "") : new Date().toLocaleDateString("en-CA"),
    notes: entry?.notes ?? "",
  });
  const set = (patch: Partial<typeof d>) => setD((current) => ({ ...current, ...patch }));
  const { busy, error, run } = useSave(onDone);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const body = { ...d, yearFrom: Number(d.yearFrom), yearTo: Number(d.yearTo || d.yearFrom) };
    void run(() => (entry ? api("PATCH", `/api/search-log/${entry.id}`, body) : api("POST", "/api/search-log", body)));
  };
  /** Les communes déjà notées, puis celles de l'arbre. */
  const suggestions = [...new Set([...communes, ...places.map((p) => p.name)])].sort((a, b) => a.localeCompare(b, "fr"));

  return (
    <form className="edit-form tracking-form" onSubmit={submit}>
      <h2>{entry ? t("searchLog.edit") : t("searchLog.new")}</h2>
      <div className="form-grid">
        <Field label={t("searchLog.commune")}>
          <input value={d.commune} onChange={(e) => set({ commune: e.target.value })} list="search-log-communes" required maxLength={200} autoFocus />
        </Field>
        <Field label={t("research.department")}>
          <input value={d.departmentCode} onChange={(e) => set({ departmentCode: e.target.value })} maxLength={3} />
        </Field>
        <Field label={t("searchLog.yearFrom")}>
          <input type="number" min={1000} max={2100} value={d.yearFrom} onChange={(e) => set({ yearFrom: e.target.value })} required />
        </Field>
        <Field label={t("searchLog.yearTo")}>
          <input type="number" min={1000} max={2100} value={d.yearTo} onChange={(e) => set({ yearTo: e.target.value })} placeholder={d.yearFrom} />
        </Field>
        <fieldset className="wide search-acts">
          <legend>{t("searchLog.acts")}</legend>
          {ACTS.map((a) => (
            <label key={a} className="checkbox">
              <input type="checkbox" checked={d.acts.includes(a)} onChange={(e) => set({ acts: e.target.checked ? [...d.acts, a] : d.acts.filter((x) => x !== a) })} />
              {actLabel(a)}
            </label>
          ))}
        </fieldset>
        <Field label={t("searchLog.result")}>
          <select value={d.result} onChange={(e) => set({ result: e.target.value as Entry["result"] })}>
            {RESULTS.map((r) => (
              <option key={r} value={r}>
                {resultLabel(r)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("searchLog.searchedOn")}>
          <input type="date" value={d.searchedOn} onChange={(e) => set({ searchedOn: e.target.value })} />
        </Field>
        <Field label={t("searchLog.register")}>
          <input value={d.register} onChange={(e) => set({ register: e.target.value })} placeholder={t("searchLog.registerHint")} maxLength={300} />
        </Field>
        <Field label={t("searchLog.searchedFor")} wide>
          <input value={d.searchedFor} onChange={(e) => set({ searchedFor: e.target.value })} maxLength={1000} />
        </Field>
        <Field label={t("research.url")} wide>
          <input type="url" value={d.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://" />
        </Field>
        <Field label={t("searchLog.notes")} wide>
          <textarea rows={3} value={d.notes} onChange={(e) => set({ notes: e.target.value })} />
        </Field>
      </div>
      <datalist id="search-log-communes">
        {suggestions.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      {d.acts.length === 0 && <p className="hint">{t("searchLog.chooseActs")}</p>}
      {error && <p className="error">{error}</p>}
      <Buttons busy={busy} onCancel={onCancel} onDelete={onDelete} deleteLabel={t("searchLog.delete")} />
    </form>
  );
}
