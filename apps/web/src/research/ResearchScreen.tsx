/**
 * Écran « Recherches » : le tableau des recherches à faire, comme le tableur de
 * suivi (priorité, personne, acte, date attendue, commune, département,
 * registre, vue, statut…). Tri par colonne, filtres par statut, département et
 * acte, recherche dans le texte. Le propriétaire et les éditeurs ajoutent,
 * modifient, changent le statut directement dans le tableau, et peuvent créer
 * d'un coup une recherche pour chaque acte sans source. Des cases à cocher
 * permettent de changer le statut ou la priorité de plusieurs recherches, ou de
 * les supprimer, en une fois.
 *
 * Une recherche se ferme seule quand son acte reçoit une source (serveur,
 * research/auto.ts) ; « Rattraper » fait de même, une fois, pour les recherches
 * plus anciennes (ResearchReconcile). Filtres « sans date ni lieu » et « trop
 * récent pour être en ligne » : researchFilters.ts ; les recherches sans date
 * ni lieu ne comptent pas dans le total de l'en-tête.
 *
 * Comme le tableau des tâches de Gramps Web (taskViews.tsx) : liste ou tableau
 * par statut (glisser une carte change son statut), tri par statut puis
 * priorité. Par défaut, seules les recherches à faire et en cours sont montrées ;
 * « Terminées » ajoute les trouvées et les introuvables, et chaque statut donne
 * son nombre. « Supprimer les recherches trouvées » ne prend jamais les
 * introuvables : leurs notes disent où l'on a déjà cherché. Toute suppression
 * se défait, aussitôt (Annuler) ou plus tard depuis l'historique.
 */
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { IconChecks, IconExternalLink, IconPencil, IconPlus, IconSearch, IconRefresh, IconTrash } from "@tabler/icons-react";
import { api, isLimitedToBranch } from "../api.ts";
import { dateText, errorText, hasText, t } from "../i18n.ts";
import { Buttons, Field, useSave } from "../people/editing.tsx";
import type { PersonListItem } from "../people/PeopleScreen.tsx";
import { BulkBar, type Deleted } from "./BulkBar.tsx";
import { DataTable, type Column } from "./DataTable.tsx";
import { PersonPicker } from "./PersonPicker.tsx";
import { HelpButton } from "../help/HelpButton.tsx";
import { ResearchReconcile } from "./ResearchReconcile.tsx";
import { readLimits, saveLimits, tooRecent, withoutDateOrPlace, type RecentLimits } from "./researchFilters.ts";
import { NoteField } from "../notes/NoteText.tsx";
import { noteSource, plainNote } from "../notes/format.ts";

import { byStatusThen, DONE, LayoutSwitch, StatusPicker, STATUSES, TaskBoard, useTaskPrefs } from "./taskViews.tsx";
export { STATUSES };
const EVENT_TYPES = ["BIRT", "BAPM", "MARR", "MARB", "MARC", "DIV", "DEAT", "BURI", "CENS", "MILI", "WILL", "PROB", "RESI", "OCCU", "EVEN"];

