/**
 * Un foyer lu par l'IA, à comparer à l'image : une ligne courte pour chaque personne qui
 * concorde, et une question pour les autres, ouverte une à la fois. Le petit arbre
 * n'apparaît que sous la question ouverte ; ailleurs il reste replié.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { IconAlertTriangle, IconCheck, IconPencil, IconPlus, IconSearch, IconTrash, IconUserPlus } from "@tabler/icons-react";
import { t } from "../i18n.ts";
import { Field } from "../people/editing.tsx";
import { fullName, PersonPicker } from "../research/PersonPicker.tsx";
import { CandidateLine, type Candidate } from "./PersonCard.tsx";
import { CandidateKin, lineId } from "./HouseholdTree.tsx";
import { lifeText, usedRecords, type CloseKin } from "./householdTree.ts";
import { isNamed, kindOf, makesRecord, sexOfMember, type MemberForm } from "./household.ts";
import { bornAbout, chosenLinks, isAnswered, isChosen, isReopened, writtenLinks } from "./householdCheck.ts";
import { KinChoice, kinSummary } from "./KinChoice.tsx";

/** Ce que la réponse « créer sa fiche » accepte avec elle. */
export interface Accepted {
  links: Record<string, boolean>;
  births: Record<string, boolean>;
}
const NONE: ReadonlySet<string> = new Set();

const writtenName = (m: MemberForm) => [m.given.trim(), m.surname.trim().toUpperCase()].filter(Boolean).join(" ") || t("people.unknownName");

