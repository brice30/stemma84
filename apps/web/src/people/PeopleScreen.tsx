/**
 * Individuals screen: the list on the left (search, gauge), the record of the
 * selected person on the right (PersonRecord.tsx).
 */
import { useEffect, useMemo, useState } from "react";
import { IconPlus, IconSearch, IconUsers, IconUpload, IconX } from "@tabler/icons-react";
import { api, isLimitedToBranch } from "../api.ts";
import { errorText, t, yearText } from "../i18n.ts";
import { CompleteMark, Gauge, GaugeLegend, type GaugeState } from "./Gauge.tsx";
import { PersonRecord } from "./PersonRecord.tsx";
import { NewPersonForm } from "./editing.tsx";
import { PendingBadge, type Pending } from "./PendingBadge.tsx";
import { HelpButton } from "../help/HelpButton.tsx";
import { PersonMarks } from "../related/Badges.tsx";
import { NO_MARKS, showsMarks, useAllMarks, type Marks } from "../related/marks.ts";

import { listNote, listTitle, listUrl, type ListedPerson, type ListQuery, type PeopleList } from "./peopleLists.ts";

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
  /** Variantes confirmées du nom de famille (Réglages → Dictionnaires). */
  variants?: string[];
}

/** Le nom de la personne et ses variantes contiennent-ils ce qui est tapé (« dupond jean », « jean dupond ») ? */
export const nameMatches = (p: Pick<PersonListItem, "surname" | "given" | "variants">, q: string) =>
  [p.surname, ...(p.variants ?? [])].some((surname) => fold(`${surname} ${p.given}`).includes(q) || fold(`${p.given} ${surname}`).includes(q));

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
  /** Liste ciblée : une génération, ou les personnes d'un chiffre du tableau de bord. */
  list?: ListQuery;
  onList?: (list: ListQuery | undefined) => void;
}

export function PeopleScreen({ onImport, canEdit, initialId, initialEdit, onOpenSource, onOpenTree, onOpenChronology, onSelect, list, onList }: Props) {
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
  // La liste ciblée, relue après une modification.
  const listKey = list ? listUrl(list) : "";
  const [listed, setListed] = useState<{ key: string; data: PeopleList } | null>(null);
  useEffect(() => {
    if (!listKey) return;
    let current = true;
    api<PeopleList>("GET", listKey)
      .then((data) => current && setListed({ key: listKey, data }))
      .catch((e) => current && setError(errorText(e)));
    return () => {
      current = false;
    };
  }, [listKey, listVersion]);
  const target = listKey && listed?.key === listKey ? listed.data : null;
  // Générations connues de l'individu principal, pour le choix « Génération ».
  const [generations, setGenerations] = useState<number[]>([]);
  useEffect(() => {
    api<{ generation: number }[]>("GET", "/api/dashboard/generations").then((l) => setGenerations(l.map((g) => g.generation)), () => setGenerations([]));
  }, [listVersion]);
  useEffect(() => {
    if (initialId && people) requestAnimationFrame(() => document.getElementById(`person-${initialId}`)?.scrollIntoView({ block: "nearest" }));
  }, [initialId, people !== null]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = useMemo(() => {
    if (!people || (listKey && !target)) return [];
    const q = fold(query.trim());
    let rows: { p: PersonListItem; note: string }[];
    if (target) {
      const byId = new Map(people.map((p) => [p.id, p]));
      const nameOf = (id: string) => {
        const p = byId.get(id);
        return p ? `${p.given} ${p.surname}`.trim() : "";
      };
      const row = (p: PersonListItem, item: ListedPerson) => ({ p, note: listNote(item, nameOf) });
      if (target.order === "list") rows = target.people.flatMap((item) => (byId.has(item.id) ? [row(byId.get(item.id)!, item)] : []));
      else {
        const items = new Map(target.people.map((item) => [item.id, item]));
        rows = people.flatMap((p) => (items.has(p.id) ? [row(p, items.get(p.id)!)] : []));
      }
    } else rows = people.map((p) => ({ p, note: "" }));
    return rows.filter(({ p }) => kept(filter, allMarks, p.id) && (!q || nameMatches(p, q)));
  }, [people, query, filter, allMarks, listKey, target]);
  /** Personnes différentes (quelqu'un qui s'est uni deux fois est écrit deux fois). */
  const shownCount = useMemo(() => new Set(shown.map(({ p }) => p.id)).size, [shown]);

  /** Fiche montrée : celle choisie, ou la seule d'une liste ciblée. */
  const openId = selectedId ?? (target && shownCount === 1 ? shown[0]!.p.id : null);

  if (error) return <p className="error">{error}</p>;
  if (!people) return <p className="hint">{t("common.loading")}</p>;

  const created = (id: string) => {
    setCreating(false);
    setQuery("");
    setFilter("all");
    if (list) onList?.(undefined);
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
          {!isLimitedToBranch() && (
            <button className="primary" onClick={onImport}>
              <IconUpload size={18} /> {t("people.empty.action")}
            </button>
          )}
          {canEdit && !isLimitedToBranch() && (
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
        {target?.order !== "list" && <nav className="alphabet" aria-label={t("people.alphabet")}>
          {LETTERS.map((letter) => {
            const first = shown.find(({ p }) => letterOf(p) === letter)?.p;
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
        </nav>}
        <div className="people-count">
          {t("people.count", { shown: shownCount, total: people.length })}
          {canEdit && !isLimitedToBranch() && (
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
        {generations.length > 0 && (
          <label className="people-filter">
            {t("people.generation")}
            <select value={list?.kind === "generation" ? list.value : ""} onChange={(e) => onList?.(e.target.value ? { kind: "generation", value: e.target.value } : undefined)}>
              <option value="">{t("people.generation.none")}</option>
              <option value="all">{t("list.ancestors")}</option>
              {[1, ...generations].map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
            {target?.places && <span>{t("people.generation.places", { found: target.places.found, possible: target.places.possible })}</span>}
          </label>
        )}
        {list && list.kind !== "generation" && (
          <p className="people-target">
            <strong>{listTitle(list)}</strong>
            <button type="button" className="icon-button" onClick={() => onList?.(undefined)} title={t("people.showAll")} aria-label={t("people.showAll")}>
              <IconX size={16} />
            </button>
          </p>
        )}
        <div className="people-rows">
          {listKey && !target && <p className="hint">{t("common.loading")}</p>}
          {target && shown.length === 0 && <p className="hint people-none">{t("people.noneListed")}</p>}
          {shown.map(({ p, note }, i) => (
            <button key={target ? `${p.id}-${i}` : p.id} id={`person-${p.id}`} data-person-id={p.id} className={`person-row ${p.id === openId ? "selected" : ""}`} onClick={() => setSelectedId(p.id)}>
              <span>
                <span className="surname">{p.surname || t("people.unknownName")}</span> {p.given}
                <span className="years">{years(p)}</span>
                {note && <span className="years">{note}</span>}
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
          {openId ? (
            <PersonRecord
              key={openId}
              id={openId}
              startEditing={Boolean(initialEdit) && openId === initialId}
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
