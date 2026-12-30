/**
 * Un foyer recensé : ses membres, et ce qui a changé depuis le recensement précédent.
 * Une arrivée ou un départ n'a une explication que si l'arbre en donne une.
 */
import { useEffect, useState } from "react";
import { IconArrowRight, IconEqual, IconLogin2, IconLogout2 } from "@tabler/icons-react";
import { api } from "../api.ts";
import { ageText, dateText, errorText, t, type TextKey } from "../i18n.ts";

interface Fact {
  code: string;
  date: string;
  place?: string | null;
}
interface Moved {
  name: string;
  personId: string | null;
  age: string | null;
  relation: string | null;
  facts: Fact[];
}
export interface Comparison {
  previous: { key: string; date: string; place: string | null; placeDetail: string | null };
  present: { name: string; personId: string | null; before: string | null; now: string | null }[];
  arrivals: Moved[];
  departures: Moved[];
  hidden: boolean;
}
interface HouseholdData {
  key: string;
  date: string;
  place: string | null;
  placeDetail: string | null;
  notes: string | null;
  members: { personId: string | null; given: string | null; surname: string | null; age: string | null; birthYear: number | null; occupation: string | null; relation: string | null }[];
  hidden: number;
  comparison: Comparison | null;
}

export const whereText = (h: { place: string | null; placeDetail: string | null }) => [h.placeDetail, h.place].filter(Boolean).join(", ");
const factText = (f: Fact) => t(`census.fact.${f.code}` as TextKey, { date: dateText(f.date, false) ?? f.date, place: f.place ? ` (${f.place})` : "" });

type Open = ((id: string) => void) | undefined;
const Name = ({ name, personId, onOpen }: { name: string; personId: string | null; onOpen: Open }) =>
  personId && onOpen ? (
    <button type="button" className="link" onClick={() => onOpen(personId)}>
      {name}
    </button>
  ) : (
    <strong>{name}</strong>
  );

export function ComparisonView({ comparison: c, onOpenPerson }: { comparison: Comparison; onOpenPerson?: (id: string) => void }) {
  const list = (people: Moved[], key: "arrivals" | "departures") => (
    <div className={`household-${key}`}>
      <h4>
        {key === "arrivals" ? <IconLogin2 size={16} aria-hidden="true" /> : <IconLogout2 size={16} aria-hidden="true" />} {t(`census.${key}`, { count: people.length })}
      </h4>
      {people.length === 0 ? (
        <p className="hint">{t("census.nobody")}</p>
      ) : (
        <ul>
          {people.map((p, i) => (
            <li key={i}>
              <Name name={p.name} personId={p.personId} onOpen={onOpenPerson} />
              {[p.relation, p.age && ageText(p.age)].filter(Boolean).map((x) => `, ${x}`)}
              <span className="hint"> — {p.facts.length ? p.facts.map(factText).join(" ; ") : t("census.noFact")}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
  return (
    <div className="household-comparison">
      <p>{t("census.since", { date: dateText(c.previous.date) ?? c.previous.date, place: whereText(c.previous) || t("census.noAddress") })}</p>
      {c.hidden && <p className="notice warn">{t("census.incomplete")}</p>}
      <div className="household-moves">
        {list(c.arrivals, "arrivals")}
        {list(c.departures, "departures")}
        <div>
          <h4>
            <IconEqual size={16} aria-hidden="true" /> {t("census.present", { count: c.present.length })}
          </h4>
          {c.present.length === 0 ? (
            <p className="hint">{t("census.nobody")}</p>
          ) : (
            <ul>
              {c.present.map((p, i) => (
                <li key={i}>
                  <Name name={p.name} personId={p.personId} onOpen={onOpenPerson} />
                  {p.before && p.now && (
                    <span className="hint">
                      {" "}
                      {ageText(p.before)} <IconArrowRight size={12} aria-label="→" /> {ageText(p.now)}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

/** Le foyer d'un événement « Recensement » (depuis une fiche), ou celui de cette clé (écran Recensements). */
export function HouseholdView({ eventId, householdKey, onOpenPerson }: { eventId?: string; householdKey?: string; onOpenPerson?: (id: string) => void }) {
  const key = householdKey ?? `e:${eventId}`;
  const [data, setData] = useState<HouseholdData | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let current = true;
    api<HouseholdData>("GET", `/api/census/household?key=${encodeURIComponent(key)}`).then(
      (h) => current && setData(h),
      (e: { code?: string }) => current && setError(e.code === "not_found" ? t("census.noHousehold") : errorText(e)),
    );
    return () => {
      current = false;
    };
  }, [key]);
  if (error) return <p className="hint">{error}</p>;
  if (!data) return <p className="hint">{t("common.loading")}</p>;
  return (
    <div className="household-view">
      <ul>
        {data.members.map((m, i) => (
          <li key={i}>
            <Name name={[m.given, m.surname].filter(Boolean).join(" ") || "?"} personId={m.personId} onOpen={onOpenPerson} />
            {[m.relation, m.age ? ageText(m.age) : m.birthYear ? t("census.bornIn", { year: m.birthYear }) : "", m.occupation].filter(Boolean).map((x) => `, ${x}`)}
          </li>
        ))}
      </ul>
      {data.hidden > 0 && <p className="hint">{t("census.hiddenLines", { count: data.hidden })}</p>}
      {data.notes && <p className="pre hint">{data.notes}</p>}
      {data.comparison && <ComparisonView comparison={data.comparison} onOpenPerson={onOpenPerson} />}
    </div>
  );
}