export function HouseholdCheck({
  members,
  suggestions,
  kin,
  date,
  accepted,
  ready,
  onChange,
  onAccept,
  onLinks,
  onAdd,
  onRemove,
  onHead,
}: {
  members: MemberForm[];
  suggestions: Record<string, Candidate[]>;
  kin: CloseKin;
  date: string;
  accepted: Accepted;
  /** Les fiches ressemblantes sont connues. */
  ready: boolean;
  onChange: (key: string, patch: Partial<MemberForm>) => void;
  onAccept: (key: string, accepted: Accepted) => void;
  /** Liens de parenté choisis ou retirés entre deux lignes. */
  onLinks: (patch: Record<string, boolean>) => void;
  onAdd: () => void;
  onRemove: (key: string) => void;
  /** Cette ligne est celle du chef de ménage. */
  onHead: (key: string) => void;
}) {
  /** La question choisie ; sinon, la première sans réponse. */
  const [asked, setAsked] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const list = useRef<HTMLOListElement>(null);
  const answered = (m: MemberForm, i: number) => isAnswered(m, i, suggestions[m.key] ?? []);
  const waiting = members.filter((m, i) => !answered(m, i));
  const open = ready ? (waiting.find((m) => m.key === asked) ?? waiting[0])?.key : undefined;
  const used = usedRecords(members, suggestions, NONE);
  const inList = (key: string) => new Set([...used].filter(([k]) => k !== key).map(([, u]) => u.id));

  // Les chiffres du clavier répondent à la question ouverte, dans l'ordre de ses boutons.
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && e.target.closest("input, textarea, select, [contenteditable]");
      if (typing || e.repeat || e.ctrlKey || e.metaKey || e.altKey || !/^[1-9]$/.test(e.key)) return;
      const button = list.current?.querySelectorAll<HTMLButtonElement>(".check-question.open .act-candidates li > button, .check-question.open [data-answer]")[Number(e.key) - 1];
      if (!button) return;
      e.preventDefault();
      button.click();
    };
    document.addEventListener("keydown", press);
    return () => document.removeEventListener("keydown", press);
  }, []);

  const reset = (m: MemberForm) => {
    onAccept(m.key, { links: {}, births: {} });
    onChange(m.key, { personId: null, personName: "", record: null, checked: false, auto: false });
    setAsked(m.key);
    setEditing(null);
  };

  const row = (m: MemberForm, i: number): ReactNode => {
    const written = [i === 0 ? t("census.check.head") : m.relation.trim(), m.age.trim(), m.occupation.trim()].filter(Boolean).join(" · ");
    const person = m.personId ? kin.people[m.personId] : undefined;
    const links = writtenLinks(members, m).filter((l) => accepted.links[l.id] && !isChosen(l.id));
    const chosen = kinSummary(chosenLinks(members, m, accepted.links));
    const about = m.personId
      ? t("census.check.record", { name: [person ? `${person.given} ${person.surname.toUpperCase()}`.trim() : m.personName, person && lifeText(person) && `(${lifeText(person)})`].filter(Boolean).join(" ") })
      : makesRecord(m, i)
        ? [t("census.check.willCreate"), accepted.births[m.key] && t("census.check.bornAbout", { year: bornAbout(m, date) ?? "" }), links.length > 0 && kinText(members, i, links.map((l) => l.of))].filter(Boolean).join(", ")
        : t("census.check.nameOnly");
    return (
      <div className="check-line">
        <IconCheck size={20} className="check-ok" aria-label={t("census.check.ok")} />
        <span className="check-text">
          <span>
            <strong>{writtenName(m)}</strong>
            {written && ` · ${written}`}
          </span>
          <span className="hint">{[about, chosen].filter(Boolean).join(" · ")}</span>
        </span>
        <button type="button" className="icon-button" aria-expanded={editing === m.key} onClick={() => setEditing(editing === m.key ? null : m.key)} title={t("census.check.edit")} aria-label={`${t("census.check.edit")} : ${writtenName(m)}`}>
          <IconPencil size={16} />
        </button>
      </div>
    );
  };

  return (
    <section className="household">
      <p className="check-count" role="status">
        {ready ? [members.length > waiting.length && t("census.check.agree", { count: members.length - waiting.length }), waiting.length > 0 && t("census.check.questions", { count: waiting.length })].filter(Boolean).join(" · ") : t("actEntry.checking")}
      </p>
      <ol className="plain-list check-lines" ref={list}>
        {members.map((m, i) => (
          <li key={m.key} id={lineId(m.key)} tabIndex={-1}>
            {answered(m, i) ? (
              row(m, i)
            ) : m.key === open ? (
              <Question key={m.key} member={m} index={i} members={members} candidates={suggestions[m.key] ?? []} kin={kin} inList={inList(m.key)} date={date} editing={editing === m.key} onEdit={() => setEditing(editing === m.key ? null : m.key)} onChange={(patch) => onChange(m.key, patch)} onAccept={(a) => onAccept(m.key, a)} />
            ) : (
              <button type="button" className="check-question closed" disabled={!ready} onClick={() => setAsked(m.key)}>
                <span className="check-mark" aria-hidden="true">
                  ?
                </span>
                <span>
                  <strong>{writtenName(m)}</strong>
                  {[i === 0 ? t("census.check.head") : m.relation.trim(), m.age.trim()].filter(Boolean).map((x) => ` · ${x}`)}
                </span>
              </button>
            )}
            {editing === m.key && (
              <div className="check-edit">
                <LineFields member={m} index={i} onChange={(patch) => onChange(m.key, patch)} />
                {m.personId && <CandidateKin id={m.personId} kin={kin} inList={inList(m.key)} />}
                <KinChoice member={m} members={members} links={accepted.links} kin={kin} onLinks={onLinks} />
                <p className="act-match-state">
                  {answered(m, i) && (
                    <button type="button" className="link" onClick={() => reset(m)}>
                      {t(m.personId ? "census.check.another" : makesRecord(m, i) ? "census.check.change" : "census.check.choose")}
                    </button>
                  )}
                  {i > 0 && (
                    <button type="button" className="link" onClick={() => onHead(m.key)}>
                      {t("census.check.makeHead")}
                    </button>
                  )}
                  {members.length > 1 && (
                    <button type="button" className="link" onClick={() => onRemove(m.key)}>
                      <IconTrash size={14} /> {t("census.removeLine")}
                    </button>
                  )}
                </p>
              </div>
            )}
          </li>
        ))}
      </ol>
      <button type="button" className="link check-add" onClick={onAdd}>
        <IconPlus size={14} /> {t("census.addLine")}
      </button>
    </section>
  );
}

/** « enfant de Joseph et Rose », « époux ou épouse de Joseph ». */
const kinText = (members: MemberForm[], i: number, of: MemberForm[]) => t(kindOf(members[i]!, i) === "child" ? "census.check.childOf" : "census.check.spouseOf", { names: of.map((x) => x.given.trim() || x.personName).join(t("common.and")) });