export interface Task {
  id: string;
  /** L'acte visé, quand la recherche en a un. */
  eventId: string | null;
  /** Le dépôt choisi, et celui retenu pour la feuille de route. */
  repositoryId: string | null;
  repository: { id: string; name: string } | null;
  commune: string | null;
  priority: number;
  personId: string | null;
  familyId: string | null;
  people: { id: string; name: string }[];
  sosa: number | null;
  eventType: string | null;
  expectedDate: string | null;
  expectedDateText: string | null;
  expectedDateSort: string | null;
  departmentCode: string | null;
  whereToSearch: string | null;
  register: string | null;
  estimatedView: string | null;
  registerReliability: number | null;
  landmark: string | null;
  url: string | null;
  toCompare: string | null;
  origin: string | null;
  status: string;
  foundCallNumber: string | null;
  resultSourceId: string | null;
  resultSourceTitle: string | null;
  notes: string | null;
  isPrivate: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Première ligne utile de la note (les lignes « Projet : », « Type : »… de l'import Heredis sont sautées). */
export const noteSummary = (notes: string | null, max = 90) => {
  const line = plainNote(notes)
    .split("\n")
    .map((l) => l.trim())
    .find((l) => l && !/^(Projet|Type|Référence) : /.test(l));
  return line && line.length > max ? `${line.slice(0, max - 1)}…` : (line ?? "");
};

/** Ce que l'on cherche : l'acte, et sinon le début de la note (recherches importées de Heredis). */
const subjectOf = (task: Task) => [eventLabel(task.eventType), noteSummary(task.notes)].filter(Boolean).join(" — ");

export const eventLabel = (type: string | null) => {
  if (!type) return "";
  const key = `event.${type}`;
  return hasText(key) ? t(key) : type;
};
const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Les personnes concernées, chacune cliquable. */
export function People({ people, onOpenPerson }: { people: { id: string; name: string }[]; onOpenPerson: (id: string) => void }) {
  return (
    <>
      {people.map((p, i) => (
        <span key={p.id}>
          {i > 0 && t("common.and")}
          <button type="button" className="link" onClick={() => onOpenPerson(p.id)}>
            {p.name || "?"}
          </button>
        </span>
      ))}
    </>
  );
}

/** Filtre par statut : une case par statut, avec son nombre si `counts` est donné. */
export function StatusFilter({
  value,
  onChange,
  labels = "research",
  counts,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  labels?: "research" | "corrections";
  counts?: Record<string, number>;
}) {
  const label = (s: string) => (labels === "corrections" ? t(`corrections.status.${s}` as "corrections.status.todo") : t(`record.task.${s}` as "record.task.todo"));
  return (
    <fieldset className="status-filter">
      <legend className="visually-hidden">{t("research.status")}</legend>
      {STATUSES.map((s) => (
        <label key={s} className={`chip task-${s} ${value.includes(s) ? "on" : "off"}`}>
          <input type="checkbox" checked={value.includes(s)} onChange={(e) => onChange(e.target.checked ? [...value, s] : value.filter((x) => x !== s))} />
          {label(s)}
          {counts && <span className="count"> {counts[s] ?? 0}</span>}
        </label>
      ))}
    </fieldset>
  );
}

/** Choix « sans département » du filtre. */
export const NO_DEPARTMENT = "-";

export function ResearchScreen({ initialDepartment, canEdit, onOpenPerson }: { initialDepartment?: string; canEdit: boolean; onOpenPerson: (id: string) => void }) {
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [version, setVersion] = useState(0);
  const [query, setQuery] = useState("");
  // Ce qui reste à faire ; « Terminées » ajoute les autres.
  const [statuses, setStatuses] = useState<string[]>(["todo", "in_progress"]);
  const [prefs, setPrefs] = useTaskPrefs("research");
  const [department, setDepartment] = useState(initialDepartment ?? "");
  const [eventType, setEventType] = useState("");
  const [editing, setEditing] = useState<Task | "new" | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [deleted, setDeleted] = useState<Deleted | null>(null);
  const [reconciling, setReconciling] = useState(false);
  /** Filtre « où en est-on » : toutes, celles à chercher en ligne, sans date ni lieu, trop récentes. */
  const [focus, setFocus] = useState<"" | "online" | "noDateNoPlace" | "tooRecent">("");
  const [limits, setLimitsState] = useState<RecentLimits>(readLimits);
  const setLimits = (l: RecentLimits) => {
    setLimitsState(l);
    saveLimits(l);
  };

  useEffect(() => {
    api<Task[]>("GET", "/api/research")
      .then(setTasks)
      .catch((e) => setError(errorText(e)));
  }, [version]);
  const refresh = () => setVersion((v) => v + 1);

  const departments = useMemo(() => [...new Set((tasks ?? []).map((r) => r.departmentCode).filter((d): d is string => Boolean(d)))].sort(), [tasks]);
  const counts = useMemo(() => {
    const n: Record<string, number> = {};
    for (const r of tasks ?? []) n[r.status] = (n[r.status] ?? 0) + 1;
    return n;
  }, [tasks]);
  const matching = useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    return (tasks ?? []).filter(
      (r) =>
        statuses.includes(r.status) &&
        (!department || (r.departmentCode ?? NO_DEPARTMENT) === department) &&
        (!eventType || r.eventType === eventType) &&
        (focus === "" ||
          (focus === "noDateNoPlace" && withoutDateOrPlace(r)) ||
          (focus === "tooRecent" && tooRecent(r, limits)) ||
          (focus === "online" && !withoutDateOrPlace(r) && !tooRecent(r, limits))) &&
        words.every((w) => fold([r.people.map((p) => p.name).join(" "), r.whereToSearch, r.register, r.notes, r.landmark, r.toCompare, r.foundCallNumber].join(" ")).includes(w)),
    );
  }, [tasks, query, statuses, department, eventType, focus, limits]);
  // Tri par défaut : statut (terminées en dernier), puis priorité, puis ancienneté.
  const shown = useMemo(
    () =>
      [...matching].sort(byStatusThen<Task>((a, b) => a.priority - b.priority || a.createdAt.localeCompare(b.createdAt))),
    [matching],
  );

