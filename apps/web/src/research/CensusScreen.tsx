/**
 * Écran « Recensements » : les foyers déjà dans l'arbre (saisis d'un bloc ou fiche par
 * fiche), que l'on cherche, filtre par commune ou année, trie et déplie, et les
 * recensements dont l'acte est rangé mais dont le foyer reste à saisir.
 */
import { useEffect, useState } from "react";
import { IconBooks, IconChevronDown, IconChevronRight, IconListCheck, IconPlus, IconRobot, IconSearch } from "@tabler/icons-react";
import { api } from "../api.ts";
import { dateText, errorText, t } from "../i18n.ts";
import { HelpButton } from "../help/HelpButton.tsx";
import { useHouseholdUndo } from "../acts/DeleteHousehold.tsx";
import { HouseholdView, whereText } from "../acts/HouseholdView.tsx";
import { later, readQueue, type QueuedCensus } from "../acts/censusQueue.ts";

interface Listed {
  total: number;
  years: number[];
  /** « none » : foyers sans commune. */
  communes: { id: string; name: string | null; count: number }[];
  households: { key: string; date: string; place: string | null; placeDetail: string | null; sourceId: string | null; members: string[]; hidden: number }[];
  toEnter: { sourceId: string; title: string; callNumber: string | null; view: string | null; date: string | null; images: number }[];
}

const SORTS = ["commune", "year", "recent", "name"] as const;
type Sort = (typeof SORTS)[number];
const SORT_KEY = "stemma84.census.sort";
const readSort = (): Sort => SORTS.find((s) => s === localStorage.getItem(SORT_KEY)) ?? "commune";

/** La liste telle qu'on l'a laissée pour modifier un foyer : on y revient au même endroit. */
let left: { query: string; year: string; placeId: string; open: string | null } | null = null;

