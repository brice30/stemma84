/**
 * Individuals screen: the list on the left (search, gauge), the selected
 * person on the right. The full record (events, sources, family) comes next.
 */
import { useEffect, useMemo, useState } from "react";
import { IconSearch, IconUsers, IconUpload, IconLock } from "@tabler/icons-react";
import { api } from "../api.ts";
import { errorText, t } from "../i18n.ts";
import { Gauge, GaugeLegend, type GaugeState } from "./Gauge.tsx";

export interface PersonListItem {
  id: string;
  surname: string;
  given: string;
  sex: string;
  birthYear: string | null;
  deathYear: string | null;
  gauge: GaugeState[];
  isPrivate: boolean;
}

/** Lowercase without accents, to search "lefevre" and find "LEFÈVRE". */
const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

function years(p: PersonListItem): string {
  if (!p.birthYear && !p.deathYear) return "";
  return p.deathYear ? `${p.birthYear ?? "?"} – ${p.deathYear}` : `${p.birthYear} –`;
}

export function PeopleScreen({ onImport }: { onImport: () => void }) {
  const [people, setPeople] = useState<PersonListItem[] | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    api<PersonListItem[]>("GET", "/api/persons")
      .then(setPeople)
      .catch((e) => setError(errorText(e)));
  }, []);

  const shown = useMemo(() => {
    if (!people) return [];
    const q = fold(query.trim());
    if (!q) return people;
    return people.filter((p) => fold(`${p.surname} ${p.given}`).includes(q) || fold(`${p.given} ${p.surname}`).includes(q));
  }, [people, query]);

  if (error) return <p className="error">{error}</p>;
  if (!people) return <p className="hint">{t("common.loading")}</p>;

  if (people.length === 0) {
    return (
      <div className="card empty">
        <IconUsers className="icon" size={40} stroke={1.5} />
        <h2>{t("people.empty.title")}</h2>
        <p>{t("people.empty.text")}</p>
        <button className="primary" onClick={onImport}>
          <IconUpload size={18} /> {t("people.empty.action")}
        </button>
      </div>
    );
  }

  const selected = people.find((p) => p.id === selectedId) ?? null;
  return (
    <div className="people">
      <div className="card people-list">
        <label className="people-search">
          <IconSearch size={18} />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("people.search")} aria-label={t("people.search")} />
        </label>
        <div className="people-count">{t("people.count", { shown: shown.length, total: people.length })}</div>
        <div className="people-rows">
          {shown.map((p) => (
            <button key={p.id} className={`person-row ${p.id === selectedId ? "selected" : ""}`} onClick={() => setSelectedId(p.id)}>
              <span>
                <span className="surname">{p.surname || t("people.unknownName")}</span> {p.given}
                <span className="years">{years(p)}</span>
              </span>
              <Gauge states={p.gauge} />
            </button>
          ))}
        </div>
      </div>
      <div className="card">
        {selected ? <PersonSummary person={selected} /> : <p className="hint">{t("people.choose")}</p>}
        <div style={{ marginTop: 18 }}>
          <GaugeLegend />
        </div>
      </div>
    </div>
  );
}

function PersonSummary({ person }: { person: PersonListItem }) {
  const initials = `${person.given.charAt(0)}${person.surname.charAt(0)}`.toUpperCase() || "?";
  return (
    <div className="stack">
      <div className="person-card-head">
        <span className="avatar">{initials}</span>
        <div>
          <h1>
            {person.given} {person.surname}
          </h1>
          <span className="hint">
            {years(person)} {person.isPrivate && <><IconLock size={14} /> {t("people.private")}</>}
          </span>
        </div>
      </div>
      <Gauge states={person.gauge} />
      <p className="notice">{t("people.record.soon")}</p>
    </div>
  );
}