  if (error) return <p className="error">{error}</p>;
  if (!tasks) return <p className="hint">{t("common.loading")}</p>;
  const statusLabel = (s: string) => t(`record.task.${s}` as "record.task.todo");
  const chosen = shown.filter((r) => checked.has(r.id)).map((r) => r.id);

  const setStatus = async (task: Task, status: string) => {
    try {
      await api("PATCH", `/api/research/${task.id}`, { status });
      setTasks((list) => list?.map((r) => (r.id === task.id ? { ...r, status, updatedAt: new Date().toISOString() } : r)) ?? null);
    } catch (e) {
      setError(errorText(e));
    }
  };
  const afterDelete = (result: Deleted) => {
    setNotice("");
    setDeleted(result);
    setEditing(null);
    setChecked(new Set());
    refresh();
  };
  const removeOne = async (task: Task) => {
    if (!confirm(t("research.confirmDelete"))) return;
    try {
      afterDelete(await api<Deleted>("POST", "/api/research/delete", { ids: [task.id] }));
    } catch (e) {
      setNotice(errorText(e));
    }
  };
  /** Les « trouvées » seulement ; le nombre vient du serveur, au moment de confirmer. */
  const removeFound = async () => {
    try {
      const { count } = await api<{ count: number }>("POST", "/api/research/purge", { statuses: ["found"], dryRun: true });
      if (count === 0) return refresh();
      if (!confirm(t("research.deleteFoundConfirm", { count }))) return;
      afterDelete(await api<Deleted>("POST", "/api/research/purge", { statuses: ["found"] }));
    } catch (e) {
      setNotice(errorText(e));
    }
  };
  const undoDelete = async () => {
    if (!deleted?.revisionId) return;
    try {
      await api("POST", `/api/revisions/${deleted.revisionId}/undo`, {});
      setNotice(t("research.deleteUndone", { count: deleted.count }));
    } catch (e) {
      setNotice(errorText(e));
    }
    setDeleted(null);
    refresh();
  };
  const allDone = [...DONE].every((s) => statuses.includes(s));
  const doneCount = [...DONE].reduce((n, s) => n + (counts[s] ?? 0), 0);
  const generate = async () => {
    setNotice("");
    try {
      refresh();
      const { count } = await api<{ count: number }>("POST", "/api/research/generate", { dryRun: true });
      if (count === 0) return setNotice(t("research.generateNone"));
      if (!confirm(t("research.generateConfirm", { count }))) return;
      const done = await api<{ count: number }>("POST", "/api/research/generate", {});
      setNotice(t("research.generated", { count: done.count }));
      refresh();
    } catch (e) {
      setError(errorText(e));
    }
  };

