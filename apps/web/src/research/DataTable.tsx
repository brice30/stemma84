/**
 * Tableau triable, commun aux recherches et aux corrections : un clic sur le
 * titre d'une colonne trie (croissant, puis décroissant). Le tableau défile
 * horizontalement sur un petit écran plutôt que d'élargir la page.
 * Avec `selection`, une case à cocher en tête de chaque ligne permet de choisir
 * des lignes pour une action groupée ; la case du titre coche ou décoche toutes
 * les lignes affichées.
 */
import { useMemo, useState, type ReactNode } from "react";
import { IconArrowDown, IconArrowUp } from "@tabler/icons-react";
import { t } from "../i18n.ts";

export interface Column<T> {
  key: string;
  label: string;
  /** Valeur de tri ; sans elle, la colonne ne se trie pas. Les valeurs vides vont à la fin. */
  sort?: (row: T) => string | number | null;
  render: (row: T) => ReactNode;
  className?: string;
}

const collator = new Intl.Collator("fr", { sensitivity: "base", numeric: true });

export function DataTable<T extends { id: string }>({
  rows,
  columns,
  initialSort,
  selectedId,
  empty,
  selection,
}: {
  rows: T[];
  columns: Column<T>[];
  initialSort?: { key: string; descending?: boolean };
  selectedId?: string | null;
  empty: string;
  selection?: { ids: Set<string>; onChange: (ids: Set<string>) => void };
}) {
  const [sort, setSort] = useState(initialSort ?? null);
  const sorted = useMemo(() => {
    const column = columns.find((c) => c.key === sort?.key);
    if (!column?.sort) return rows;
    const value = column.sort;
    return [...rows].sort((a, b) => {
      const x = value(a);
      const y = value(b);
      if (x === null || x === "") return y === null || y === "" ? 0 : 1;
      if (y === null || y === "") return -1;
      const order = typeof x === "number" && typeof y === "number" ? x - y : collator.compare(String(x), String(y));
      return sort?.descending ? -order : order;
    });
  }, [rows, columns, sort]);

  return (
    <div className="table-scroll">
      <table className="table data-table">
        <thead>
          <tr>
            {selection && (
              <th className="narrow center select-cell" scope="col">
                <input
                  type="checkbox"
                  aria-label={t("table.selectAll")}
                  title={t("table.selectAll")}
                  checked={rows.length > 0 && rows.every((r) => selection.ids.has(r.id))}
                  ref={(box) => {
                    if (box) box.indeterminate = rows.some((r) => selection.ids.has(r.id)) && !rows.every((r) => selection.ids.has(r.id));
                  }}
                  onChange={(e) => {
                    const next = new Set(selection.ids);
                    for (const r of rows) {
                      if (e.target.checked) next.add(r.id);
                      else next.delete(r.id);
                    }
                    selection.onChange(next);
                  }}
                />
              </th>
            )}
            {columns.map((c) => {
              const active = sort?.key === c.key;
              return (
                <th key={c.key} className={c.className} aria-sort={active ? (sort?.descending ? "descending" : "ascending") : undefined} scope="col">
                  {c.sort ? (
                    <button
                      type="button"
                      className="th-sort"
                      onClick={() => setSort(active && !sort?.descending ? { key: c.key, descending: true } : { key: c.key })}
                      title={`${c.label} — ${t("table.sort")}`}
                    >
                      {c.label}
                      {active && (sort?.descending ? <IconArrowDown size={13} /> : <IconArrowUp size={13} />)}
                    </button>
                  ) : (
                    c.label
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.length === 0 ? (
            <tr>
              <td colSpan={columns.length + (selection ? 1 : 0)} className="hint">
                {empty}
              </td>
            </tr>
          ) : (
            sorted.map((row) => (
              <tr key={row.id} className={row.id === selectedId || selection?.ids.has(row.id) ? "selected" : undefined}>
                {selection && (
                  <td className="narrow center select-cell">
                    <input
                      type="checkbox"
                      aria-label={t("table.selectRow")}
                      checked={selection.ids.has(row.id)}
                      onChange={(e) => {
                        const next = new Set(selection.ids);
                        if (e.target.checked) next.add(row.id);
                        else next.delete(row.id);
                        selection.onChange(next);
                      }}
                    />
                  </td>
                )}
                {columns.map((c) => (
                  <td key={c.key} className={c.className}>
                    {c.render(row)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
