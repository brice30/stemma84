/**
 * Le même foyer au recensement d'avant : l'application propose ceux qui ont des gens
 * en commun ou la même adresse, avec leurs raisons. L'utilisateur choisit, en cherche
 * un autre, ou répond qu'il n'y en a pas ; sans réponse, il n'y a pas de comparaison.
 */
import { useEffect, useState } from "react";
import { IconSearch } from "@tabler/icons-react";
import { api } from "../api.ts";
import { t } from "../i18n.ts";
import { whereText } from "./HouseholdView.tsx";

export interface PreviousOption {
  key: string;
  year: number;
  place: string | null;
  placeDetail: string | null;
  members: string[];
  shared?: string[];
  sameAddress?: boolean;
  /** Combien y sont par leur fiche. */
  sharedRecords?: number;
}
export const NO_PREVIOUS = "none";

export function PreviousHousehold({ options, value, year, onChange }: { options: PreviousOption[]; value: string; year: number | null; onChange: (key: string) => void }) {
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<PreviousOption[] | null>(null);
  /** Un foyer trouvé par la recherche reste affiché une fois choisi. */
  const [picked, setPicked] = useState<PreviousOption | null>(null);
  useEffect(() => {
    if (!searching || !query.trim()) return setFound(null);
    let current = true;
    const timer = setTimeout(() => {
      api<{ households: PreviousOption[] }>("GET", `/api/census?q=${encodeURIComponent(query)}`).then(
        (r) => current && setFound(r.households.filter((h) => year === null || h.year < year).slice(0, 12)),
        () => current && setFound([]),
      );
    }, 350);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query, searching, year]);
  const shown = [...(picked && picked.key === value && !options.some((o) => o.key === picked.key) ? [picked] : []), ...options];
  // Un brouillon peut avoir retenu un foyer que la recherche ne propose plus.
  const lost = value !== "" && value !== NO_PREVIOUS && !shown.some((o) => o.key === value);
  const line = (o: PreviousOption) => (
    <label key={o.key} className="act-option">
      <input type="radio" name="previous-household" checked={value === o.key} onChange={() => (setPicked(o), onChange(o.key))} />
      <span>
        <strong>{o.year}</strong>
        {whereText(o) && ` — ${whereText(o)}`}
        <span className="hint"> · {o.members.join(", ")}</span>
        <span className="act-reasons">
          {o.shared && o.shared.length > 0 && <span className="chip">{t("census.shared", { names: o.shared.join(", ") })}</span>}
          {o.sameAddress && <span className="chip">{t("census.sameAddress")}</span>}
        </span>
      </span>
    </label>
  );
  return (
    <fieldset className="act-choice">
      <legend>{t("census.previous")}</legend>
      <p className="hint">{t(shown.length ? "census.previousHint" : "census.previousNone")}</p>
      {shown.map(line)}
      {lost && (
        <label className="act-option">
          <input type="radio" name="previous-household" checked readOnly />
          <span>{t("census.previousKept")}</span>
        </label>
      )}
      <label className="act-option">
        <input type="radio" name="previous-household" checked={value === NO_PREVIOUS} onChange={() => onChange(NO_PREVIOUS)} />
        <span>{t("census.noPrevious")}</span>
      </label>
      <button type="button" className="link" onClick={() => setSearching((v) => !v)} aria-expanded={searching}>
        <IconSearch size={14} /> {t("census.searchPrevious")}
      </button>
      {searching && (
        <>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("census.searchExample")} aria-label={t("census.searchPrevious")} />
          {found && (found.length ? found.filter((o) => !shown.some((x) => x.key === o.key)).map(line) : <p className="hint">{t("census.notFound")}</p>)}
        </>
      )}
    </fieldset>
  );
}
