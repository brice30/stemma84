/**
 * Tableau de bord : couples apparentés (liste triable), croisements entre les
 * branches de l'individu principal, et naissances multiples avec leurs statistiques.
 */
import { Fragment, useEffect, useMemo, useState } from "react";
import { api } from "../api.ts";
import { errorText, localeTag, t, type TextKey } from "../i18n.ts";
import { coupleKinshipName, multipleBirthName } from "../tree/kinshipName.ts";
import { Go } from "../dashboard/Go.tsx";
import { briefName, canonicalText, CoupleDetail, rootKinText, type Brief, type Couple, type Crossing } from "./UnionKinship.tsx";

const nf = new Intl.NumberFormat(localeTag());
export const percent = (value: number) => new Intl.NumberFormat(localeTag(), { style: "percent", maximumFractionDigits: 1 }).format(value);

/** `version` : change quand le tableau de bord est relu. */
function useGet<T>(url: string, version: unknown): { data: T | null; error: string } {
  const [state, setState] = useState<{ data: T | null; error: string }>({ data: null, error: "" });
  useEffect(() => {
    api<T>("GET", url).then(
      (data) => setState({ data, error: "" }),
      (e) => setState({ data: null, error: errorText(e) }),
    );
  }, [url, version]);
  return state;
}

function Name({ id, people, onOpen }: { id: string; people: Record<string, Brief>; onOpen: (id: string) => void }) {
  return (
    <button type="button" className="link" onClick={() => onOpen(id)}>
      {briefName(people[id])}
    </button>
  );
}

const SORTS = ["degree", "period", "place"] as const;
type Sort = (typeof SORTS)[number];

export function RelatedCouples({ version, onOpen }: { version: unknown; onOpen: (id: string) => void }) {
  const { data, error } = useGet<{ couples: Couple[]; people: Record<string, Brief> }>("/api/related/couples", version);
  const [sort, setSort] = useState<Sort>("degree");
  /** Couple dont les deux lignées sont dépliées. */
  const [detail, setDetail] = useState<string | null>(null);
  const couples = useMemo(() => {
    const byYear = (a: Couple, b: Couple) => (a.year ?? 9999) - (b.year ?? 9999);
    // Sans lieu connu : à la fin.
    const byPlace = (a: Couple, b: Couple) => Number(a.place === null) - Number(b.place === null) || (a.place ?? "").localeCompare(b.place ?? "", localeTag());
    return [...(data?.couples ?? [])].sort((a, b) => (sort === "degree" ? a.civil - b.civil || byYear(a, b) : sort === "period" ? byYear(a, b) || a.civil - b.civil : byPlace(a, b) || byYear(a, b)));
  }, [data, sort]);
  if (error) return <p className="error">{error}</p>;
  if (!data) return <p className="hint">{t("common.loading")}</p>;
  if (couples.length === 0) return <p className="hint">{t("related.noCouple")}</p>;
  return (
    <>
      <label className="people-filter">
        {t("related.sortBy")}
        <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          {SORTS.map((s) => (
            <option key={s} value={s}>
              {t(`related.sort.${s}`)}
            </option>
          ))}
        </select>
      </label>
      <ul className="plain-list dash-list dash-scroll">
        {couples.map((c) => (
          <li key={c.familyId}>
            <Name id={c.a} people={data.people} onOpen={onOpen} /> × <Name id={c.b} people={data.people} onOpen={onOpen} />{" "}
            <span className="hint">{[c.year, c.place].filter(Boolean).join(" · ")}</span>
            <br />
            <Go onClick={() => setDetail(detail === c.familyId ? null : c.familyId)} title={t("related.coupleHint")} expanded={detail === c.familyId}>
              {coupleKinshipName(c.up, c.down, c.half, c.seniorSex)}
            </Go>{" "}
            · {t("related.civil", { n: c.civil })} · {canonicalText(c)}
            <br />
            <span className="hint">
              {t("related.commonAncestors")} : {[...new Set(c.links.flatMap((l) => l.ancestors))].slice(0, 6).map((id) => briefName(data.people[id])).join(", ")} · {t("related.coefficientShort", { value: c.coefficientText })}
              {c.links.length > 1 && ` · ${t("related.links", { n: c.links.length })}`}
            </span>
            {detail === c.familyId && <CoupleDetail familyId={c.familyId} onOpen={onOpen} />}
          </li>
        ))}
      </ul>
    </>
  );
}

