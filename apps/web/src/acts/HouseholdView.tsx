/**
 * Un foyer recensé : ses membres, et ce qui a changé depuis le recensement précédent.
 * Une arrivée ou un départ n'a une explication que si l'arbre en donne une.
 * On peut le modifier, dans l'écran qui sert à vérifier ceux de l'IA (ActEntryScreen.tsx).
 * On peut supprimer un foyer saisi d'un bloc (DeleteHousehold.tsx), pas un recensement
 * saisi fiche par fiche, qui n'est fait que des événements des fiches.
 */
import { useEffect, useState } from "react";
import { IconArrowRight, IconEqual, IconLogin2, IconLogout2, IconPencil } from "@tabler/icons-react";
import { api } from "../api.ts";
import { ageText, dateText, errorText, t, type TextKey } from "../i18n.ts";
import { openHousehold } from "./opener.ts";
import { DeleteHouseholdButton, useHouseholdUndo } from "./DeleteHousehold.tsx";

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
  householdId: string | null;
  sourceId: string | null;
  editable?: boolean;
  otherOfPage?: boolean;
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
export function HouseholdView({
  eventId,
  householdKey,
  onOpenPerson,
  canDelete = false,
  onDeleted,
  onEdit,
}: {
  eventId?: string;
  householdKey?: string;
  onOpenPerson?: (id: string) => void;
  canDelete?: boolean;
  /** Le foyer quitte l'écran : à l'appelant de le dire et de proposer l'annulation. Sans lui, c'est fait ici. */
  onDeleted?: (revisionId: string) => void;
  /** On quitte l'écran pour modifier ce foyer. */
  onEdit?: () => void;
}) {
  const key = householdKey ?? `e:${eventId}`;
  const [data, setData] = useState<HouseholdData | null>(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const undo = useHouseholdUndo(() => setVersion((v) => v + 1));
  useEffect(() => {
    let current = true;
    setError("");
    api<HouseholdData>("GET", `/api/census/household?key=${encodeURIComponent(key)}`).then(
      (h) => current && setData(h),
      (e: { code?: string }) => current && setError(e.code === "not_found" ? t("census.noHousehold") : errorText(e)),
    );
    return () => {
      current = false;
    };
  }, [key, version]);
  if (error)
    return (
      <>
        {undo.view}
        <p className="hint">{error}</p>
      </>
    );
  if (!data) return <p className="hint">{t("common.loading")}</p>;
  return (
    <div className="household-view">
      {undo.view}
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
      {canDelete && data.editable && openHousehold() && (
        <button type="button" className="secondary household-edit" onClick={() => (onEdit?.(), openHousehold()!({ key: data.key, sourceId: data.sourceId, other: data.otherOfPage === true }))}>
          <IconPencil size={16} /> {t(data.householdId ? "census.edit.button" : "census.edit.complete")}
        </button>
      )}
      {canDelete && data.householdId && (
        <DeleteHouseholdButton
          key={data.householdId}
          id={data.householdId}
          onDeleted={(revisionId) => {
            if (onDeleted) return onDeleted(revisionId);
            undo.deleted(revisionId);
            setVersion((v) => v + 1);
          }}
        />
      )}
    </div>
  );
}
