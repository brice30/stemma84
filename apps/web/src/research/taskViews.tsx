/**
 * Ce que Recherches et Corrections ont en commun pour suivre les tâches
 * (inspiré du tableau des tâches de Gramps Web) :
 *
 * - deux présentations, au choix : la liste (le tableau) ou le tableau par
 *   statut, une colonne par statut ; on glisse une carte d'une colonne à
 *   l'autre pour changer son statut. Le choix est retenu par le navigateur ;
 * - tri par défaut : par statut (les terminées en dernier), puis par priorité ;
 * - les terminées (trouvé, introuvable) se masquent seules quelques jours après
 *   leur dernière modification (14 par défaut, réglable, retenu par le
 *   navigateur) ; « Afficher les N plus anciennes » les fait revenir ;
 * - un texte modifiable sur place (InlineText) : clic, saisie, Entrée.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { IconLayoutKanban, IconList } from "@tabler/icons-react";
import { t } from "../i18n.ts";

/** Les statuts d'une recherche ou d'une correction, dans l'ordre du suivi. */
export const STATUSES = ["todo", "in_progress", "found", "not_found"] as const;
export const DONE = new Set(["found", "not_found"]);
/** Délais proposés pour masquer les terminées ; 0 : toutes masquées, -1 : jamais. */
const HIDE_CHOICES = [0, 7, 14, 30, 90, -1];

export interface TaskPrefs {
  layout: "list" | "board";
  hideDays: number;
}

/** Réglages de l'écran `key`, gardés dans le navigateur. */
export function useTaskPrefs(key: "research" | "corrections"): [TaskPrefs, (p: Partial<TaskPrefs>) => void] {
  const storage = `stemma84.tasks.${key}`;
  const [prefs, setPrefs] = useState<TaskPrefs>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storage) ?? "{}") as Partial<TaskPrefs>;
      return { layout: saved.layout === "board" ? "board" : "list", hideDays: typeof saved.hideDays === "number" ? saved.hideDays : 14 };
    } catch {
      return { layout: "list", hideDays: 14 };
    }
  });
  const update = (p: Partial<TaskPrefs>) =>
    setPrefs((old) => {
      const next = { ...old, ...p };
      try {
        localStorage.setItem(storage, JSON.stringify(next));
      } catch {
        // Navigation privée : le réglage vaut pour cette visite.
      }
      return next;
    });
  return [prefs, update];
}

/** Terminée depuis plus de `days` jours (d'après la dernière modification) ? */
export function isOldDone(row: { status: string; updatedAt: string }, days: number, now = Date.now()): boolean {
  if (!DONE.has(row.status) || days < 0) return false;
  return now - Date.parse(row.updatedAt) >= days * 86_400_000;
}

/** Statut d'abord (dans l'ordre de STATUSES : les terminées en dernier), puis `then`. */
export function byStatusThen<T extends { status: string }>(then: (a: T, b: T) => number) {
  return (a: T, b: T) => STATUSES.indexOf(a.status as "todo") - STATUSES.indexOf(b.status as "todo") || then(a, b);
}

/** Choisir liste ou tableau par statut. */
export function LayoutSwitch({ value, onChange }: { value: TaskPrefs["layout"]; onChange: (v: TaskPrefs["layout"]) => void }) {
  return (
    <span className="layout-switch" role="group" aria-label={t("tasks.layout")}>
      <button type="button" className={value === "list" ? "on" : ""} aria-pressed={value === "list"} onClick={() => onChange("list")} title={t("tasks.list")}>
        <IconList size={16} /> {t("tasks.list")}
      </button>
      <button type="button" className={value === "board" ? "on" : ""} aria-pressed={value === "board"} onClick={() => onChange("board")} title={t("tasks.boardHint")}>
        <IconLayoutKanban size={16} /> {t("tasks.board")}
      </button>
    </span>
  );
}

/** Réglage du masquage des terminées, et le bouton qui montre celles masquées. */
export function DoneHiding({
  days,
  onDays,
  hidden,
  showing,
  onShow,
}: {
  days: number;
  onDays: (d: number) => void;
  hidden: number;
  showing: boolean;
  onShow: (v: boolean) => void;
}) {
  return (
    <span className="done-hiding">
      <label>
        {t("tasks.hideDone")}{" "}
        <select value={days} onChange={(e) => onDays(Number(e.target.value))}>
          {HIDE_CHOICES.map((d) => (
            <option key={d} value={d}>
              {d === 0 ? t("tasks.hideAlways") : d < 0 ? t("tasks.hideNever") : t("tasks.hideAfter", { days: d })}
            </option>
          ))}
        </select>
      </label>
      {hidden > 0 && (
        <button type="button" className="link" onClick={() => onShow(!showing)}>
          {showing ? t("tasks.hideOld") : t("tasks.showOld", { count: hidden })}
        </button>
      )}
    </span>
  );
}

