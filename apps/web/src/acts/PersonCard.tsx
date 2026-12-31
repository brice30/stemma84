/**
 * Une personne de l'acte : ce que l'acte dit d'elle, et la fiche de l'arbre qui lui
 * correspond. Les fiches ressemblantes sont proposées avec leurs raisons ; rien
 * n'est relié sans un clic. Sans fiche choisie, une personne principale aura une
 * nouvelle fiche ; un témoin est seulement cité par son nom.
 */
import { useId, useState, type ReactNode } from "react";
import { IconSearch, IconTrash, IconUserCheck, IconUserPlus } from "@tabler/icons-react";
import { t, type TextKey } from "../i18n.ts";
import { DateField, Field, PlaceField, SexButtons } from "../people/editing.tsx";
import { fullName, PersonPicker } from "../research/PersonPicker.tsx";
import { asksBirth, isSubject, OTHERS, type ActType, type PersonForm } from "./form.ts";

export interface Reason {
  code: string;
  year?: number;
  name?: string;
}
export interface Candidate {
  id: string;
  surname: string;
  given: string;
  sex: string;
  birthYear: number | null;
  deathYear: number | null;
  parents: string[];
  spouses: string[];
  score: number;
  reasons: Reason[];
}

const reasonText = (r: Reason) => t(`actEntry.reason.${r.code}` as TextKey, { year: r.year ?? "", name: r.name ?? "" });
const years = (c: Candidate) => (c.birthYear || c.deathYear ? ` (${c.birthYear ?? "?"} – ${c.deathYear ?? "?"})` : "");

/** Une fiche ressemblante : qui, et pourquoi elle est proposée. */
export function CandidateLine({ candidate: c, onPick, children }: { candidate: Candidate; onPick: () => void; /** Sous la fiche : sa famille proche. */ children?: ReactNode }) {
  return (
    <li>
      <span className="act-candidate-text">
        <strong>{fullName(c)}</strong>
        {years(c)}
        {c.parents.length > 0 && <span className="hint"> · {t("actEntry.childOf", { names: c.parents.join(t("common.and")) })}</span>}
        {c.spouses.length > 0 && <span className="hint"> · {t("actEntry.spouseOf", { names: c.spouses.join(", ") })}</span>}
        <span className="act-reasons">
          {c.reasons.map((r, i) => (
            <span key={i} className={`chip${r.code === "birth_far" ? " warn" : ""}`}>
              {reasonText(r)}
            </span>
          ))}
        </span>
      </span>
      <button type="button" className="secondary" onClick={onPick}>
        <IconUserCheck size={16} /> {t("actEntry.pick")}
      </button>
      {children}
    </li>
  );
}

