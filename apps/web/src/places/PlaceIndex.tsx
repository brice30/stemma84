/**
 * Index des lieux, à la façon de celui d'Heredis : tous les lieux de l'arbre dans
 * un tableau (ville, code postal, département, région, pays, coordonnées, usages,
 * subdivisions), trié en cliquant sur l'en-tête d'une colonne, filtré par la recherche.
 *
 * Sous le tableau : Ajouter, Modifier, Supprimer, Remplacer par (les usages d'un
 * lieu passent à un autre, puis il est supprimé : c'est ainsi qu'on fusionne deux
 * lieux en double), Voir sur la carte, et Supprimer les lieux inutilisés.
 * Plusieurs lieux se choisissent avec les cases, ou Ctrl / Maj + clic.
 */
import { useEffect, useMemo, useState, type MouseEvent } from "react";
import { IconMap, IconPencil, IconPlus, IconReplace, IconTrash, IconTrashX } from "@tabler/icons-react";
import { fold } from "@stemma84/core";
import { api } from "../api.ts";
import { errorText, t, type TextKey } from "../i18n.ts";
import { PlaceForm, type PlaceFields } from "./PlaceForm.tsx";
import { PlaceSubdivisions } from "./PlaceSubdivisions.tsx";

export interface IndexPlace extends PlaceFields {
  full: string;
  keepCase: boolean;
  events: number;
  research: number;
  images: number;
  subdivisions: number;
  placedSubdivisions: number;
  variantOf: string | null;
}

const COLUMNS = ["name", "postalCode", "department", "regionName", "country", "latitude", "longitude", "events", "subdivisions"] as const;
type Column = (typeof COLUMNS)[number];
const NUMERIC = new Set<Column>(["latitude", "longitude", "events", "subdivisions"]);

const cell = (p: IndexPlace, c: Column): string | number | null => {
  switch (c) {
    case "department":
      return [p.departmentCode, p.departmentName].filter(Boolean).join(" ") || null;
    case "events":
      return p.events + p.research;
    default:
      return p[c];
  }
};

