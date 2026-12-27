/**
 * Dans la fiche, sur une union : « Apparentés, 6e degré » quand les conjoints ont
 * un ancêtre commun, « Croisement » quand ils sont tous deux parents de l'individu
 * principal sans l'être entre eux. Un clic ouvre le détail : les deux lignées
 * jusqu'aux ancêtres communs, pour chaque lien, ou le lien de chacun.
 */
import { useEffect, useState } from "react";
import { IconArrowsCross, IconArrowsJoin2, IconChevronDown, IconChevronRight } from "@tabler/icons-react";
import { api } from "../api.ts";
import { errorText, t } from "../i18n.ts";
import { coupleKinshipName, rootKinshipName } from "../tree/kinshipName.ts";
import { KinDiagram } from "./KinDiagram.tsx";
import type { Marks } from "./marks.ts";

export interface Brief {
  id: string;
  given: string;
  surname: string;
  sex: string;
  years: string;
}
export interface CoupleLink {
  up: number;
  down: number;
  half: boolean;
  ancestors: string[];
  pathA: string[];
  pathB: string[];
  civil: number;
  canonical: number;
  canonicalOther: number | null;
}
export interface Couple {
  familyId: string;
  a: string;
  b: string;
  seniorSex: string;
  up: number;
  down: number;
  half: boolean;
  civil: number;
  canonical: number;
  canonicalOther: number | null;
  coefficient: number;
  coefficientText: string;
  year: number | null;
  place: string | null;
  links: CoupleLink[];
  truncated: boolean;
  children: number;
}
interface RootKin {
  up: number;
  down: number;
  half: boolean;
  branch: "father" | "mother" | "own";
  via: string | null;
  peer: string | null;
}
export interface Crossing {
  familyId: string;
  a: string;
  b: string;
  kinA: RootKin;
  kinB: RootKin;
  year: number | null;
  place: string | null;
}

export const briefName = (p: Brief | undefined) => (p ? [p.given, p.surname].filter(Boolean).join(" ") || t("people.unknownName") : "");
export const canonicalText = (c: { canonical: number; canonicalOther: number | null }) =>
  c.canonicalOther === null ? t("related.canonical", { n: c.canonical }) : t("related.canonicalMixed", { from: c.canonicalOther, to: c.canonical });
/** « cousine germaine de la grand-mère (branche maternelle) » */
export function rootKinText(k: RootKin, sex: string, people: Record<string, Brief>): string {
  const name = rootKinshipName(k.up, k.down, k.half, sex, k.peer ? (people[k.peer]?.sex ?? null) : null);
  return k.branch === "own" ? name : `${name} (${t(k.branch === "father" ? "related.fatherSide" : "related.motherSide")})`;
}

export function UnionKinship({ familyId, marks, onOpen }: { familyId: string; marks: Marks; onOpen: (id: string) => void }) {
  const civil = marks.couples[familyId];
  const crossing = civil === undefined && marks.crossings.has(familyId);
  const [open, setOpen] = useState(false);
  const Chevron = open ? IconChevronDown : IconChevronRight;
  if (civil === undefined && !crossing) return null;
  return (
    <>
      <button type="button" className={`kin-badge button ${crossing ? "crossing" : "related"}`} aria-expanded={open} onClick={() => setOpen(!open)} title={t(crossing ? "related.crossingHint" : "related.coupleHint")}>
        {crossing ? <IconArrowsCross size={13} aria-hidden="true" /> : <IconArrowsJoin2 size={13} aria-hidden="true" />}
        {crossing ? t("related.crossing") : t("related.badge", { n: civil! })}
        <Chevron size={13} aria-hidden="true" />
      </button>
      {open && (crossing ? <CrossingDetail familyId={familyId} onOpen={onOpen} /> : <CoupleDetail familyId={familyId} onOpen={onOpen} />)}
    </>
  );
}

export function CoupleDetail({ familyId, onOpen }: { familyId: string; onOpen: (id: string) => void }) {
  const [data, setData] = useState<{ couple: Couple; people: Record<string, Brief> } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<{ couple: Couple; people: Record<string, Brief> }>("GET", `/api/related/couples/${familyId}`).then(setData, (e) => setError(errorText(e)));
  }, [familyId]);
  if (error) return <p className="error">{error}</p>;
  if (!data) return <p className="hint">{t("common.loading")}</p>;
  const { couple: c, people } = data;
  return (
    <div className="kin-detail">
      <p>
        <strong>{coupleKinshipName(c.up, c.down, c.half, c.seniorSex)}</strong>
        <br />
        {t("related.civil", { n: c.civil })} · {canonicalText(c)}
        <br />
        <span title={t("related.coefficientHint")}>
          {t("related.coefficient", { value: c.coefficientText, percent: (c.coefficient * 100).toLocaleString(undefined, { maximumFractionDigits: 3 }) })}
        </span>
      </p>
      {c.links.map((l, i) => (
        <div key={i}>
          {c.links.length > 1 && <h4>{t("related.linkN", { n: i + 1, total: c.links.length, civil: l.civil })}</h4>}
          <KinDiagram ancestors={l.ancestors} paths={[l.pathA, l.pathB]} people={people} ends={[c.a, c.b]} onOpen={onOpen} />
        </div>
      ))}
      {c.truncated && <p className="hint">{t("related.truncated")}</p>}
    </div>
  );
}

function CrossingDetail({ familyId, onOpen }: { familyId: string; onOpen: (id: string) => void }) {
  const [data, setData] = useState<{ rootId: string; crossings: Crossing[]; people: Record<string, Brief> } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<{ rootId: string; crossings: Crossing[]; people: Record<string, Brief> }>("GET", "/api/related/crossings").then(setData, (e) => setError(errorText(e)));
  }, [familyId]);
  if (error) return <p className="error">{error}</p>;
  const c = data?.crossings.find((x) => x.familyId === familyId);
  if (!data || !c) return <p className="hint">{t("common.loading")}</p>;
  return (
    <div className="kin-detail">
      <p className="hint">{t("related.crossingIntro", { root: briefName(data.people[data.rootId]) })}</p>
      <ul className="plain-list">
        {([[c.a, c.kinA], [c.b, c.kinB]] as const).map(([id, kin]) => (
          <li key={id}>
            <button type="button" className="link" onClick={() => onOpen(id)}>
              {briefName(data.people[id])}
            </button>{" "}
            : {rootKinText(kin, data.people[id]!.sex, data.people)}
          </li>
        ))}
      </ul>
    </div>
  );
}