export function CensusScreen({ initialYear = "", canEnter, onOpenPerson, onOpenSource, onEnter, onOpenProposals, onCheck }: { /** Année choisie depuis le tableau de bord. */ initialYear?: string; /** Saisir et relire les propositions : éditeurs de tout l'arbre. */ canEnter: boolean; onOpenPerson: (id: string) => void; onOpenSource: (id: string) => void; onEnter: (sourceId?: string) => void; onOpenProposals: () => void; /** Vérifier les foyers lus par l'IA, à partir de celui-ci. */ onCheck: (first: QueuedCensus) => void }) {
  const [data, setData] = useState<Listed | null>(null);
  const [error, setError] = useState("");
  const [back] = useState(left);
  const [query, setQuery] = useState(back?.query ?? "");
  const [year, setYear] = useState(back?.year ?? initialYear);
  const [placeId, setPlaceId] = useState(back?.placeId ?? "");
  const [sort, setSort] = useState(readSort);
  const [open, setOpen] = useState<string | null>(back?.open ?? null);
  const [proposed, setProposed] = useState<QueuedCensus[]>([]);
  const [version, setVersion] = useState(0);
  const undo = useHouseholdUndo(() => setVersion((v) => v + 1));

  useEffect(() => {
    let current = true;
    const timer = setTimeout(
      () =>
        api<Listed>("GET", `/api/census?q=${encodeURIComponent(query)}&year=${year}&placeId=${encodeURIComponent(placeId)}&sort=${sort}`).then(
          (d) => {
            if (!current) return;
            setData(d);
            setError("");
          },
          (e) => current && setError(errorText(e)),
        ),
      query ? 250 : 0,
    );
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query, year, placeId, sort, version]);
  useEffect(() => {
    left = null;
  }, []);
  useEffect(() => {
    if (back?.open && data) document.querySelector('.census-toggle[aria-expanded="true"]')?.scrollIntoView({ block: "center" });
  }, [back, data !== null]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (canEnter) readQueue().then(setProposed, () => undefined);
  }, [canEnter]);

  if (!data) return error ? <p className="error">{error}</p> : <p className="hint">{t("common.loading")}</p>;
  return (
    <div className="card tracking">
      <div className="tracking-head">
        <h1>
          {t("nav.census")} <HelpButton topic="census" />
        </h1>
        <span className="hint">{t("censusList.count", { count: data.total })}</span>
        {canEnter && (
          <span className="tracking-actions">
            <button type="button" className="primary" onClick={() => onEnter()}>
              <IconPlus size={16} /> {t("censusList.new")}
            </button>
          </span>
        )}
      </div>
      {error && <p className="error">{error}</p>}
      {undo.view}
      {proposed.length > 0 && (
        <p className="notice census-to-check">
          <IconRobot size={16} aria-hidden="true" /> <span>{t("censusList.proposed", { count: proposed.length })}</span>
          <button type="button" className="primary" onClick={() => onCheck(proposed.find((q) => !later.has(q.id)) ?? proposed[0]!)}>
            {t("censusList.check")}
          </button>
          <button type="button" className="link" onClick={onOpenProposals}>
            {t("censusList.openProposals")}
          </button>
        </p>
      )}
      {data.toEnter.length > 0 && (
        <section className="census-section">
          <h2>{t("censusList.toEnter", { count: data.toEnter.length })}</h2>
          <p className="hint">{t("censusList.toEnterHint")}</p>
          <ul className="plain-list census-list">
            {data.toEnter.map((s) => (
              <li key={s.sourceId} className="census-row">
                <span className="census-text">
                  <button type="button" className="link" onClick={() => onOpenSource(s.sourceId)}>
                    {s.title}
                  </button>
                  <span className="hint">
                    {[s.date && dateText(s.date), s.callNumber, s.view && t("proposals.actView", { view: s.view }), s.images === 0 && t("censusList.noImage")].filter(Boolean).map((x) => ` · ${x}`)}
                  </span>
                </span>
                {canEnter && (
                  <button type="button" className="secondary" onClick={() => onEnter(s.sourceId)}>
                    <IconListCheck size={16} /> {t("censusList.enter")}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="census-section">
        <h2>{t("censusList.households")}</h2>
        <div className="census-filters">
          <label className="search-field">
            <IconSearch size={16} aria-hidden="true" />
            <input type="search" value={query} placeholder={t("censusList.search")} aria-label={t("censusList.search")} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <select value={placeId} aria-label={t("censusList.commune")} onChange={(e) => setPlaceId(e.target.value)}>
            <option value="">{t("censusList.allCommunes")}</option>
            {data.communes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name ?? t("censusList.noCommune")} ({c.count})
              </option>
            ))}
          </select>
          <select value={year} aria-label={t("censusList.year")} onChange={(e) => setYear(e.target.value)}>
            <option value="">{t("censusList.allYears")}</option>
            {data.years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <label className="census-sort">
            {t("censusList.sort")}
            <select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value as Sort);
                localStorage.setItem(SORT_KEY, e.target.value);
              }}
            >
              {SORTS.map((s) => (
                <option key={s} value={s}>
                  {t(`censusList.sort.${s}`)}
                </option>
              ))}
            </select>
          </label>
          {(query || year || placeId) && (
            <button
              type="button"
              className="link"
              onClick={() => {
                setQuery("");
                setYear("");
                setPlaceId("");
              }}
            >
              {t("censusList.clear")}
            </button>
          )}
        </div>
        {data.households.length === 0 && <p className="hint">{t(query || year || placeId ? "censusList.notFound" : "censusList.empty")}</p>}
        <ul className="plain-list census-list">
          {data.households.map((h, i) => (
            <li key={h.key}>
              {/* Rangés par commune : son nom en tête de ses foyers. */}
              {sort === "commune" && (i === 0 || data.households[i - 1]!.place !== h.place) && <h3 className="census-commune">{h.place ?? t("censusList.noCommune")}</h3>}
              <div className="census-row">
                <button type="button" className="census-toggle" aria-expanded={open === h.key} onClick={() => setOpen(open === h.key ? null : h.key)}>
                  {open === h.key ? <IconChevronDown size={16} aria-hidden="true" /> : <IconChevronRight size={16} aria-hidden="true" />}
                  <strong>{dateText(h.date) ?? h.date}</strong>
                  <span className="census-text">
                    {h.members.join(", ") || t("census.hiddenLines", { count: h.hidden })}
                    <span className="hint">{whereText(h) || t("census.noAddress")}</span>
                  </span>
                </button>
                {h.sourceId && (
                  <button type="button" className="icon-button" onClick={() => onOpenSource(h.sourceId!)} title={t("censusList.openSource")} aria-label={t("censusList.openSource")}>
                    <IconBooks size={16} />
                  </button>
                )}
              </div>
              {open === h.key && (
                <HouseholdView
                  householdKey={h.key}
                  onOpenPerson={onOpenPerson}
                  canDelete={canEnter}
                  onEdit={() => (left = { query, year, placeId, open: h.key })}
                  onDeleted={(revisionId) => {
                    setOpen(null);
                    undo.deleted(revisionId);
                    setVersion((v) => v + 1);
                  }}
                />
              )}
            </li>
          ))}
        </ul>
        {data.total > data.households.length && <p className="hint">{t("censusList.more", { shown: data.households.length, total: data.total })}</p>}
      </section>
    </div>
  );
}