export function PlaceIndex({ canEdit, onShowOnMap }: { canEdit: boolean; onShowOnMap: (place: IndexPlace) => void }) {
  const [places, setPlaces] = useState<IndexPlace[] | null>(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ column: Column; down: boolean }>({ column: "name", down: false });
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [last, setLast] = useState<string | null>(null);
  /** Formulaire ouvert : nouveau lieu (null) ou lieu à modifier. */
  const [form, setForm] = useState<{ place: IndexPlace | null } | null>(null);
  const [replacing, setReplacing] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<IndexPlace[]>("GET", "/api/places/index")
      .then((list) => {
        setPlaces(list);
        // Les lieux supprimés entre-temps ne restent pas choisis.
        setChosen((old) => new Set([...old].filter((id) => list.some((p) => p.id === id))));
      })
      .catch((e) => setError(errorText(e)));
  }, [version]);

  const byId = useMemo(() => new Map((places ?? []).map((p) => [p.id, p])), [places]);
  const shown = useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    const list = (places ?? []).filter((p) => words.every((w) => fold(`${p.full} ${p.short}`).includes(w)));
    const { column, down } = sort;
    return list.sort((a, b) => {
      const x = cell(a, column);
      const y = cell(b, column);
      // Les cases vides vont toujours à la fin.
      if (x === null || x === "") return y === null || y === "" ? 0 : 1;
      if (y === null || y === "") return -1;
      const order = NUMERIC.has(column) ? Number(x) - Number(y) : String(x).localeCompare(String(y), "fr", { sensitivity: "base" });
      return (down ? -order : order) || a.name.localeCompare(b.name, "fr");
    });
  }, [places, query, sort]);

  const selection = [...chosen].map((id) => byId.get(id)).filter((p): p is IndexPlace => Boolean(p));
  const single = selection.length === 1 ? selection[0]! : null;
  const unused = (places ?? []).filter((p) => p.events + p.research + p.images === 0 && !(places ?? []).some((v) => v.variantOf === p.id));
  const reload = () => setVersion((v) => v + 1);

  // Clic : un seul lieu ; Ctrl + clic : ajoute ou retire ; Maj + clic : de l'ancien au nouveau.
  const click = (e: MouseEvent, id: string) => {
    if (e.shiftKey && last) {
      const ids = shown.map((p) => p.id);
      const ends = [ids.indexOf(last), ids.indexOf(id)];
      setChosen(new Set(ids.slice(Math.min(...ends), Math.max(...ends) + 1)));
      return;
    }
    if (e.ctrlKey || e.metaKey) toggle(id);
    else setChosen(new Set([id]));
    setLast(id);
  };
  const toggle = (id: string) =>
    setChosen((old) => {
      const next = new Set(old);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await work();
    } catch (e) {
      alert(errorText(e));
    } finally {
      setBusy(false);
      reload();
    }
  };

  const remove = () => {
    const used = selection.filter((p) => p.events + p.research + p.images > 0);
    if (used.length > 0) {
      alert(t("placeIndex.deleteUsed", { names: used.map((p) => p.short).join(", ") }));
      return;
    }
    if (!confirm(t("placeIndex.deleteConfirm", { count: selection.length }))) return;
    void run(async () => {
      for (const p of selection) await api("DELETE", `/api/places/${p.id}`);
    });
  };

  const removeUnused = () => {
    if (!confirm(t("placeIndex.unusedConfirm", { count: unused.length }))) return;
    void run(async () => {
      const r = await api<{ removed: number }>("POST", "/api/places/remove-unused", {});
      alert(t("placeIndex.unusedDone", { count: r.removed }));
    });
  };

  const replace = (target: IndexPlace) => {
    const from = selection.filter((p) => p.id !== target.id);
    const uses = from.reduce((n, p) => n + p.events + p.research + p.images, 0);
    if (!confirm(t("placeIndex.replaceConfirm", { names: from.map((p) => p.short).join(", "), target: target.short, count: uses }))) return;
    setReplacing(false);
    void run(async () => {
      for (const p of from) await api("POST", `/api/places/${p.id}/replace`, { by: target.id });
      setChosen(new Set([target.id]));
    });
  };

  if (error) return <p className="error">{error}</p>;
  if (!places) return <p>{t("common.loading")}</p>;

  const header = (c: Column) => (
    <th key={c} className={NUMERIC.has(c) ? "num" : undefined} aria-sort={sort.column === c ? (sort.down ? "descending" : "ascending") : "none"}>
      <button type="button" className="link" onClick={() => setSort((s) => ({ column: c, down: s.column === c ? !s.down : false }))} title={t(`placeIndex.col.${c}.title` as TextKey)}>
        {t(`placeIndex.col.${c}` as TextKey)}
        {sort.column === c ? (sort.down ? " ▼" : " ▲") : ""}
      </button>
    </th>
  );

  return (
    <div className="place-index">
      <div className="place-index-main">
        <div className="place-index-search">
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("places.search")} aria-label={t("places.search")} />
          <span className="hint">{t("placeIndex.count", { shown: shown.length, count: places.length })}</span>
        </div>
        <div className="place-index-table">
          <table className="data-table">
            <thead>
              <tr>
                {canEdit && <th aria-label={t("placeIndex.select")} />}
                {COLUMNS.map(header)}
              </tr>
            </thead>
            <tbody>
              {shown.map((p) => (
                <tr
                  key={p.id}
                  className={chosen.has(p.id) ? "selected" : undefined}
                  onClick={(e) => click(e, p.id)}
                  onDoubleClick={() => canEdit && setForm({ place: p })}
                  aria-selected={chosen.has(p.id)}
                >
                  {canEdit && (
                    <td onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" checked={chosen.has(p.id)} onChange={() => toggle(p.id)} aria-label={p.short} />
                    </td>
                  )}
                  <td>
                    <strong>{p.name}</strong>
                    {p.variantOf && byId.get(p.variantOf) && <span className="hint"> · {t("placeIndex.variantOf", { name: byId.get(p.variantOf)!.short })}</span>}
                  </td>
                  <td>{p.postalCode}</td>
                  <td>{cell(p, "department")}</td>
                  <td>{p.regionName}</td>
                  <td>{p.country}</td>
                  <td className="num">{p.latitude ?? ""}</td>
                  <td className="num">{p.longitude ?? ""}</td>
                  <td className="num" title={t("placeIndex.usesTitle", { events: p.events, research: p.research })}>
                    {p.events + p.research || ""}
                  </td>
                  <td className="num">
                    {p.subdivisions > 0 && (
                      <span className={`subdivision-dot${p.placedSubdivisions > 0 ? " placed" : ""}`} title={t("placeIndex.subdivisionsTitle", { count: p.subdivisions, placed: p.placedSubdivisions })}>
                        ● {p.subdivisions}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {canEdit && (
          <div className="place-index-actions">
            <button type="button" className="secondary" onClick={() => setForm({ place: null })} title={t("places.add")}>
              <IconPlus size={16} /> {t("placeIndex.add")}
            </button>
            <button type="button" className="secondary" disabled={!single} onClick={() => single && setForm({ place: single })}>
              <IconPencil size={16} /> {t("places.edit")}
            </button>
            <button type="button" className="secondary danger" disabled={selection.length === 0 || busy} onClick={remove}>
              <IconTrash size={16} /> {t("placeIndex.delete")}
            </button>
            <button type="button" className="secondary" disabled={selection.length === 0 || busy} onClick={() => setReplacing(true)} title={t("placeIndex.replaceHint")}>
              <IconReplace size={16} /> {t("placeIndex.replace")}
            </button>
            <button type="button" className="secondary" disabled={!single || single.latitude === null} onClick={() => single && onShowOnMap(single)}>
              <IconMap size={16} /> {t("placeIndex.showOnMap")}
            </button>
            <span className="spacer" />
            <button type="button" className="secondary" disabled={unused.length === 0 || busy} onClick={removeUnused} title={t("placeIndex.unusedHint")}>
              <IconTrashX size={16} /> {t("placeIndex.unused", { count: unused.length })}
            </button>
          </div>
        )}
        {single && !form && <PlaceSubdivisions key={single.id} place={single} canEdit={canEdit} onChanged={reload} />}
      </div>
      {form && (
        <aside className="place-index-side">
          <PlaceForm
            key={form.place?.id ?? "new"}
            place={form.place}
            variants={form.place ? places.filter((p) => p.variantOf === form.place!.id).map((p) => ({ id: p.id, short: p.short })) : []}
            onSaved={(id) => {
              setForm(null);
              setChosen(new Set([id]));
              reload();
            }}
            onCancel={() => setForm(null)}
          />
        </aside>
      )}
      {replacing && (
        <ReplaceDialog
          places={places.filter((p) => !chosen.has(p.id) || selection.length > 1)}
          from={selection}
          onChoose={replace}
          onCancel={() => setReplacing(false)}
        />
      )}
    </div>
  );
}

/** « Remplacer par » : choisir le lieu qui reçoit les usages des lieux choisis. */
function ReplaceDialog({ places, from, onChoose, onCancel }: { places: IndexPlace[]; from: IndexPlace[]; onChoose: (p: IndexPlace) => void; onCancel: () => void }) {
  const [query, setQuery] = useState(from[0]?.name ?? "");
  const words = fold(query).split(/\s+/).filter(Boolean);
  const found = places.filter((p) => words.every((w) => fold(p.full).includes(w))).slice(0, 50);
  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="modal card stack" role="dialog" aria-modal="true" aria-label={t("placeIndex.replaceTitle")} onClick={(e) => e.stopPropagation()}>
        <h2>{t("placeIndex.replaceTitle")}</h2>
        <p className="hint">{t("placeIndex.replaceIntro", { names: from.map((p) => p.short).join(", ") })}</p>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} autoFocus aria-label={t("places.search")} />
        <ul className="catalogue-results">
          {found.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => onChoose(p)}>
                <strong>{p.short}</strong> <span className="hint">{p.full}</span>
                {p.events + p.research > 0 && <span className="hint"> · {t("placeIndex.uses", { count: p.events + p.research })}</span>}
              </button>
            </li>
          ))}
          {found.length === 0 && <li className="hint">{t("placeIndex.replaceNone")}</li>}
        </ul>
        <div>
          <button type="button" className="secondary" onClick={onCancel}>
            {t("common.cancel")}
          </button>
        </div>
      </div>
    </div>
  );
}
