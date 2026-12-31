/**
 * Le ménage, une ligne par personne dans l'ordre de la liste. Sous chaque nom, les
 * fiches ressemblantes et ce que deviendra la ligne : la fiche choisie, une nouvelle
 * fiche, ou le nom seul. Rien n'est relié sans un clic.
 */
import { useState } from "react";
import { IconAlertTriangle, IconPlus, IconSearch, IconTrash, IconUserCheck, IconUserPlus } from "@tabler/icons-react";
import { t } from "../i18n.ts";
import { Field } from "../people/editing.tsx";
import { fullName, PersonPicker } from "../research/PersonPicker.tsx";
import { CandidateLine, type Candidate } from "./PersonCard.tsx";
import { CandidateKin, HouseholdTree, lineId } from "./HouseholdTree.tsx";
import { usedRecords, type CloseKin } from "./householdTree.ts";
import { isNamed, kindOf, makesRecord, sexOfMember, type MemberForm } from "./household.ts";

/** Liens courants, proposés à la frappe. Le texte reste libre. */
const RELATIONS = ["spouse", "son", "daughter", "father", "mother", "fatherInLaw", "motherInLaw", "sonInLaw", "daughterInLaw", "brother", "sister", "nephew", "niece", "grandson", "granddaughter", "servant", "worker", "lodger"] as const;