  const columns: Column<Task>[] = [
    { key: "priority", label: t("research.priority"), sort: (r) => r.priority, render: (r) => r.priority, className: "narrow center" },
    { key: "sosa", label: t("research.sosa"), sort: (r) => r.sosa, render: (r) => r.sosa ?? "", className: "narrow center" },
    { key: "who", label: t("research.who"), sort: (r) => r.people.map((p) => p.name).join(" "), render: (r) => <People people={r.people} onOpenPerson={onOpenPerson} /> },
    { key: "event", label: t("research.event"), sort: (r) => subjectOf(r), render: (r) => <span title={r.notes ?? undefined}>{subjectOf(r)}</span>, className: "subject" },
    { key: "date", label: t("research.expectedDate"), sort: (r) => r.expectedDateSort, render: (r) => (r.expectedDate ? dateText(r.expectedDate, false) : r.expectedDateText) ?? "" },
    { key: "where", label: t("research.whereToSearch"), sort: (r) => r.whereToSearch, render: (r) => r.whereToSearch ?? "" },
    { key: "dep", label: t("research.department"), sort: (r) => r.departmentCode, render: (r) => r.departmentCode ?? "", className: "narrow center" },
    { key: "register", label: t("research.register"), sort: (r) => r.register, render: (r) => [r.register, r.estimatedView && t("research.viewShort", { view: r.estimatedView })].filter(Boolean).join(" · ") },
    {
      key: "status",
      label: t("research.status"),
      sort: (r) => STATUSES.indexOf(r.status as "todo"),
      render: (r) => <StatusPicker status={r.status} canEdit={canEdit} label={statusLabel} onChange={(s) => void setStatus(r, s)} />,
    },
    {
      key: "tools",
      label: "",
      render: (r) => (
        <span className="row-tools">
          {r.url && /^https?:\/\//i.test(r.url) && (
            <a href={r.url} target="_blank" rel="noopener noreferrer" title={t("research.openUrl")} aria-label={t("research.openUrl")}>
              <IconExternalLink size={16} />
            </a>
          )}
          {canEdit && (
            <button type="button" className="icon-button" onClick={() => setEditing(r)} title={t("edit.edit")} aria-label={t("edit.edit")}>
              <IconPencil size={15} />
            </button>
          )}
          {canEdit && (
            <button type="button" className="icon-button" onClick={() => void removeOne(r)} title={t("research.delete")} aria-label={t("research.delete")}>
              <IconTrash size={15} />
            </button>
          )}
        </span>
      ),
    },
  ];

  return (
    <div className="card tracking">
      <div className="tracking-head">
        <h1>
          {t("nav.research")} <HelpButton topic="research" />
        </h1>
        <span className="hint">
          {t("research.count", { shown: shown.filter((r) => !withoutDateOrPlace(r)).length, total: tasks.filter((r) => !withoutDateOrPlace(r)).length })}
          {tasks.some(withoutDateOrPlace) && <> {t("research.countUndated", { count: tasks.filter(withoutDateOrPlace).length })}</>}
        </span>
        {canEdit && (
          <span className="tracking-actions">
            {!isLimitedToBranch() && <>
            <button type="button" className="secondary" onClick={() => void generate()} title={t("research.generateHint")}>
              <IconRefresh size={16} /> {t("research.generate")}
            </button>
            <button type="button" className="secondary" onClick={() => setReconciling(true)} title={t("research.reconcileHint")}>
              <IconChecks size={16} /> {t("research.reconcile")}
            </button>
            <button type="button" className="secondary" disabled={!counts.found} onClick={() => void removeFound()} title={t("research.deleteFoundHint")}>
              <IconTrash size={16} /> {t("research.deleteFound", { count: counts.found ?? 0 })}
            </button>
            </>}
            <button type="button" className="primary" onClick={() => setEditing("new")}>
              <IconPlus size={16} /> {t("research.new")}
            </button>
          </span>
        )}
      </div>
      {reconciling && (
        <ResearchReconcile
          onOpenPerson={onOpenPerson}
          onClose={() => setReconciling(false)}
          onDone={(count) => {
            setReconciling(false);
            setNotice(t("research.reconciled", { count }));
            refresh();
          }}
        />
      )}
      <details className="how-it-works">
        <summary>{t("common.howItWorks")}</summary>
        <p>{t("research.how")}</p>
      </details>
      {notice && <p className="notice">{notice}</p>}
      {deleted && (
        <p className="notice" role="status">
          {t("research.deleted", { count: deleted.count })}{" "}
          {deleted.revisionId && !isLimitedToBranch() && (
            <button type="button" className="link" onClick={() => void undoDelete()}>
              {t("research.deleteUndo")}
            </button>
          )}
        </p>
      )}
      {editing && (
        <TaskForm
          key={editing === "new" ? "new" : editing.id}
          task={editing === "new" ? null : editing}
          onDone={() => {
            setEditing(null);
            refresh();
          }}
          onCancel={() => setEditing(null)}
          onDelete={editing === "new" ? undefined : () => void removeOne(editing)}
        />
      )}
      <div className="filters">
        <label className="people-search">
          <IconSearch size={18} />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("research.search")} aria-label={t("research.search")} />
        </label>
        <StatusFilter value={statuses} onChange={setStatuses} counts={counts} />
        <button
          type="button"
          className={`chip filter-chip${allDone ? " on" : ""}`}
          aria-pressed={allDone}
          title={t("research.doneHint")}
          onClick={() => setStatuses(allDone ? statuses.filter((s) => !DONE.has(s)) : [...new Set([...statuses, ...DONE])])}
        >
          {t("research.done")} {doneCount}
        </button>
        <select value={eventType} onChange={(e) => setEventType(e.target.value)} aria-label={t("research.event")}>
          <option value="">{t("research.allEvents")}</option>
          {EVENT_TYPES.filter((e) => tasks.some((r) => r.eventType === e)).map((e) => (
            <option key={e} value={e}>
              {eventLabel(e)}
            </option>
          ))}
        </select>
        <select value={department} onChange={(e) => setDepartment(e.target.value)} aria-label={t("research.department")}>
          <option value="">{t("research.allDepartments")}</option>
          {(tasks.some((r) => !r.departmentCode) || department === NO_DEPARTMENT) && <option value={NO_DEPARTMENT}>{t("dashboard.noDepartment")}</option>}
          {departments.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <select value={focus} onChange={(e) => setFocus(e.target.value as typeof focus)} aria-label={t("research.focus")}>
          <option value="">{t("research.focus.all")}</option>
          <option value="online">{t("research.focus.online")}</option>
          <option value="noDateNoPlace">{t("research.focus.noDateNoPlace")}</option>
          <option value="tooRecent">{t("research.focus.tooRecent")}</option>
        </select>
        {(focus === "tooRecent" || focus === "online") && (
          <span className="recent-limits">
            {(["birth", "marriage", "death"] as const).map((k) => (
              <label key={k}>
                {t(`research.limit.${k}`)}{" "}
                <input
                  type="number"
                  min={0}
                  max={200}
                  value={limits[k]}
                  onChange={(e) => setLimits({ ...limits, [k]: Math.max(0, Math.min(200, Number(e.target.value) || 0)) })}
                />{" "}
                {t("research.limit.years")}
              </label>
            ))}
          </span>
        )}
        <LayoutSwitch value={prefs.layout} onChange={(layout) => setPrefs({ layout })} />
      </div>
      {prefs.layout === "board" ? (
        <TaskBoard
          rows={shown}
          statusLabel={statusLabel}
          canEdit={canEdit}
          onMove={(r, s) => void setStatus(r, s)}
          empty={t("tasks.emptyColumn")}
          hidden={Object.fromEntries(STATUSES.filter((s) => !statuses.includes(s)).map((s) => [s, counts[s] ?? 0]))}
          card={(r) => (
            <>
              <div className="task-card-head">
                <span className={`priority-badge p${r.priority}`} title={t(`research.priority.${r.priority}` as "research.priority.1")}>
                  {r.priority}
                </span>
                <strong>
                  <People people={r.people} onOpenPerson={onOpenPerson} />
                </strong>
                {canEdit && (
                  <button type="button" className="icon-button" onClick={() => setEditing(r)} title={t("edit.edit")} aria-label={t("edit.edit")}>
                    <IconPencil size={14} />
                  </button>
                )}
              </div>
              <p>{subjectOf(r)}</p>
              <p className="hint">
                {[(r.expectedDate ? dateText(r.expectedDate, false) : r.expectedDateText) ?? "", r.whereToSearch, r.departmentCode && `(${r.departmentCode})`, r.register].filter(Boolean).join(" · ")}
              </p>
            </>
          )}
        />
      ) : (
        <DataTable
          rows={shown}
          columns={columns}
          selection={canEdit ? { ids: checked, onChange: setChecked } : undefined}
          selectedId={editing && editing !== "new" ? editing.id : null}
          empty={tasks.length === 0 ? t("research.empty") : t("research.noneShown")}
        />
      )}
      {canEdit && prefs.layout === "list" && (
        <BulkBar
          endpoint="/api/research"
          ids={chosen}
          labels="research"
          withPriority
          onDone={(result) => {
            if (result) return afterDelete(result);
            setChecked(new Set());
            refresh();
          }}
          onClear={() => setChecked(new Set())}
        />
      )}
    </div>
  );
}

