/**
 * Réglages → Dictionnaires (propriétaire, éditeurs) : les prénoms, les
 * professions et les dépôts d'archives de l'arbre, pour les corriger d'un coup.
 *
 * - Noms de famille : les variantes d'un même nom (Surnames.tsx).
 * - Prénoms : chaque prénom employé, avec le nombre de personnes qui le portent
 *   (dont hommes et femmes) et les autres orthographes rencontrées.
 *   « Corriger » remplace le prénom partout ; vers un prénom déjà employé,
 *   les deux n'en font plus qu'un. Un prénom que le catalogue donne d'un sexe,
 *   porté par une personne de l'autre, est signalé : souvent une erreur de sexe.
 * - Professions : chaque profession employée (événements Profession et
 *   profession de la fiche), avec la définition des métiers anciens ; même correction.
 * - Dépôts : chaque dépôt avec son nombre de sources ; on le modifie (nom, type,
 *   département, site, adresse électronique), on le fusionne avec un autre (ses
 *   sources passent dans l'autre), on le supprime quand il n'a plus de source.
 *
 * Toutes ces corrections passent par l'API : versionnées, à l'historique
 * (annulables) et synchronisées. Voir apps/server/src/routes/dictionaries.ts.
 */
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { IconAlertTriangle, IconGitMerge, IconPencil, IconPlus, IconSearch, IconTrash } from "@tabler/icons-react";
import { api } from "../api.ts";
import { errorText, t, type TextKey } from "../i18n.ts";
import { Field } from "../people/editing.tsx";
import { Surnames } from "./Surnames.tsx";

type Part = "surnames" | "givenNames" | "occupations" | "repositories";

interface GivenName {
  name: string;
  spellings: string[];
  persons: number;
  male: number;
  female: number;
  usualSex: string | null;
}
interface Occupation {
  name: string;
  events: number;
  persons: number;
  definition: string | null;
}
interface Repository {
  id: string;
  name: string;
  kind: string;
  departmentCode: string | null;
  website: string | null;
  email: string | null;
  sources: number;
}

const REPOSITORY_KINDS = ["AD", "AM", "AN", "SHD", "press", "private", "online", "other"] as const;
const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function DictionariesSettings() {
  const [part, setPart] = useState<Part>("surnames");
  const [query, setQuery] = useState("");
  return (
    <section className="card dictionaries">
      {part !== "surnames" && <p className="hint">{t("dict.intro")}</p>}
      <div className="dict-bar">
        <div className="segmented" role="radiogroup">
          {(["surnames", "givenNames", "occupations", "repositories"] as const).map((p) => (
            <button key={p} type="button" role="radio" aria-checked={part === p} className={part === p ? "on" : ""} onClick={() => setPart(p)}>
              {t(`dict.${p}` as TextKey)}
            </button>
          ))}
        </div>
        <label className="dict-search">
          <IconSearch size={16} aria-hidden="true" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("dict.search")} aria-label={t("dict.search")} />
        </label>
      </div>
      {part === "surnames" && <Surnames query={query} />}
      {part === "givenNames" && <Words kind="given-names" query={query} />}
      {part === "occupations" && <Words kind="occupations" query={query} />}
      {part === "repositories" && <Repositories query={query} />}
    </section>
  );
}