export function Crossings({ version, onOpen }: { version: unknown; onOpen: (id: string) => void }) {
  const { data, error } = useGet<{ crossings: Crossing[]; people: Record<string, Brief> }>("/api/related/crossings", version);
  if (error) return <p className="error">{error}</p>;
  if (!data) return <p className="hint">{t("common.loading")}</p>;
  if (data.crossings.length === 0) return <p className="hint">{t("related.noCrossing")}</p>;
  return (
    <ul className="plain-list dash-list dash-scroll">
      {data.crossings.map((c) => (
        <li key={c.familyId}>
          <Name id={c.a} people={data.people} onOpen={onOpen} /> × <Name id={c.b} people={data.people} onOpen={onOpen} />{" "}
          <span className="hint">{[c.year, c.place].filter(Boolean).join(" · ")}</span>
          <br />
          <span className="hint">
            {rootKinText(c.kinA, data.people[c.a]!.sex, data.people)} × {rootKinText(c.kinB, data.people[c.b]!.sex, data.people)}
          </span>
        </li>
      ))}
    </ul>
  );
}

interface Births {
  births: { key: string; members: string[]; status: "detected" | "confirmed" | "dismissed" }[];
  stats: {
    births: number;
    deliveries: number;
    share: number;
    sexes: Record<"boys" | "girls" | "mixed" | "unknown", number>;
    periods: { from: number | null; multiple: number; deliveries: number }[];
    branches: Record<"father" | "mother" | "own" | "other", number> | null;
    survival: { known: number; survived: number; children: number };
    families: { familyId: string; parents: string[]; count: number }[];
  };
  people: Record<string, Brief>;
}

/** `onList` : ouvre la liste des enfants concernés (kind « births » de people-lists.ts). */
export function MultipleBirths({ version, onOpen, onList }: { version: unknown; onOpen: (id: string) => void; onList: (value: string) => void }) {
  const { data, error } = useGet<Births>("/api/related/births", version);
  if (error) return <p className="error">{error}</p>;
  if (!data) return <p className="hint">{t("common.loading")}</p>;
  const { stats: s, people } = data;
  const shown = data.births.filter((b) => b.status !== "dismissed");
  if (shown.length === 0) return <p className="hint">{t("related.noBirth")}</p>;
  const counts = <K extends string>(values: Record<K, number>, prefix: string) =>
    (Object.entries(values) as [K, number][])
      .filter(([, n]) => n > 0)
      .map(([k, n], i) => (
        <Fragment key={k}>
          {i > 0 && " · "}
          <Go onClick={() => onList(k)}>
            {t(`${prefix}.${k}` as TextKey)} {nf.format(n)}
          </Go>
        </Fragment>
      ));
  return (
    <>
      <dl className="birth-stats">
        <dt>{t("related.birthCount")}</dt>
        <dd>
          <Go onClick={() => onList("all")}>{t("related.birthShare", { n: nf.format(s.births), total: nf.format(s.deliveries), share: percent(s.share) })}</Go>
        </dd>
        <dt>{t("related.sexes")}</dt>
        <dd>{counts(s.sexes, "related.sexes")}</dd>
        {s.branches && (
          <>
            <dt>{t("related.branches")}</dt>
            <dd>{counts(s.branches, "related.branch")}</dd>
          </>
        )}
        <dt>{t("related.survival")}</dt>
        <dd>{s.survival.known > 0 ? t("related.survivalOf", { n: s.survival.survived, known: s.survival.known, share: percent(s.survival.survived / s.survival.known) }) : t("related.survivalUnknown")}</dd>
        <dt>{t("related.families")}</dt>
        <dd>
          {s.families.length === 0 ? (
            t("related.familiesNone")
          ) : (
            <Go onClick={() => onList("repeated")}>{s.families.map((f) => `${f.parents.map((id) => briefName(people[id])).join(" × ")} (${f.count})`).join(", ")}</Go>
          )}
        </dd>
      </dl>
      <details className="chart-table">
        <summary>{t("related.byPeriod")}</summary>
        <table className="table dash-table">
          <thead>
            <tr>
              <th scope="col">{t("dashboard.period")}</th>
              <th scope="col" className="num">{t("related.birthCount")}</th>
              <th scope="col" className="num">{t("related.deliveries")}</th>
              <th scope="col" className="num">{t("related.share")}</th>
            </tr>
          </thead>
          <tbody>
            {s.periods.map((p) => (
              <tr key={p.from ?? "?"}>
                <td>{p.from === null ? t("related.noDate") : `${p.from}–${p.from + 49}`}</td>
                <td className="num">{p.multiple > 0 ? <Go onClick={() => onList(p.from === null ? "undated" : String(p.from))}>{nf.format(p.multiple)}</Go> : 0}</td>
                <td className="num">{nf.format(p.deliveries)}</td>
                <td className="num">{percent(p.multiple / p.deliveries)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      <ul className="plain-list dash-list dash-scroll">
        {shown.map((b) => (
          <li key={b.key}>
            {b.members.map((id, i) => (
              <span key={id}>
                {i > 0 && ", "}
                <Name id={id} people={people} onOpen={onOpen} />
              </span>
            ))}{" "}
            <span className="hint">
              {[people[b.members[0]!]!.years.slice(0, 4), multipleBirthName(b.members.map((id) => people[id]!.sex)), t(`related.status.${b.status}`)].filter(Boolean).join(" · ")}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
