/**
 * Petit arbre de la famille proche, sous l'en-tête de la fiche : les parents,
 * la personne parmi ses frères et sœurs, puis chaque union avec ses enfants.
 * Un clic ouvre la fiche du proche sans changer d'écran ; le mode Modifier suit.
 * L'encart se replie, et le choix est retenu sur l'appareil.
 */
import { useState } from "react";
import { t, yearText } from "../i18n.ts";
import { miniFamily, type MiniPerson, type MiniSource } from "./familyMini.ts";

const OPEN_KEY = "stemma84.familyMini";
const rememberedOpen = () => {
  try {
    return localStorage.getItem(OPEN_KEY) !== "0";
  } catch {
    return true;
  }
};
const rememberOpen = (on: boolean) => {
  try {
    localStorage.setItem(OPEN_KEY, on ? "1" : "0");
  } catch {
    // Stockage refusé : le choix vaut pour cette fiche seulement.
  }
};

export function FamilyMini({
  record,
  onOpen,
  locked,
}: {
  record: MiniSource;
  onOpen: (id: string) => void;
  /** Un formulaire est ouvert : changer de fiche perdrait la saisie. */
  locked: boolean;
}) {
  const [open, setOpen] = useState(rememberedOpen);
  const family = miniFamily(record);
  if (!family) return null;
  const { self, parents, unions } = family;

  const box = (person: MiniPerson | null, unknown: string) => {
    if (!person) return <span className="mini-box unknown">{unknown}</span>;
    const name = `${person.given} ${person.surname}`.trim() || t("people.unknownName");
    const years = yearText(person.years);
    const content = (
      <>
        <span className="mini-name">
          {person.given || person.surname || t("people.unknownName")}
          {person.given && person.surname && person.surname !== self.surname && <span className="surname"> {person.surname}</span>}
        </span>
        {years && <span className="mini-years">{years}</span>}
      </>
    );
    if (person.id === self.id)
      return (
        <span key={person.id} className={`mini-box sex-${person.sex} current`} aria-current="true" title={name}>
          {content}
        </span>
      );
    return (
      <button
        key={person.id}
        type="button"
        className={`mini-box sex-${person.sex}`}
        data-person-id={person.id}
        disabled={locked}
        title={locked ? t("record.closeFormFirst") : name}
        onClick={() => onOpen(person.id)}
      >
        {content}
      </button>
    );
  };

  return (
    <details
      className="family-mini"
      open={open}
      onToggle={(e) => {
        const now = e.currentTarget.open;
        setOpen(now);
        rememberOpen(now);
      }}
    >
      <summary>{t("mini.title")}</summary>
      <div className="mini-tree">
        <div className="mini-level">
          {parents.map((f) => (
            <div key={f.familyId} className="mini-group">
              <div className="mini-couple" role="group" aria-label={t("record.parents")}>
                {box(f.father, t("mini.father"))}
                <span className="union-mark" aria-hidden="true">
                  ×
                </span>
                {box(f.mother, t("mini.mother"))}
              </div>
              <div className="mini-children" role="group" aria-label={t("record.siblings")}>
                {f.children.map((p) => box(p, ""))}
              </div>
            </div>
          ))}
          {parents.length === 0 && box(self, "")}
        </div>
        {unions.length > 0 && (
          <div className="mini-level mini-unions">
            {unions.map((u) => (
              <div key={u.familyId} className="mini-group">
                <div className="mini-couple" role="group" aria-label={t("mini.union")}>
                  <span className="mini-self">{self.given || self.surname || t("people.unknownName")}</span>
                  <span className="union-mark" aria-hidden="true">
                    ×
                  </span>
                  {box(u.partner, t("record.unknownPartner"))}
                </div>
                {u.children.length > 0 && (
                  <div className="mini-children" role="group" aria-label={t("record.children")}>
                    {u.children.map((p) => box(p, ""))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </details>
  );
}