export function PersonCard({
  person: p,
  type,
  title,
  candidates,
  principals,
  onChange,
  onRemove,
}: {
  person: PersonForm;
  type: ActType;
  title: string;
  candidates: Candidate[];
  /** Personnes principales nommées : un témoin peut être l'une d'elles. Null pour une personne principale. */
  principals: { key: string; label: string }[] | null;
  onChange: (patch: Partial<PersonForm>) => void;
  onRemove?: () => void;
}) {
  const other = principals !== null;
  const [searching, setSearching] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [more, setMore] = useState(() => Boolean(p.place || p.placeDetail || p.birthPlace));
  const heading = useId();
  const named = Boolean(p.given.trim() || p.surname.trim());
  /** La fiche choisie ; le nom déjà tapé reste celui de l'acte. */
  const pick = (c: { id: string; given: string; surname: string; sex: string }) => {
    onChange({ personId: c.id, personName: fullName(c), sameAs: "", ...(named ? {} : { given: c.given, surname: c.surname }), ...(p.sex === "U" ? { sex: c.sex } : {}) });
    setSearching(false);
  };
  const newborn = type === "BIRT" && p.key === "child";
  const child = type === "BAPM" && p.key === "child";
  const lives = !newborn && !child;
  const asksSex = !/(father|mother)$/i.test(p.role) && !["husband", "wife", "officiant"].includes(p.role);

  let match: ReactNode = null;
  if (p.personId)
    match = (
      <p className="act-match linked">
        <IconUserCheck size={16} aria-hidden="true" /> <span>{t("actEntry.linked", { name: p.personName })}</span>
        <button type="button" className="link" onClick={() => onChange({ personId: null, personName: "" })}>
          {t("actEntry.unlink")}
        </button>
      </p>
    );
  else
    match = (
      <div className="act-match">
        {named && candidates.length > 0 && !dismissed && (
          <>
            <p className="act-match-title">{t("actEntry.lookalikes", { count: candidates.length })}</p>
            <ul className="plain-list act-candidates">
              {candidates.map((c) => (
                <CandidateLine key={c.id} candidate={c} onPick={() => pick(c)} />
              ))}
            </ul>
          </>
        )}
        <p className="act-match-state">
          {named && (
            <span className="hint">
              <IconUserPlus size={15} aria-hidden="true" /> {t(other ? "actEntry.textOnly" : "actEntry.newRecord")}
            </span>
          )}
          {named && candidates.length > 0 && (
            <button type="button" className="link" onClick={() => setDismissed((v) => !v)}>
              {t(dismissed ? "actEntry.showLookalikes" : "actEntry.notThem")}
            </button>
          )}
          <button type="button" className="link" onClick={() => setSearching((v) => !v)} aria-expanded={searching}>
            <IconSearch size={14} /> {t("actEntry.search")}
          </button>
        </p>
        {searching && <PersonPicker value={null} onChange={(x) => x && pick(x)} />}
      </div>
    );

  return (
    <section className={`act-person${isSubject(p.key) ? " subject" : ""}`} aria-labelledby={heading}>
      <header>
        <h3 id={heading}>{title}</h3>
        {other && (
          <select value={p.role} onChange={(e) => onChange({ role: e.target.value })} aria-label={t("mention.role")}>
            {OTHERS[type].map((r) => (
              <option key={r} value={r}>
                {t(`participant.${r}` as TextKey)}
              </option>
            ))}
          </select>
        )}
        {other && principals.length > 0 && p.role !== "officiant" && (
          <select value={p.sameAs} onChange={(e) => onChange({ sameAs: e.target.value, ...(e.target.value ? { personId: null, personName: "" } : {}) })} aria-label={t("actEntry.sameAs")}>
            <option value="">{t("actEntry.someoneElse")}</option>
            {principals.map((x) => (
              <option key={x.key} value={x.key}>
                {t("actEntry.isPrincipal", { name: x.label })}
              </option>
            ))}
          </select>
        )}
        {onRemove && (
          <button type="button" className="icon-button" onClick={onRemove} title={t("actEntry.remove")} aria-label={t("actEntry.remove")}>
            <IconTrash size={16} />
          </button>
        )}
      </header>
      {!p.sameAs && (
        <>
          <div className="act-fields">
            <Field label={t("edit.given")}>
              <input value={p.given} onChange={(e) => onChange({ given: e.target.value })} autoComplete="off" />
            </Field>
            <Field label={t("edit.surname")}>
              <input value={p.surname} onChange={(e) => onChange({ surname: e.target.value })} autoComplete="off" />
            </Field>
            {asksSex && (
              <div className="act-sex">
                <span>{t("edit.sex")}</span>
                <SexButtons value={p.sex} onChange={(sex) => onChange({ sex })} />
              </div>
            )}
            {lives && p.role !== "officiant" && (
              <Field label={t("actEntry.age")}>
                <input value={p.age} onChange={(e) => onChange({ age: e.target.value })} placeholder={t("actEntry.ageExample")} autoComplete="off" />
              </Field>
            )}
            {lives && (
              <Field label={t("actEntry.occupation")}>
                <input value={p.occupation} onChange={(e) => onChange({ occupation: e.target.value })} />
              </Field>
            )}
            {asksBirth(type, p.key) && <DateField label={t("actEntry.birthDate")} value={p.birthDate} onChange={(birthDate) => onChange({ birthDate })} compact />}
            {type === "BURI" && p.key === "deceased" && <DateField label={t("actEntry.deathDate")} value={p.deathDate} onChange={(deathDate) => onChange({ deathDate })} compact />}
            {other && (
              <Field label={t("actEntry.relation")}>
                <input value={p.note} onChange={(e) => onChange({ note: e.target.value })} placeholder={t("actEntry.relationExample")} />
              </Field>
            )}
          </div>
          {lives && p.role !== "officiant" &&
            (more ? (
              <div className="act-fields">
                {asksBirth(type, p.key) && <PlaceField label={t("actEntry.birthPlace")} value={p.birthPlace} onChange={(birthPlace) => onChange({ birthPlace })} />}
                <PlaceField label={t("actEntry.residence")} value={p.place} onChange={(place) => onChange({ place })} />
                <Field label={t("actEntry.residenceDetail")} wide>
                  <input value={p.placeDetail} onChange={(e) => onChange({ placeDetail: e.target.value })} />
                </Field>
              </div>
            ) : (
              <button type="button" className="add-button small" onClick={() => setMore(true)}>
                {t(asksBirth(type, p.key) ? "actEntry.addPlaces" : "actEntry.addResidence")}
              </button>
            ))}
          {match}
        </>
      )}
    </section>
  );
}
