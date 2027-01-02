/**
 * Les liens de parenté d'une ligne du foyer : ceux choisis, à retirer au besoin, et de
 * quoi en ajouter un avec n'importe quelle autre ligne, même si la liste ne le dit pas.
 */
import { useState } from "react";
import { IconLink, IconX } from "@tabler/icons-react";
import { t } from "../i18n.ts";
import { Field } from "../people/editing.tsx";
import { chosenId, chosenLinks, hasRecord, partnerInList, type KinKind } from "./householdCheck.ts";
import type { MemberForm } from "./household.ts";
import type { CloseKin } from "./householdTree.ts";

const KINDS: KinKind[] = ["child", "spouse", "parent"];
/** « Pierre EXEMPLE (52 ans) » : l'âge distingue un père de son fils du même nom. */
export const lineName = (m: MemberForm): string => {
  const name = [m.given.trim(), m.surname.trim().toUpperCase()].filter(Boolean).join(" ") || m.personName || t("people.unknownName");
  return m.age.trim() ? `${name} (${m.age.trim()})` : name;
};
export const kinPhrase = (kind: KinKind, of: MemberForm[]): string => t(`census.kin.${kind}Of`, { names: of.map(lineName).join(t("common.and")) });
/** « enfant de Pierre et Marie, époux ou épouse de Louise ». */
export const kinSummary = (list: ReturnType<typeof chosenLinks>): string =>
  KINDS.map((k) => [k, list.filter((l) => l.kind === k).map((l) => l.of)] as const)
    .filter(([, of]) => of.length > 0)
    .map(([k, of]) => kinPhrase(k, of))
    .join(", ");

export function KinChoice({ member: m, members, links, kin, onLinks }: { member: MemberForm; members: MemberForm[]; links: Record<string, boolean>; kin: CloseKin; onLinks: (patch: Record<string, boolean>) => void }) {
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState<KinKind>("child");
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  if (!hasRecord(m, members.indexOf(m))) return <p className="hint">{t("census.kin.needsRecord")}</p>;

  const chosen = chosenLinks(members, m, links);
  const others = members.map((x, i) => ({ x, ok: hasRecord(x, i) })).filter((o) => o.x !== m);
  const pick = (key: string, as = kind) => {
    setFirst(key);
    const parent = members.find((x) => x.key === key);
    const other = as === "child" && parent ? partnerInList(members, parent, links, kin) : null;
    setSecond(other && other !== m ? other.key : "");
  };
  const close = () => {
    setAdding(false);
    setFirst("");
    setSecond("");
  };
  const add = () => {
    onLinks(Object.fromEntries([first, kind === "child" ? second : ""].filter(Boolean).map((key) => [chosenId(m.key, kind, key), true])));
    close();
  };
  const people = (not = "") =>
    others
      .filter(({ x }) => x.key !== not)
      .map(({ x, ok }) => (
        <option key={x.key} value={x.key} disabled={!ok}>
          {ok ? lineName(x) : t("census.kin.noRecord", { name: lineName(x) })}
        </option>
      ));
  return (
    <div className="kin-choice">
      {chosen.length > 0 && (
        <ul className="plain-list">
          {chosen.map((l) => (
            <li key={l.id}>
              <IconLink size={15} aria-hidden="true" /> {kinPhrase(l.kind, [l.of])}
              <button type="button" className="icon-button" onClick={() => onLinks({ [l.id]: false })} title={t("census.kin.remove")} aria-label={`${t("census.kin.remove")} : ${kinPhrase(l.kind, [l.of])}`}>
                <IconX size={15} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {!adding ? (
        <button type="button" className="secondary" onClick={() => setAdding(true)} disabled={!others.some((o) => o.ok)}>
          <IconLink size={16} aria-hidden="true" /> {t("census.kin.add")}
        </button>
      ) : (
        <fieldset>
          <legend>{t("census.kin.legend", { name: lineName(m) })}</legend>
          <div className="household-fields">
            <Field label={t("census.kin.kind")}>
              <select
                value={kind}
                autoFocus
                onChange={(e) => {
                  setKind(e.target.value as KinKind);
                  pick(first, e.target.value as KinKind);
                }}
              >
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {t(`census.kin.${k}`)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("census.kin.person")}>
              <select value={first} onChange={(e) => pick(e.target.value)}>
                <option value="">{t("census.kin.choose")}</option>
                {people()}
              </select>
            </Field>
            {kind === "child" && (
              <Field label={t("census.kin.second")}>
                <select value={second} onChange={(e) => setSecond(e.target.value)} disabled={!first}>
                  <option value="">{t("census.kin.nobody")}</option>
                  {people(first)}
                </select>
              </Field>
            )}
          </div>
          <p className="check-answers">
            <button type="button" className="primary" disabled={!first} onClick={add}>
              {t("census.kin.confirm")}
            </button>
            <button type="button" className="secondary" onClick={close}>
              {t("common.cancel")}
            </button>
          </p>
        </fieldset>
      )}
    </div>
  );
}