function MemberRow({ member: m, index, candidates, kin, inList, dismissed, onDismiss, onChange, onRemove }: { member: MemberForm; index: number; candidates: Candidate[]; kin: CloseKin; /** Fiches que désignent les autres lignes. */ inList: ReadonlySet<string>; dismissed: boolean; onDismiss: () => void; onChange: (patch: Partial<MemberForm>) => void; onRemove?: () => void }) {
  const [searching, setSearching] = useState(false);
  const named = isNamed(m);
  const record = makesRecord(m, index);
  const pick = (c: { id: string; given: string; surname: string; sex: string }) => {
    onChange({ personId: c.id, personName: fullName(c), ...(m.given.trim() || m.surname.trim() ? {} : { given: c.given, surname: c.surname }), ...(sexOfMember(m) === "U" ? { sex: c.sex } : {}) });
    setSearching(false);
  };
  return (
    <li id={lineId(m.key)} tabIndex={-1} className={`act-person household-line${index === 0 ? " subject" : ""}`}>
      <header>
        <h3>{index === 0 ? t("census.head") : t("census.line", { n: index + 1 })}</h3>
        {onRemove && (
          <button type="button" className="icon-button" onClick={onRemove} title={t("census.removeLine")} aria-label={t("census.removeLine")}>
            <IconTrash size={16} />
          </button>
        )}
      </header>
      {m.doubt && (
        <p className="household-doubt">
          <IconAlertTriangle size={15} aria-hidden="true" /> {t("census.doubt", { text: m.doubt })}
        </p>
      )}
      <div className="household-fields">
        <Field label={t("edit.surname")}>
          <input value={m.surname} onChange={(e) => onChange({ surname: e.target.value })} autoComplete="off" />
        </Field>
        <Field label={t("edit.given")}>
          <input value={m.given} onChange={(e) => onChange({ given: e.target.value })} autoComplete="off" />
        </Field>
        <Field label={t("census.age")}>
          <input value={m.age} onChange={(e) => onChange({ age: e.target.value })} placeholder={t("census.ageExample")} autoComplete="off" />
        </Field>
        <Field label={t("actEntry.occupation")}>
          <input value={m.occupation} onChange={(e) => onChange({ occupation: e.target.value })} />
        </Field>
        {index > 0 && (
          <Field label={t("census.relation")}>
            <input value={m.relation} list="household-relations" onChange={(e) => onChange({ relation: e.target.value })} autoComplete="off" />
          </Field>
        )}
        <Field label={t("edit.sex")}>
          <select value={sexOfMember(m)} onChange={(e) => onChange({ sex: e.target.value })}>
            {(["M", "F", "U"] as const).map((s) => (
              <option key={s} value={s}>
                {t(`edit.sex.${s}`)}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {m.personId ? (
        <>
        <p className="act-match linked">
          <IconUserCheck size={16} aria-hidden="true" /> <span>{t("actEntry.linked", { name: m.personName })}</span>
          <button type="button" className="link" onClick={() => onChange({ personId: null, personName: "" })}>
            {t("actEntry.unlink")}
          </button>
        </p>
        <CandidateKin key={m.personId} id={m.personId} kin={kin} inList={inList} />
        </>
      ) : (
        named && (
          <div className="act-match">
            {candidates.length > 0 && !dismissed && (
              <>
                <p className="act-match-title">{t("actEntry.lookalikes", { count: candidates.length })}</p>
                <ul className="plain-list act-candidates">
                  {candidates.map((c, i) => (
                    <CandidateLine key={c.id} candidate={c} onPick={() => pick(c)}>
                      <CandidateKin id={c.id} kin={kin} inList={inList} open={i === 0} />
                    </CandidateLine>
                  ))}
                </ul>
              </>
            )}
            <p className="act-match-state">
              <span className="hint">
                {record && <IconUserPlus size={15} aria-hidden="true" />} {t(record ? "actEntry.newRecord" : "census.nameOnly")}
              </span>
              <button type="button" className="link" onClick={() => onChange({ record: !record })}>
                {t(record ? "census.keepName" : "census.makeRecord")}
              </button>
              {candidates.length > 0 && (
                <button type="button" className="link" onClick={onDismiss}>
                  {t(dismissed ? "actEntry.showLookalikes" : "actEntry.notThem")}
                </button>
              )}
              <button type="button" className="link" onClick={() => setSearching((v) => !v)} aria-expanded={searching}>
                <IconSearch size={14} /> {t("actEntry.search")}
              </button>
            </p>
            {searching && <PersonPicker value={null} onChange={(x) => x && pick(x)} />}
          </div>
        )
      )}
    </li>
  );
}

export function HouseholdTable({
  members,
  suggestions,
  kin,
  year,
  onChange,
  onAdd,
  onRemove,
}: {
  members: MemberForm[];
  suggestions: Record<string, Candidate[]>;
  kin: CloseKin;
  /** Année du recensement. */
  year: number | null;
  onChange: (key: string, patch: Partial<MemberForm>) => void;
  onAdd: () => void;
  onRemove: (key: string) => void;
}) {
  /** Lignes dont aucune fiche proposée n'est la bonne. */
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(new Set());
  const used = usedRecords(members, suggestions, dismissed);
  const inList = (key: string) => new Set([...used].filter(([k]) => k !== key).map(([, u]) => u.id));
  const dismiss = (key: string) =>
    setDismissed((s) => {
      const next = new Set(s);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const family = members.some((m, i) => i > 0 && kindOf(m, i) !== "other");
  return (
    <section className="household">
      <HouseholdTree members={members} used={used} kin={kin} year={year} />
      <p className="hint">{t("census.linesHint")}</p>
      <ol className="plain-list household-lines">
        {members.map((m, i) => (
          <MemberRow key={m.key} member={m} index={i} candidates={suggestions[m.key] ?? []} kin={kin} inList={inList(m.key)} dismissed={dismissed.has(m.key)} onDismiss={() => dismiss(m.key)} onChange={(patch) => onChange(m.key, patch)} onRemove={members.length > 1 ? () => onRemove(m.key) : undefined} />
        ))}
      </ol>
      <datalist id="household-relations">
        {RELATIONS.map((r) => (
          <option key={r} value={t(`census.relation.${r}`)} />
        ))}
      </datalist>
      <button type="button" className="add-button small" onClick={onAdd}>
        <IconPlus size={14} /> {t("census.addLine")}
      </button>
      {family && <p className="hint">{t("census.linksLater")}</p>}
    </section>
  );
}
