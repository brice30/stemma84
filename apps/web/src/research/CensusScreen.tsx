/**
 * Écran « Recensements » : les foyers déjà dans l'arbre (saisis d'un bloc ou fiche par
 * fiche), que l'on cherche par nom, commune ou année et que l'on déplie, et les
 * recensements dont l'acte est rangé mais dont le foyer reste à saisir.
 */
import { useEffect, useState } from "react";
import { IconBooks, IconChevronDown, IconChevronRight, IconListCheck, IconPlus, IconRobot, IconSearch } from "@tabler/icons-react";
import { api } from "../api.ts";
import { dateText, errorText, t } from "../i18n.ts";
import { HelpButton } from "../help/HelpButton.tsx";
import { HouseholdView, whereText } from "../acts/HouseholdView.tsx";

interface Listed {
  total: number;
  years: number[];
  households: { key: string; date: string; place: string | null; placeDetail: string | null; sourceId: string | null; members: string[]; hidden: number }[];
  toEnter: { sourceId: string; title: string; callNumber: string | null; view: string | null; date: string | null; images: number }[];
}

export function CensusScreen({ canEnter, onOpenPerson, onOpenSource, onEnter, onOpenProposals }: { /** Saisir et relire les propositions : éditeurs de tout l'arbre. */ canEnter: boolean; onOpenPerson: (id: string) => void; onOpenSource: (id: string) => void; onEnter: (sourceId?: string) => void; onOpenProposals: () => void }) {
  const [data, setData] = useState<Listed | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [year, setYear] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [proposed, setProposed] = useState(0);

  useEffect(() => {
    let current = true;
    const timer = setTimeout(
      () =>
        api<Listed>("GET", `/api/census?q=${encodeURIComponent(query)}&year=${year}`).then(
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
  }, [query, year]);
  useEffect(() => {
    if (canEnter) api<{ operation: string }[]>("GET", "/api/proposals?status=pending").then((l) => setProposed(l.filter((p) => p.operation === "enter_census").length), () => undefined);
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
      {proposed > 0 && (
        <p className="notice">
          <IconRobot size={16} aria-hidden="true" /> {t("censusList.proposed", { count: proposed })}{" "}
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
          <select value={year} aria-label={t("censusList.year")} onChange={(e) => setYear(e.target.value)}>
            <option value="">{t("censusList.allYears")}</option>
            {data.years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
        {data.households.length === 0 && <p className="hint">{t(query || year ? "censusList.notFound" : "censusList.empty")}</p>}
        <ul className="plain-list census-list">
          {data.households.map((h) => (
            <li key={h.key}>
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
              {open === h.key && <HouseholdView householdKey={h.key} onOpenPerson={onOpenPerson} />}
            </li>
          ))}
        </ul>
        {data.total > data.households.length && <p className="hint">{t("censusList.more", { shown: data.households.length, total: data.total })}</p>}
      </section>
    </div>
  );
}