/**
 * Le tableau par statut : une colonne par statut, les cartes dans l'ordre reçu.
 * Avec le droit de modifier, une carte se glisse dans une autre colonne.
 */
export function TaskBoard<T extends { id: string; status: string }>({
  rows,
  statusLabel,
  canEdit,
  onMove,
  card,
  empty,
  hidden,
}: {
  rows: T[];
  statusLabel: (s: string) => string;
  canEdit: boolean;
  onMove: (row: T, status: string) => void;
  card: (row: T) => ReactNode;
  empty: string;
  /** Statuts écartés par le filtre, avec leur nombre : la colonne reste, pour y glisser une carte. */
  hidden?: Partial<Record<string, number>>;
}) {
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  return (
    <div className="task-board">
      {STATUSES.map((status) => {
        const column = rows.filter((r) => r.status === status);
        return (
          <section
            key={status}
            className={`task-column${over === status ? " drop-over" : ""}`}
            onDragOver={
              canEdit && dragging
                ? (e) => {
                    e.preventDefault();
                    setOver(status);
                  }
                : undefined
            }
            onDragLeave={() => setOver((o) => (o === status ? null : o))}
            onDrop={(e) => {
              e.preventDefault();
              setOver(null);
              const row = rows.find((r) => r.id === dragging);
              setDragging(null);
              if (row && row.status !== status) onMove(row, status);
            }}
          >
            <h3 className={`task-column-head task-${status}`}>
              {statusLabel(status)} <span className="hint">{hidden?.[status] ?? column.length}</span>
            </h3>
            {column.length === 0 ? (
              <p className="hint task-column-empty">{hidden?.[status] ? t("tasks.hiddenColumn") : empty}</p>
            ) : (
              <ul>
                {column.map((r) => (
                  <li
                    key={r.id}
                    className={`task-card${dragging === r.id ? " dragging" : ""}`}
                    draggable={canEdit}
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", r.id);
                      setDragging(r.id);
                    }}
                    onDragEnd={() => {
                      setDragging(null);
                      setOver(null);
                    }}
                  >
                    {card(r)}
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** Le statut, à changer d'un clic (liste déroulante colorée), ou affiché seulement. */
export function StatusPicker({ status, canEdit, label, onChange }: { status: string; canEdit: boolean; label: (s: string) => string; onChange: (s: string) => void }) {
  if (!canEdit) return <span className={`chip task-${status}`}>{label(status)}</span>;
  return (
    <select className={`status-select task-${status}`} value={status} onChange={(e) => onChange(e.target.value)} aria-label={t("research.status")}>
      {STATUSES.map((s) => (
        <option key={s} value={s}>
          {label(s)}
        </option>
      ))}
    </select>
  );
}

/**
 * Un texte modifiable sur place : un clic l'ouvre ; Entrée ou un clic ailleurs
 * enregistre, Échap annule (Maj + Entrée : nouvelle ligne).
 */
export function InlineText({ value, canEdit, onSave, className }: { value: string; canEdit: boolean; onSave: (v: string) => Promise<void>; className?: string }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [busy, setBusy] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (editing) area.current?.focus();
  }, [editing]);
  if (!canEdit) return <span className={`pre ${className ?? ""}`}>{value}</span>;
  if (!editing) {
    return (
      <button
        type="button"
        className={`inline-text pre ${className ?? ""}`}
        title={t("tasks.clickToEdit")}
        onClick={() => {
          setDraft(value);
          setEditing(true);
        }}
      >
        {value || "—"}
      </button>
    );
  }
  const save = async () => {
    const v = draft.trim();
    if (!v || v === value) return setEditing(false);
    setBusy(true);
    try {
      await onSave(v);
      setEditing(false);
    } finally {
      setBusy(false);
    }
  };
  return (
    <textarea
      ref={area}
      className="inline-text-edit"
      value={draft}
      disabled={busy}
      rows={Math.min(6, Math.max(2, draft.split("\n").length))}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => void save()}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          setEditing(false);
        } else if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          void save();
        }
      }}
    />
  );
}
