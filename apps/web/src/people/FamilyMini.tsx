/**
 * Petit arbre de la famille proche, en encart flottant en bas à droite de la
 * fiche (il suit le défilement). Sa forme est dans FamilyShape.tsx.
 * Un clic ouvre la fiche du proche sans changer d'écran ; le mode Modifier suit.
 * L'encart se replie, et le choix est retenu sur l'appareil ; sur un petit
 * écran, il est replié au départ. Il s'efface pendant la saisie d'un formulaire.
 */
import { useState } from "react";
import { t, yearText } from "../i18n.ts";
import { FamilyShape, UnionMark } from "./FamilyShape.tsx";
import { miniFamily, type MiniPerson, type MiniSource } from "./familyMini.ts";

const OPEN_KEY = "stemma84.familyMini";
const rememberedOpen = () => {
  try {
    const choice = localStorage.getItem(OPEN_KEY);
    if (choice !== null) return choice !== "0";
  } catch {
    // Stockage refusé : comme au premier affichage.
  }
  return window.matchMedia("(min-width: 768px)").matches;
};
const rememberOpen = (on: boolean) => {
  try {
    localStorage.setItem(OPEN_KEY, on ? "1" : "0");
  } catch {
    // Stockage refusé : le choix vaut pour cette fiche seulement.
  }
};

export function FamilyMini({ record, onOpen }: { record: MiniSource; onOpen: (id: string) => void }) {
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
        <span key={person.id} className={"mini-box hh-box self"} aria-current="true" title={name}>
          {content}
        </span>
      );
    return (
      <button
        key={person.id}
        type="button"
        className={`mini-box sex-${person.sex}`}
        data-person-id={person.id}
        title={name}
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
        if (now === open) return;
        setOpen(now);
        rememberOpen(now);
      }}
    >
      <summary>{t("mini.title")}</summary>
      <FamilyShape
        parents={parents.map((f) => ({
          id: f.familyId,
          couple: (
            <>
              {box(f.father, t("mini.father"))}
              <UnionMark />
              {box(f.mother, t("mini.mother"))}
            </>
          ),
        }))}
        self={box(self, "")}
        siblings={[...new Map(parents.flatMap((f) => f.children).map((p) => [p.id, p])).values()].filter((p) => p.id !== self.id).map((p) => box(p, ""))}
        unions={unions.map((u) => ({ id: u.familyId, partner: box(u.partner, t("record.unknownPartner")), children: u.children.map((p) => box(p, "")) }))}
      />
    </details>
  );
}