/** Prénoms ou professions : la liste, et la correction d'une orthographe partout. */
function Words({ kind, query }: { kind: "given-names" | "occupations"; query: string }) {
  const [list, setList] = useState<(GivenName | Occupation)[] | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState("");
  const load = useCallback(() => {
    api<(GivenName | Occupation)[]>("GET", `/api/dictionaries/${kind}`).then(setList, (e) => setError(errorText(e)));
  }, [kind]);
  useEffect(load, [load]);
  const shown = useMemo(() => {
    const q = fold(query.trim());
    return (list ?? []).filter((w) => !q || fold(w.name).includes(q));
  }, [list, query]);
  const given = kind === "given-names";
  const uses = (w: GivenName | Occupation) => ("persons" in w && "male" in w ? w.persons : (w as Occupation).events + (w as Occupation).persons);

  const save = async (e: FormEvent, w: GivenName | Occupation) => {
    e.preventDefault();
    const to = value.trim();
    if (!to || to === w.name) return setEditing(null);
    const into = list?.find((x) => fold(x.name) === fold(to) && x !== w);
    if (!confirm(t(into ? "dict.mergeConfirm" : "dict.renameConfirm", { from: w.name, to, count: uses(w) }))) return;
    setBusy(true);
    setError("");
    try {
      const { changed } = await api<{ changed: number }>("POST", `/api/dictionaries/${kind}/rename`, { from: w.name, to });
      setDone(t("dict.renamed", { from: w.name, to, count: changed }));
      setEditing(null);
      load();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  if (!list) return error ? <p className="error">{error}</p> : <p className="hint">{t("common.loading")}</p>;
  return (
    <>
      {done && <p className="hint">{done}</p>}
      {error && <p className="error">{error}</p>}
      <p className="hint">{t(given ? "dict.givenCount" : "dict.occupationCount", { count: list.length })}</p>
      {shown.length === 0 ? (
        <p className="hint">{t("dict.none")}</p>
      ) : (
        <ul className="plain-list dict-list">
          {shown.map((w) => {
            const g = given ? (w as GivenName) : null;
            const o = given ? null : (w as Occupation);
            // Le catalogue dit « Marie : femme », une personne de l'arbre est notée homme.
            const odd = g && ((g.usualSex === "F" && g.male > 0) || (g.usualSex === "M" && g.female > 0));
            return (
              <li key={w.name} className="dict-row">
                {editing === w.name ? (
                  <form className="dict-edit" onSubmit={(e) => void save(e, w)}>
                    <input value={value} onChange={(e) => setValue(e.target.value)} autoFocus list={`dict-${kind}`} aria-label={t("dict.newSpelling")} />
                    <button className="primary small" disabled={busy}>
                      {t("dict.replaceEverywhere")}
                    </button>
                    <button type="button" className="secondary small" onClick={() => setEditing(null)}>
                      {t("common.cancel")}
                    </button>
                  </form>
                ) : (
                  <>
                    <strong>{w.name}</strong>
                    <span className="hint">
                      {" "}
                      ·{" "}
                      {g
                        ? t("dict.persons", { count: g.persons, male: g.male, female: g.female })
                        : t("dict.occupationUses", { events: o!.events, persons: o!.persons })}
                    </span>
                    {g && g.spellings.length > 1 && <span className="hint"> · {t("dict.alsoWritten", { list: g.spellings.slice(1).join(", ") })}</span>}
                    {odd && (
                      <span className="warning">
                        {" "}
                        <IconAlertTriangle size={14} aria-hidden="true" /> {t(g!.usualSex === "F" ? "dict.usuallyFemale" : "dict.usuallyMale")}
                      </span>
                    )}
                    {o?.definition && <div className="hint dict-definition">{o.definition}</div>}
                    <button
                      type="button"
                      className="icon-button"
                      onClick={() => {
                        setEditing(w.name);
                        setValue(w.name);
                        setDone("");
                      }}
                      title={t("dict.correct")}
                      aria-label={t("dict.correct")}
                    >
                      <IconPencil size={16} />
                    </button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <datalist id={`dict-${kind}`}>
        {list.map((w) => (
          <option key={w.name} value={w.name} />
        ))}
      </datalist>
    </>
  );
}

interface RepositoryDraft {
  name: string;
  kind: string;
  departmentCode: string;
  website: string;
  email: string;
}
const draftOf = (r?: Repository): RepositoryDraft => ({
  name: r?.name ?? "",
  kind: r?.kind ?? "AD",
  departmentCode: r?.departmentCode ?? "",
  website: r?.website ?? "",
  email: r?.email ?? "",
});

/** Les dépôts d'archives : modifier, fusionner, supprimer, créer. */
function Repositories({ query }: { query: string }) {
  const [list, setList] = useState<Repository[] | null>(null);
  const [error, setError] = useState("");
  /** Dépôt ouvert en modification ; "new" : un nouveau dépôt. */
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<RepositoryDraft>(draftOf());
  const [merging, setMerging] = useState<string | null>(null);
  const [into, setInto] = useState("");
  const load = useCallback(() => {
    api<Repository[]>("GET", "/api/repositories").then(setList, (e) => setError(errorText(e)));
  }, []);
  useEffect(load, [load]);
  const shown = useMemo(() => {
    const q = fold(query.trim());
    return (list ?? []).filter((r) => !q || fold(`${r.name} ${r.departmentCode ?? ""}`).includes(q));
  }, [list, query]);

  const run = async (work: () => Promise<unknown>) => {
    setError("");
    try {
      await work();
      setEditing(null);
      setMerging(null);
      load();
    } catch (e) {
      setError(errorText(e));
    }
  };
  const body = () => ({ ...draft, departmentCode: draft.departmentCode.trim() || null, website: draft.website.trim() || null, email: draft.email.trim() || null });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!draft.name.trim()) return;
    void run(() => (editing === "new" ? api("POST", "/api/repositories", body()) : api("PATCH", `/api/repositories/${editing}`, body())));
  };
  const remove = (r: Repository) => {
    if (confirm(t("dict.repoDeleteConfirm", { name: r.name }))) void run(() => api("DELETE", `/api/repositories/${r.id}`));
  };
  const merge = (r: Repository) => {
    const target = list?.find((x) => x.id === into);
    if (!target || !confirm(t("dict.repoMergeConfirm", { from: r.name, to: target.name, count: r.sources }))) return;
    void run(() => api("POST", `/api/repositories/${r.id}/merge`, { into }));
  };

  const form = (
    <form className="form-grid dict-repo-form" onSubmit={submit}>
      <Field label={t("source.repositoryName")} wide>
        <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} autoFocus required />
      </Field>
      <Field label={t("source.repositoryKind")}>
        <select value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value })}>
          {REPOSITORY_KINDS.map((k) => (
            <option key={k} value={k}>
              {t(`repo.${k}` as TextKey)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t("source.repositoryDepartment")}>
        <input value={draft.departmentCode} maxLength={3} onChange={(e) => setDraft({ ...draft, departmentCode: e.target.value })} />
      </Field>
      <Field label={t("dict.repoWebsite")}>
        <input type="url" value={draft.website} placeholder="https://" onChange={(e) => setDraft({ ...draft, website: e.target.value })} />
      </Field>
      <Field label={t("dict.repoEmail")}>
        <input type="email" value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} />
      </Field>
      <div className="form-buttons wide">
        <button className="primary">{t("edit.save")}</button>
        <button type="button" className="secondary" onClick={() => setEditing(null)}>
          {t("common.cancel")}
        </button>
      </div>
    </form>
  );

  if (!list) return error ? <p className="error">{error}</p> : <p className="hint">{t("common.loading")}</p>;
  return (
    <>
      {error && <p className="error">{error}</p>}
      <p>
        <button
          type="button"
          className="add-button"
          onClick={() => {
            setEditing("new");
            setDraft(draftOf());
          }}
        >
          <IconPlus size={16} /> {t("dict.repoNew")}
        </button>
      </p>
      {editing === "new" && form}
      {shown.length === 0 ? (
        <p className="hint">{t("dict.none")}</p>
      ) : (
        <ul className="plain-list dict-list">
          {shown.map((r) => (
            <li key={r.id} className="dict-row">
              {editing === r.id ? (
                form
              ) : (
                <>
                  <strong>{r.name}</strong>
                  <span className="hint">
                    {" "}
                    · {t(`repo.${r.kind}` as TextKey)}
                    {r.departmentCode && ` (${r.departmentCode})`} · {t("dict.repoSources", { count: r.sources })}
                  </span>
                  {(r.website || r.email) && (
                    <div className="hint">
                      {r.website && (
                        <a href={r.website} target="_blank" rel="noreferrer">
                          {r.website}
                        </a>
                      )}
                      {r.website && r.email && " · "}
                      {r.email}
                    </div>
                  )}
                  <span className="dict-actions">
                    <button
                      type="button"
                      className="icon-button"
                      onClick={() => {
                        setEditing(r.id);
                        setDraft(draftOf(r));
                      }}
                      title={t("edit.edit")}
                      aria-label={t("edit.edit")}
                    >
                      <IconPencil size={16} />
                    </button>
                    {list.length > 1 && (
                      <button
                        type="button"
                        className="icon-button"
                        onClick={() => {
                          setMerging(merging === r.id ? null : r.id);
                          setInto("");
                        }}
                        title={t("dict.repoMerge")}
                        aria-label={t("dict.repoMerge")}
                      >
                        <IconGitMerge size={16} />
                      </button>
                    )}
                    {r.sources === 0 && (
                      <button type="button" className="icon-button" onClick={() => remove(r)} title={t("dict.repoDelete")} aria-label={t("dict.repoDelete")}>
                        <IconTrash size={16} />
                      </button>
                    )}
                  </span>
                  {merging === r.id && (
                    <div className="dict-edit">
                      <span>{t("dict.repoMergeInto")}</span>
                      <select value={into} onChange={(e) => setInto(e.target.value)} autoFocus>
                        <option value="">—</option>
                        {list
                          .filter((x) => x.id !== r.id)
                          .map((x) => (
                            <option key={x.id} value={x.id}>
                              {x.name}
                            </option>
                          ))}
                      </select>
                      <button type="button" className="primary small" disabled={!into} onClick={() => merge(r)}>
                        {t("dict.repoMerge")}
                      </button>
                    </div>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
