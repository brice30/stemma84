/**
 * Individuals screen: the list on the left (search, gauge), the record of the
 * selected person on the right (PersonRecord.tsx).
 */
import { useEffect, useMemo, useState } from "react";
import { IconPlus, IconSearch, IconUsers, IconUpload } from "@tabler/icons-react";
import { api } from "../api.ts";
import { errorText, t, yearText } from "../i18n.ts";
import { CompleteMark, Gauge, GaugeLegend, type GaugeState } from "./Gauge.tsx";
import { PersonRecord } from "./PersonRecord.tsx";
import { NewPersonForm } from "./editing.tsx";
import { PendingBadge, type Pending } from "./PendingBadge.tsx";
import { HelpButton } from "../help/HelpButton.tsx";
import { PersonMarks } from "../related/Badges.tsx";
import { NO_MARKS, showsMarks, useAllMarks, type Marks } from "../related/marks.ts";

/** Filtres de la liste d'après les liens de sang et les naissances multiples. */
const FILTERS = ["all", "relatedSpouses", "fromRelated", "multiple"] as const;
type Filter = (typeof FILTERS)[number];
const kept = (filter: Filter, marks: Marks, id: string) =>
  filter === "all" || (filter === "multiple" ? marks.birthOf.has(id) : marks[filter].has(id));

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
/** Letter a person is filed under: first letter of the surname, without accent ("É" goes with "E"). */
const letterOf = (p: { surname: string; given: string }) => fold(p.surname || p.given).charAt(0).toUpperCase();

export interface PersonListItem {
  id: string;
  surname: string;
  given: string;
  sex: string;
  birthYear: string | null;
  deathYear: string | null;
  gauge: GaugeState[];
  isPrivate: boolean;
  isComplete: boolean;
  pending: Pending;
}

/** Lowercase without accents, to search "lefevre" and find "LEFÈVRE". */
const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

function years(p: PersonListItem): string {
  if (!p.birthYear && !p.deathYear) return "";
  return yearText(p.deathYear) ? `${yearText(p.birthYear) ?? "?"} – ${yearText(p.deathYear)}` : `${yearText(p.birthYear)} –`;
}

interface Props {
  onImport: () => void;
  canEdit: boolean;
  /** Person to open first (coming from another screen). */
  initialId?: string;
  /** Open that person directly in edit mode. */
  initialEdit?: boolean;
  onOpenSource?: (id: string) => void;
  onOpenTree?: (id: string) => void;
  onOpenChronology?: (id: string) => void;
  /** Une fiche est ouverte (clic dans la liste ou lien vers un proche) : elle entre dans l'historique. */
  onSelect?: (id: string) => void;
}

