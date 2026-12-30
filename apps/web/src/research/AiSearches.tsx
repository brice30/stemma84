/**
 * Onglet « Par l'IA » des dépouillements : les recherches que l'assistant a
 * faites, notées par lui-même pour ne pas les refaire. « Du nouveau depuis »
 * dit ce que l'arbre a appris ensuite : c'est ce qui l'autorise à recommencer.
 */
import { useEffect, useMemo, useState } from "react";
import { IconExternalLink, IconSearch, IconTrash } from "@tabler/icons-react";
import { api } from "../api.ts";
import { errorText, t } from "../i18n.ts";
import { DataTable, type Column } from "./DataTable.tsx";
import { eventLabel } from "./ResearchScreen.tsx";

interface News {
  kind: "name" | "event" | "relative" | "source" | "note";
  added: boolean;
  person: string | null;
  label: string | null;
  date: string | null;
}
interface AiSearch {
  id: string;
  date: string;
  person: { id: string; name: string } | null;
  personLabel: string | null;
  lookedFor: string;
  searchedIn: string;
  terms: string | null;
  url: string | null;
  result: "found" | "nothing" | "partial";
  summary: string | null;
  whyAgain: string | null;
  by: string | null;
  news: { total: number; items: News[] } | null;
}

const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const newsText = (n: News) => {
  const what = [n.kind === "event" ? eventLabel(n.label) : n.label, n.person].filter(Boolean).join(" — ");
  return `${t(`aiSearch.news.${n.kind}`)}${what ? ` : ${what}` : ""} (${t(n.added ? "aiSearch.added" : "aiSearch.changed")})`;
};

export function AiSearches({ onOpenPerson }: { onOpenPerson: (id: string) => void }) {
  const [list, setList] = useState<AiSearch[] | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [result, setResult] = useState("");
  useEffect(() => {
    api<{ searches: AiSearch[] }>("GET", "/api/ai-searches").then((r) => setList(r.searches), (e) => setError(errorText(e)));
  }, []);
  const shown = useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    return (list ?? []).filter((s) => {
      const said = fold([s.person?.name ?? s.personLabel, s.lookedFor, s.searchedIn, s.terms, s.summary].join(" "));
      return (!result || s.result === result) && words.every((w) => said.includes(w));
    });
  }, [list, query, result]);

  if (error) return <p className="error">{error}</p>;
  if (!list) return <p className="hint">{t("common.loading")}</p>;
  const remove = async (s: AiSearch) => {
    if (!confirm(t("aiSearch.confirmDelete"))) return;
    try {
      await api("DELETE", `/api/ai-searches/${s.id}`, {});
      setList(list.filter((x) => x.id !== s.id));
    } catch (e) {
      setError(errorText(e));
    }
  };

  const columns: Column<AiSearch>[] = [
    { key: "date", label: t("aiSearch.date"), sort: (s) => s.date, render: (s) => <span title={s.by ?? undefined}>{new Date(s.date).toLocaleDateString()}</span> },
    {
      key: "person",
      label: t("aiSearch.person"),
      sort: (s) => s.person?.name ?? s.personLabel,
      render: (s) =>
        s.person ? (
          <button type="button" className="link" onClick={() => onOpenPerson(s.person!.id)}>
            {s.person.name}
          </button>
        ) : (
          s.personLabel
        ),
    },
    {
      key: "lookedFor",
      label: t("aiSearch.lookedFor"),
      sort: (s) => s.lookedFor,
      className: "subject",
      render: (s) => (
        <>
          {s.lookedFor}
          {s.terms && <span className="hint block">{t("aiSearch.terms", { terms: s.terms })}</span>}
          {s.whyAgain && <span className="hint block">{t("aiSearch.whyAgain", { why: s.whyAgain })}</span>}
        </>
      ),
    },
    {
      key: "searchedIn",
      label: t("aiSearch.searchedIn"),
      sort: (s) => s.searchedIn,
      render: (s) => (
        <>
          {s.searchedIn}
          {s.url && /^https?:\/\//i.test(s.url) && (
            <a href={s.url} target="_blank" rel="noopener noreferrer" title={t("research.openUrl")} aria-label={t("research.openUrl")}>
              {" "}
              <IconExternalLink size={15} />
            </a>
          )}
        </>
      ),
    },
    {
      key: "result",
      label: t("searchLog.result"),
      sort: (s) => ["found", "nothing", "partial"].indexOf(s.result),
      className: "subject",
      render: (s) => (
        <>
          <span className={`chip search-${s.result}`}>{t(`searchLog.result.${s.result}`)}</span>
          {s.summary && <span className="hint block">{s.summary}</span>}
        </>
      ),
    },
    {
      key: "news",
      label: t("aiSearch.news"),
      sort: (s) => s.news?.total ?? null,
      className: "subject",
      render: (s) =>
        s.news?.total ? (
          <details>
            <summary>{t("aiSearch.newsCount", { count: s.news.total })}</summary>
            <ul className="ai-news">
              {s.news.items.map((n, i) => (
                <li key={i}>{newsText(n)}</li>
              ))}
            </ul>
          </details>
        ) : (
          <span className="hint">{s.news ? t("aiSearch.noNews") : ""}</span>
        ),
    },
    {
      key: "tools",
      label: "",
      render: (s) => (
        <span className="row-tools">
          <button type="button" className="icon-button" onClick={() => void remove(s)} title={t("aiSearch.delete")} aria-label={t("aiSearch.delete")}>
            <IconTrash size={15} />
          </button>
        </span>
      ),
    },
  ];

  return (
    <>
      <p className="hint">{t("aiSearch.intro")}</p>
      <div className="filters">
        <label className="people-search">
          <IconSearch size={18} />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("aiSearch.search")} aria-label={t("aiSearch.search")} />
        </label>
        <select value={result} onChange={(e) => setResult(e.target.value)} aria-label={t("searchLog.result")}>
          <option value="">{t("searchLog.allResults")}</option>
          {(["found", "nothing", "partial"] as const).map((r) => (
            <option key={r} value={r}>
              {t(`searchLog.result.${r}`)}
            </option>
          ))}
        </select>
        <span className="hint">{t("aiSearch.count", { shown: shown.length, total: list.length })}</span>
      </div>
      <DataTable rows={shown} columns={columns} empty={list.length === 0 ? t("aiSearch.empty") : t("searchLog.noneShown")} />
    </>
  );
}