const asText = (v: string | null | undefined) => v ?? "";

function TaskForm({ task, onDone, onCancel, onDelete }: { task: Task | null; onDone: () => void; onCancel: () => void; onDelete?: () => void }) {
  const [person, setPerson] = useState<PersonListItem | null>(null);
  const [repositories, setRepositories] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => void api<{ id: string; name: string }[]>("GET", "/api/repositories").then(setRepositories, () => setRepositories([])), []);
  const [d, setD] = useState({
    repositoryId: asText(task?.repositoryId),
    priority: task?.priority ?? 3,
    eventType: asText(task?.eventType),
    expectedDate: asText(task?.expectedDate),
    whereToSearch: asText(task?.whereToSearch),
    departmentCode: asText(task?.departmentCode),
    register: asText(task?.register),
    estimatedView: asText(task?.estimatedView),
    registerReliability: task?.registerReliability === null || task?.registerReliability === undefined ? "" : String(task.registerReliability),
    landmark: asText(task?.landmark),
    url: asText(task?.url),
    toCompare: asText(task?.toCompare),
    status: task?.status ?? "todo",
    foundCallNumber: asText(task?.foundCallNumber),
    notes: noteSource(asText(task?.notes)),
    isPrivate: task?.isPrivate ?? false,
  });
  const set = (patch: Partial<typeof d>) => setD({ ...d, ...patch });
  const { busy, error, run } = useSave(onDone);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!task && !person) return;
    const body = { ...d, registerReliability: d.registerReliability === "" ? null : Number(d.registerReliability) };
    void run(async () => (task ? api("PATCH", `/api/research/${task.id}`, body) : api("POST", "/api/research", { ...body, personId: person!.id })));
  };

  return (
    <form className="edit-form tracking-form" onSubmit={submit}>
      <h2>{task ? t("research.edit") : t("research.new")}</h2>
      <div className="form-grid">
        <Field label={t("research.who")} wide>
          {task ? <p className="picked">{task.people.map((p) => p.name).join(t("common.and"))}</p> : <PersonPicker value={person} onChange={setPerson} />}
        </Field>
        <Field label={t("research.event")}>
          <select value={d.eventType} onChange={(e) => set({ eventType: e.target.value })}>
            <option value="">—</option>
            {EVENT_TYPES.map((e) => (
              <option key={e} value={e}>
                {eventLabel(e)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("research.expectedDate")}>
          <input value={d.expectedDate} onChange={(e) => set({ expectedDate: e.target.value })} placeholder={t("research.expectedDateHint")} />
        </Field>
        <Field label={t("research.priority")}>
          <select value={d.priority} onChange={(e) => set({ priority: Number(e.target.value) })}>
            {[1, 2, 3, 4, 5].map((p) => (
              <option key={p} value={p}>
                {t(`research.priority.${p}` as "research.priority.1")}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("research.status")}>
          <select value={d.status} onChange={(e) => set({ status: e.target.value })}>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`record.task.${s}` as "record.task.todo")}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("research.whereToSearch")}>
          <input value={d.whereToSearch} onChange={(e) => set({ whereToSearch: e.target.value })} />
        </Field>
        <Field label={t("research.department")}>
          <input value={d.departmentCode} onChange={(e) => set({ departmentCode: e.target.value })} maxLength={3} inputMode="text" />
        </Field>
        <Field label={t("roadmap.repository")}>
          <select value={d.repositoryId} onChange={(e) => set({ repositoryId: e.target.value })}>
            <option value="">{t("roadmap.automatic")}</option>
            {repositories.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("research.register")}>
          <input value={d.register} onChange={(e) => set({ register: e.target.value })} />
        </Field>
        <Field label={t("research.estimatedView")}>
          <input value={d.estimatedView} onChange={(e) => set({ estimatedView: e.target.value })} />
        </Field>
        <Field label={t("research.reliability")}>
          <select value={d.registerReliability} onChange={(e) => set({ registerReliability: e.target.value })}>
            <option value="">—</option>
            {[3, 2, 1, 0].map((q) => (
              <option key={q} value={q}>
                {t(`quality.${q}` as "quality.3")}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("research.landmark")}>
          <input value={d.landmark} onChange={(e) => set({ landmark: e.target.value })} />
        </Field>
        <Field label={t("research.url")} wide>
          <input type="url" value={d.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://" />
        </Field>
        <Field label={t("research.toCompare")} wide>
          <textarea rows={2} value={d.toCompare} onChange={(e) => set({ toCompare: e.target.value })} />
        </Field>
        <Field label={t("research.foundCallNumber")}>
          <input value={d.foundCallNumber} onChange={(e) => set({ foundCallNumber: e.target.value })} />
        </Field>
        {task?.origin && (
          <Field label={t("research.origin")}>
            <p className="picked">{task.origin}</p>
          </Field>
        )}
        <NoteField label={t("research.notes")} value={d.notes} onChange={(notes) => set({ notes })} rows={3} />
        <label className="checkbox wide">
          <input type="checkbox" checked={d.isPrivate} onChange={(e) => set({ isPrivate: e.target.checked })} /> {t("research.private")}
        </label>
      </div>
      {!task && !person && <p className="hint">{t("research.choosePerson")}</p>}
      {error && <p className="error">{error}</p>}
      <Buttons busy={busy} onCancel={onCancel} onDelete={onDelete} deleteLabel={t("research.delete")} />
    </form>
  );
}