export function PeopleScreen({ onImport, canEdit, initialId, initialEdit, onOpenSource, onOpenTree, onOpenChronology, onSelect }: Props) {
  const [people, setPeople] = useState<PersonListItem[] | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [selectedId, setSelected] = useState<string | null>(initialId ?? null);
  const setSelectedId = (id: string | null) => {
    setSelected(id);
    if (id) onSelect?.(id);
  };
  // Précédent / Suivant : la fiche demandée par l'historique.
  useEffect(() => {
    if (initialId && initialId !== selectedId) {
      setSelected(initialId);
      requestAnimationFrame(() => document.getElementById(`person-${initialId}`)?.scrollIntoView({ block: "nearest" }));
    }
  }, [initialId]); // eslint-disable-line react-hooks/exhaustive-deps
  const [creating, setCreating] = useState(false);
  // Changes after an edit, so that names, years and gauges are read again.
  const [listVersion, setListVersion] = useState(0);
  const refresh = () => setListVersion((v) => v + 1);
  const allMarks = useAllMarks(listVersion);
  const marks = showsMarks() ? allMarks : NO_MARKS;
  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => {
    api<PersonListItem[]>("GET", "/api/persons")
      .then(setPeople)
      .catch((e) => setError(errorText(e)));
  }, [listVersion]);
  useEffect(() => {
    if (initialId && people) requestAnimationFrame(() => document.getElementById(`person-${initialId}`)?.scrollIntoView({ block: "nearest" }));
  }, [initialId, people !== null]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = useMemo(() => {
    if (!people) return [];
    const q = fold(query.trim());
    const list = filter === "all" ? people : people.filter((p) => kept(filter, allMarks, p.id));
    if (!q) return list;
    return list.filter((p) => fold(`${p.surname} ${p.given}`).includes(q) || fold(`${p.given} ${p.surname}`).includes(q));
  }, [people, query, filter, allMarks]);

  if (error) return <p className="error">{error}</p>;
  if (!people) return <p className="hint">{t("common.loading")}</p>;

  const created = (id: string) => {
    setCreating(false);
    setQuery("");
    setFilter("all");
    refresh();
    setSelectedId(id);
    requestAnimationFrame(() => document.getElementById(`person-${id}`)?.scrollIntoView({ block: "nearest" }));
  };
  const newPerson = creating && <div className="card"><NewPersonForm onCreated={created} onCancel={() => setCreating(false)} /></div>;

  if (people.length === 0) {
    if (newPerson) return newPerson;
    return (
      <div className="card empty">
        <IconUsers className="icon" size={40} stroke={1.5} />
        <h2>{t("people.empty.title")}</h2>
        <p>{t("people.empty.text")}</p>
        <div className="form-buttons centered-buttons">
          <button className="primary" onClick={onImport}>
            <IconUpload size={18} /> {t("people.empty.action")}
          </button>
          {canEdit && (
            <button className="secondary" onClick={() => setCreating(true)}>
              <IconPlus size={18} /> {t("edit.newPerson")}
            </button>
          )}
        </div>
      </div>
    );
  }

  // Opening a relative from the record: select them and bring their row into view.
  const open = (id: string) => {
    setSelectedId(id);
    requestAnimationFrame(() => document.getElementById(`person-${id}`)?.scrollIntoView({ block: "nearest" }));
  };

  return (
    <div className="people">
      <div className="card people-list">
        <label className="people-search">
          <IconSearch size={18} />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("people.search")} aria-label={t("people.search")} />
          <HelpButton topic="people" />
        </label>
        <nav className="alphabet" aria-label={t("people.alphabet")}>
          {LETTERS.map((letter) => {
            const first = shown.find((p) => letterOf(p) === letter);
            return (
              <button
                key={letter}
                disabled={!first}
                title={t(first ? "people.letter" : "people.noLetter", { letter })}
                onClick={() => first && document.getElementById(`person-${first.id}`)?.scrollIntoView({ block: "start", behavior: "smooth" })}
              >
                {letter}
              </button>
            );
          })}
        </nav>
        <div className="people-count">
          {t("people.count", { shown: shown.length, total: people.length })}
          {canEdit && (
            <button className="link" onClick={() => setCreating(true)}>
              <IconPlus size={14} /> {t("edit.newPerson")}
            </button>
          )}
        </div>
        <label className="people-filter">
          {t("people.filter")}
          <select value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
            {FILTERS.map((f) => (
              <option key={f} value={f}>
                {t(`people.filter.${f}`)}
              </option>
            ))}
          </select>
        </label>
        <div className="people-rows">
          {shown.map((p) => (
            <button key={p.id} id={`person-${p.id}`} data-person-id={p.id} className={`person-row ${p.id === selectedId ? "selected" : ""}`} onClick={() => setSelectedId(p.id)}>
              <span>
                <span className="surname">{p.surname || t("people.unknownName")}</span> {p.given}
                <span className="years">{years(p)}</span>
              </span>
              <span className="row-end">
                <PersonMarks id={p.id} marks={marks} short />
                <PendingBadge pending={p.pending} />
                {p.isComplete ? <CompleteMark /> : <Gauge states={p.gauge} />}
              </span>
            </button>
          ))}
        </div>
        <div className="people-legend">
          <GaugeLegend />
        </div>
      </div>
      {newPerson || (
        <div className="card">
          {selectedId ? (
            <PersonRecord
              key={selectedId}
              id={selectedId}
              startEditing={Boolean(initialEdit) && selectedId === initialId}
              onOpen={open}
              onOpenSource={onOpenSource}
              onOpenTree={onOpenTree}
              onOpenChronology={onOpenChronology}
              canEdit={canEdit}
              onChanged={refresh}
              onDeleted={() => {
                setSelectedId(null);
                refresh();
              }}
            />
          ) : (
            <p className="hint">{t("people.choose")}</p>
          )}
        </div>
      )}
    </div>
  );
}
