/**
 * Choix d'une personne de l'arbre en tapant son nom (accents et majuscules
 * ignorés) ; les 8 premières correspondances sont proposées.
 */
import { useEffect, useMemo, useState } from "react";
import { api } from "../api.ts";
import { t, yearText } from "../i18n.ts";
import type { PersonListItem } from "../people/PeopleScreen.tsx";

const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
export const fullName = (p: { surname: string; given: string }) => [p.surname.toUpperCase(), p.given].filter(Boolean).join(" ");
const years = (p: PersonListItem) => (yearText(p.birthYear) || yearText(p.deathYear) ? ` (${yearText(p.birthYear) ?? ""}–${yearText(p.deathYear) ?? ""})` : "");

export function PersonPicker({ value, onChange, initial = "" }: { value: PersonListItem | null; /** Nom cherché en arrivant. */ initial?: string; onChange: (p: PersonListItem | null) => void }) {
  const [people, setPeople] = useState<PersonListItem[]>([]);
  const [query, setQuery] = useState(initial);
  useEffect(() => {
    void api<PersonListItem[]>("GET", "/api/persons").then(setPeople);
  }, []);
  const matches = useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    if (words.length === 0) return [];
    return people.filter((p) => words.every((w) => fold([p.surname, p.given, ...(p.variants ?? [])].join(" ")).includes(w))).slice(0, 8);
  }, [people, query]);

  if (value) {
    return (
      <p className="picked">
        <strong>{fullName(value)}</strong>
        {years(value)}{" "}
        <button type="button" className="link" onClick={() => onChange(null)}>
          {t("picker.change")}
        </button>
      </p>
    );
  }
  return (
    <div className="person-picker">
      <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("picker.placeholder")} aria-label={t("picker.placeholder")} autoFocus />
      {matches.length > 0 && (
        <ul className="plain-list picker-list">
          {matches.map((p) => (
            <li key={p.id}>
              <button type="button" className="link" onClick={() => onChange(p)}>
                {fullName(p)}
                {years(p)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
