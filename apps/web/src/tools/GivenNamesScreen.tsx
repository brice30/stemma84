/**
 * Outils → Prénoms : tous les prénoms de l'arbre, du plus rare au plus donné en
 * France depuis 1900 ou l'inverse, avec leur fête, leur nombre dans l'arbre et
 * les années de naissance de leurs porteurs. Pour les hommes ou les femmes
 * seulement, tous les chiffres sont ceux de ce sexe. Un prénom ouvre la liste
 * de ses porteurs.
 */
import { useEffect, useMemo, useState } from "react";
import { fold } from "@stemma84/core";
import { api } from "../api.ts";
import { errorText, localeTag, t } from "../i18n.ts";
import { Go } from "../dashboard/Go.tsx";
import { HelpButton } from "../help/HelpButton.tsx";
import type { ListQuery } from "../people/peopleLists.ts";

/** Ligne de /api/dashboard/given-names (persons/rare-names.ts). */
interface GivenNameLine {
  name: string;
  others: string[];
  persons: number;
  male: number;
  female: number;
  births: { all: number; male: number; female: number } | null;
  years: Record<"all" | "male" | "female", [first: number, last: number] | null>;
  feast: string | null;
  near: string | null;
}
type Sex = "all" | "M" | "F";
const COLUMNS = ["name", "births", "persons", "years", "feast"] as const;
type Column = (typeof COLUMNS)[number];
/** Recherche, sexe et tri choisis : retrouvés en revenant de la liste des porteurs d'un prénom. */
const kept: { query: string; sex: Sex; sort: { column: Column; up: boolean } } = { query: "", sex: "all", sort: { column: "births", up: true } };
/** Lignes dessinées ; les suivantes viennent à la demande. */
const PAGE = 200;

const nf = new Intl.NumberFormat(localeTag());
/** « 03-12 » → « 12 mars ». L'année 2000, bissextile, admet le 29 février. */
const feastText = (day: string) => new Date(`2000-${day}T12:00:00`).toLocaleDateString(localeTag(), { day: "numeric", month: "long" });

export function GivenNamesScreen({ onList }: { onList: (list: ListQuery) => void }) {
  const [lines, setLines] = useState<GivenNameLine[] | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState(kept.query);
  const [sex, setSex] = useState(kept.sex);
  const [sort, setSort] = useState(kept.sort);
  const [limit, setLimit] = useState(PAGE);
  useEffect(() => {
    api<GivenNameLine[]>("GET", "/api/dashboard/given-names").then(setLines, (e) => setError(errorText(e)));
  }, []);
  useEffect(() => {
    Object.assign(kept, { query, sex, sort });
  }, [query, sex, sort]);

  const personsOf = (l: GivenNameLine) => (sex === "M" ? l.male : sex === "F" ? l.female : l.persons);
  const birthsOf = (l: GivenNameLine) => l.births && (sex === "M" ? l.births.male : sex === "F" ? l.births.female : l.births.all);
  const yearsOf = (l: GivenNameLine) => (sex === "M" ? l.years.male : sex === "F" ? l.years.female : l.years.all);
  const shown = useMemo(() => {
    const wanted = fold(query.trim());
    /** Une valeur absente (fête ou années inconnues) reste en bas, dans les deux sens. */
    const value = (l: GivenNameLine): string | number | null =>
      ({ name: l.name, births: birthsOf(l) ?? personsOf(l), persons: personsOf(l), years: yearsOf(l)?.[0] ?? null, feast: l.feast })[sort.column];
    // Le serveur envoie déjà les prénoms du plus rare au plus donné : à égalité, cet ordre est gardé.
    return (lines ?? [])
      .filter((l) => personsOf(l) > 0 && (!wanted || [l.name, ...l.others].some((n) => fold(n).includes(wanted))))
      .sort((a, b) => {
        const [x, y] = [value(a), value(b)];
        if (x === null || y === null) return Number(x === null) - Number(y === null);
        return (sort.up ? 1 : -1) * (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), localeTag()));
      });
  }, [lines, query, sex, sort]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <p className="error">{error}</p>;
  if (!lines) return <p className="hint">{t("common.loading")}</p>;
  const kind = sex === "M" ? "maleGiven" : sex === "F" ? "femaleGiven" : "anyGiven";
  const hasCatalogue = lines.length === 0 || lines[0]!.births !== null;
  const columns = COLUMNS.filter((c) => c !== "births" || hasCatalogue);
  const rarity: Column = hasCatalogue ? "births" : "persons";
  return (
    <div className="stack given-page">
      <div className="page-head">
        <h1>
          {t("given.title")} <HelpButton topic="givenNames" />
        </h1>
      </div>
      <section className="card stack given-page">
        <p className="hint">{t("given.intro", { n: nf.format(shown.length) })}</p>
        {!hasCatalogue && <p className="hint">{t("given.noCatalogue")}</p>}
        <div className="given-toolbar">
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("given.search")} aria-label={t("given.search")} />
          <div className="segmented" role="group" aria-label={t("given.sex")}>
            {(["all", "M", "F"] as const).map((s) => (
              <button key={s} type="button" aria-pressed={sex === s} onClick={() => setSex(s)}>
                {t(`given.sex.${s}`)}
              </button>
            ))}
          </div>
          <div className="segmented" role="group" aria-label={t("given.order")}>
            {([true, false] as const).map((up) => (
              <button key={String(up)} type="button" aria-pressed={sort.column === rarity && sort.up === up} onClick={() => setSort({ column: rarity, up })}>
                {t(up ? "given.rareFirst" : "given.commonFirst")}
              </button>
            ))}
          </div>
        </div>
        {shown.length === 0 ? (
          <p className="hint">{t("given.none")}</p>
        ) : (
          <div className="table-scroll">
            <table className="table data-table given-table">
              <thead>
                <tr>
                  {columns.map((c) => (
                    <th key={c} scope="col" className={c === "births" || c === "persons" ? "num" : undefined} title={c === "feast" ? t("given.feastHint") : undefined} aria-sort={sort.column === c ? (sort.up ? "ascending" : "descending") : undefined}>
                      <button type="button" className="link" onClick={() => setSort({ column: c, up: sort.column === c ? !sort.up : true })}>
                        {t(`given.col.${c}`)} {sort.column === c && <span aria-hidden="true">{sort.up ? "▲" : "▼"}</span>}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.slice(0, limit).map((l) => {
                  const years = yearsOf(l);
                  return (
                    <tr key={l.name}>
                      <td>
                        <Go onClick={() => onList({ kind, value: l.name })}>{l.name}</Go>
                        {l.others.length > 0 && <div className="hint">{t("given.others", { names: l.others.join(", ") })}</div>}
                        {l.near && <div className="hint">{t("given.near", { name: l.near })}</div>}
                      </td>
                      {hasCatalogue && (
                        <td className="num">
                          {l.births?.all ? nf.format(birthsOf(l) ?? 0) : <span className="hint" title={t("given.absentHint")}>{t("given.absent")}</span>}
                        </td>
                      )}
                      <td className="num">{nf.format(personsOf(l))}</td>
                      <td>{years && (years[0] === years[1] ? years[0] : years.join("–"))}</td>
                      <td>{l.feast && feastText(l.feast)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {shown.length > limit && (
          <button type="button" onClick={() => setLimit(limit + PAGE)}>
            {t("given.more", { n: nf.format(shown.length - limit) })}
          </button>
        )}
      </section>
    </div>
  );
}