function Question({ member: m, index: i, members, candidates, kin, inList, date, editing, onEdit, onChange, onAccept }: { member: MemberForm; index: number; members: MemberForm[]; candidates: Candidate[]; kin: CloseKin; inList: ReadonlySet<string>; date: string; editing: boolean; onEdit: () => void; onChange: (patch: Partial<MemberForm>) => void; onAccept: (accepted: Accepted) => void }) {
  const [all, setAll] = useState(false);
  // On a demandé à choisir une fiche : la recherche est déjà là.
  const [searching, setSearching] = useState(isReopened(m));
  const family = kindOf(m, i) !== "other";
  const links = writtenLinks(members, m);
  const born = bornAbout(m, date);
  const shown = all ? candidates : candidates.slice(0, 1);
  const pick = (c: { id: string; given: string; surname: string; sex: string }) => onChange({ personId: c.id, personName: fullName(c), checked: true, auto: false, ...(sexOfMember(m) === "U" ? { sex: c.sex } : {}) });
  const create = (withLinks: boolean) => {
    onAccept({ links: Object.fromEntries(links.map((l) => [l.id, withLinks])), births: born ? { [m.key]: true } : {} });
    onChange({ record: true, checked: true });
  };
  const nameOnly = () => onChange({ record: false, checked: true });
  const facts = (withLinks: boolean) => [born && t("census.check.bornAbout", { year: born }), withLinks && links.length > 0 && kinText(members, i, links.map((l) => l.of))].filter(Boolean).join(", ");
  const createLabel = (withLinks: boolean) => [t("census.check.create"), facts(withLinks)].filter(Boolean).join(" : ");
  return (
    <div className="check-question open">
      <div className="check-line">
        <span className="check-mark" aria-hidden="true">
          ?
        </span>
        <span className="check-text">
          <span>
            <strong>{writtenName(m)}</strong>
            {[i === 0 ? t("census.check.head") : m.relation.trim(), m.age.trim(), m.occupation.trim()].filter(Boolean).map((x) => ` · ${x}`)}
          </span>
          <span>{t(candidates.length ? "census.check.isIt" : !isNamed(m) ? "census.check.noName" : family ? "census.check.noRecord" : "census.check.written")}</span>
        </span>
        <button type="button" className="icon-button" aria-expanded={editing} onClick={onEdit} title={t("census.check.edit")} aria-label={`${t("census.check.edit")} : ${writtenName(m)}`}>
          <IconPencil size={16} />
        </button>
      </div>
      {m.doubt && (
        <p className="check-doubt">
          <IconAlertTriangle size={15} aria-hidden="true" /> {t("census.doubt", { text: m.doubt })}
        </p>
      )}
      {candidates.length > 0 && (
        <ul className="plain-list act-candidates">
          {shown.map((c, n) => (
            <CandidateLine key={c.id} candidate={c} onPick={() => pick(c)}>
              <CandidateKin id={c.id} kin={kin} inList={inList} open={n === 0} />
            </CandidateLine>
          ))}
        </ul>
      )}
      {candidates.length > 1 && !all && (
        <button type="button" className="link" onClick={() => setAll(true)}>
          {t("census.check.others", { count: candidates.length - 1 })}
        </button>
      )}
      {isNamed(m) && (
        <div className="check-answers">
          {!family && (
            <button type="button" data-answer className={candidates.length ? "secondary" : "primary"} onClick={nameOnly}>
              {t("census.check.keepName")}
            </button>
          )}
          <button type="button" data-answer className={candidates.length || !family ? "secondary" : "primary"} onClick={() => create(true)}>
            <IconUserPlus size={16} aria-hidden="true" /> {createLabel(true)}
          </button>
          {links.length > 0 && (
            <button type="button" data-answer className="secondary" onClick={() => create(false)}>
              {t("census.check.createAlone")}
            </button>
          )}
          {family && (
            <button type="button" data-answer className="secondary" onClick={nameOnly}>
              {t("census.check.keepName")}
            </button>
          )}
          <button type="button" className="link" onClick={() => setSearching((v) => !v)} aria-expanded={searching}>
            <IconSearch size={14} /> {t("actEntry.search")}
          </button>
        </div>
      )}
      {searching && <PersonPicker value={null} onChange={(x) => x && pick(x)} />}
    </div>
  );
}

/** Ce que dit la liste, à corriger. Une fiche cochée d'avance est revue quand le nom ou l'âge change. */
function LineFields({ member: m, index, onChange }: { member: MemberForm; index: number; onChange: (patch: Partial<MemberForm>) => void }) {
  const again = m.auto ? { personId: null, personName: "", auto: null } : {};
  return (
    <div className="household-fields">
      <Field label={t("edit.surname")}>
        <input value={m.surname} onChange={(e) => onChange({ surname: e.target.value, ...again })} autoComplete="off" />
      </Field>
      <Field label={t("edit.given")}>
        <input value={m.given} onChange={(e) => onChange({ given: e.target.value, ...again })} autoComplete="off" />
      </Field>
      <Field label={t("census.age")}>
        <input value={m.age} onChange={(e) => onChange({ age: e.target.value, ...again })} placeholder={t("census.ageExample")} autoComplete="off" />
      </Field>
      <Field label={t("actEntry.occupation")}>
        <input value={m.occupation} onChange={(e) => onChange({ occupation: e.target.value })} />
      </Field>
      {index > 0 && (
        <Field label={t("census.relation")}>
          <input value={m.relation} onChange={(e) => onChange({ relation: e.target.value, ...again })} autoComplete="off" />
        </Field>
      )}
      <Field label={t("edit.sex")}>
        <select value={sexOfMember(m)} onChange={(e) => onChange({ sex: e.target.value, ...again })}>
          {(["M", "F", "U"] as const).map((s) => (
            <option key={s} value={s}>
              {t(`edit.sex.${s}`)}
            </option>
          ))}
        </select>
      </Field>
    </div>
  );
}
