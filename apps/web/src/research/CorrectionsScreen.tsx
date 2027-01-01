/**
 * Écran « Corrections » : les anomalies et erreurs à corriger dans l'arbre
 * (problème, correction proposée, référence, vérification, statut). Tri par
 * colonne, filtre par statut, recherche dans le texte. Le propriétaire et les
 * éditeurs ajoutent, modifient et changent le statut dans le tableau, ligne par
 * ligne ou pour toutes les lignes cochées.
 *
 * Comme le tableau des tâches de Gramps Web (taskViews.tsx) : liste ou tableau
 * par statut (glisser une carte change son statut), tri par statut, les
 * terminées masquées seules après quelques jours, et le problème et la
 * correction proposée modifiables sur place, d'un clic.
 */
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { IconArrowBackUp, IconPencil, IconPlus, IconSearch, IconShieldCheck, IconTrash } from "@tabler/icons-react";
import { api, isLimitedToBranch } from "../api.ts";
import { dayText, errorText, localeTag, t, type TextKey } from "../i18n.ts";
import { Buttons, Field, useSave } from "../people/editing.tsx";
import type { PersonListItem } from "../people/PeopleScreen.tsx";
import { BulkBar } from "./BulkBar.tsx";
import { MissingVitals } from "./MissingVitals.tsx";
import { PurgeDone } from "./PurgeDone.tsx";
import { DataTable, type Column } from "./DataTable.tsx";
import { PersonPicker } from "./PersonPicker.tsx";
import { eventLabel, People, StatusFilter } from "./ResearchScreen.tsx";
import { byStatusThen, DoneHiding, InlineText, isOldDone, LayoutSwitch, StatusPicker, STATUSES, TaskBoard, useTaskPrefs } from "./taskViews.tsx";
import { HelpButton } from "../help/HelpButton.tsx";

interface Correction {
  id: string;
  people: { id: string; name: string }[];
  sosa: number | null;
  eventType: string | null;
  eventDate: string | null;
  subject: string | null;
  problem: string;
  proposedFix: string | null;
  reference: string | null;
  checkedOn: string | null;
  note: string | null;
  /** L'IA (nom de son jeton) qui a donné le statut, et quand ; null : une personne. */
  statusBy: string | null;
  statusAt: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
}

const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function CorrectionsScreen({ canEdit, onOpenPerson, onOpenChecks }: { canEdit: boolean; onOpenPerson: (id: string) => void; onOpenChecks?: () => void }) {
  const [list, setList] = useState<Correction[] | null>(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const [query, setQuery] = useState("");
  // Tous les statuts : les terminées anciennes sont masquées par le réglage « Terminées ».
  const [statuses, setStatuses] = useState<string[]>([...STATUSES]);
  const [prefs, setPrefs] = useTaskPrefs("corrections");
  const [showOld, setShowOld] = useState(false);
  const [editing, setEditing] = useState<Correction | "new" | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [purging, setPurging] = useState(false);

  useEffect(() => {
    api<Correction[]>("GET", "/api/corrections")
      .then(setList)
      .catch((e) => setError(errorText(e)));
  }, [version]);
  const matching = useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    return (list ?? []).filter(
      (c) => statuses.includes(c.status) && words.every((w) => fold([c.people.map((p) => p.name).join(" "), c.subject, c.problem, c.proposedFix, c.reference, c.checkedOn, c.note, c.statusBy].join(" ")).includes(w)),
    );
  }, [list, query, statuses]);
  const oldCount = matching.filter((c) => isOldDone(c, prefs.hideDays)).length;
  // Tri par défaut : statut (terminées en dernier), puis ordre d'arrivée.
  const shown = useMemo(
    () => matching.filter((c) => showOld || !isOldDone(c, prefs.hideDays)).sort(byStatusThen<Correction>((a, b) => a.createdAt.localeCompare(b.createdAt))),
    [matching, showOld, prefs.hideDays],
  );

  if (error) return <p className="error">{error}</p>;
  if (!list) return <p className="hint">{t("common.loading")}</p>;
  const chosen = shown.filter((c) => checked.has(c.id)).map((c) => c.id);

  const setStatus = async (c: Correction, status: string) => {
    try {
      await api("PATCH", `/api/corrections/${c.id}`, { status });
      setList((l) => l?.map((x) => (x.id === c.id ? { ...x, status, statusBy: null, statusAt: null, updatedAt: new Date().toISOString() } : x)) ?? null);
    } catch (e) {
      setError(errorText(e));
    }
  };
  /** Défait ce que l'IA a changé à cette correction. */
  const undoAi = async (c: Correction) => {
    try {
      await api("POST", `/api/corrections/${c.id}/undo`, {});
      setVersion((v) => v + 1);
    } catch (e) {
      setError(errorText(e));
    }
  };
  const statusNote = (c: Correction) => <StatusNote correction={c} onUndo={canEdit ? () => void undoAi(c) : undefined} />;
  /** Le problème ou la correction proposée, modifié sur place. */
  const saveText = async (c: Correction, field: "problem" | "proposedFix", value: string) => {
    try {
      await api("PATCH", `/api/corrections/${c.id}`, { [field]: value });
      setList((l) => l?.map((x) => (x.id === c.id ? { ...x, [field]: value, updatedAt: new Date().toISOString() } : x)) ?? null);
    } catch (e) {
      setError(errorText(e));
    }
  };
  const statusLabel = (s: string) => t(`corrections.status.${s}` as "corrections.status.todo");

  const columns: Column<Correction>[] = [
    { key: "who", label: t("research.who"), sort: (c) => c.people.map((p) => p.name).join(" "), render: (c) => <People people={c.people} onOpenPerson={onOpenPerson} /> },
    { key: "about", label: t("corrections.about"), sort: (c) => c.subject ?? eventLabel(c.eventType), render: (c) => [c.subject, c.eventType && [eventLabel(c.eventType), c.eventDate].filter(Boolean).join(" ")].filter(Boolean).join(" · ") },
    { key: "problem", label: t("corrections.problem"), sort: (c) => c.problem, render: (c) => <InlineText value={c.problem} canEdit={canEdit} onSave={(v) => saveText(c, "problem", v)} />, className: "wide-cell" },
    { key: "fix", label: t("corrections.proposedFix"), sort: (c) => c.proposedFix, render: (c) => <InlineText value={c.proposedFix ?? ""} canEdit={canEdit} onSave={(v) => saveText(c, "proposedFix", v)} />, className: "wide-cell" },
    { key: "reference", label: t("corrections.reference"), sort: (c) => c.reference, render: (c) => c.reference ?? "" },
    { key: "checked", label: t("corrections.checkedOn"), sort: (c) => c.checkedOn, render: (c) => dayText(c.checkedOn ?? "") },
    {
      key: "status",
      label: t("research.status"),
      sort: (c) => STATUSES.indexOf(c.status as "todo"),
      render: (c) => (
        <>
          <StatusPicker status={c.status} canEdit={canEdit} label={statusLabel} onChange={(s) => void setStatus(c, s)} />
          {statusNote(c)}
        </>
      ),
      className: "status-cell",
    },
    {
      key: "tools",
      label: "",
      render: (c) =>
        canEdit ? (
          <button type="button" className="icon-button" onClick={() => setEditing(c)} title={t("edit.edit")} aria-label={t("edit.edit")}>
            <IconPencil size={15} />
          </button>
        ) : null,
    },
  ];

  return (
    <div className="card tracking">
      <div className="tracking-head">
        <h1>
          {t("nav.corrections")} <HelpButton topic="corrections" />
        </h1>
        <span className="hint">{t("corrections.count", { shown: shown.length, total: list.length })}</span>
        {canEdit && (
          <span className="tracking-actions">
            {onOpenChecks && (
              <button type="button" className="secondary" onClick={onOpenChecks} title={t("corrections.checksHint")}>
                <IconShieldCheck size={16} /> {t("nav.checks")}
              </button>
            )}
            {!isLimitedToBranch() && (
              <button type="button" className="secondary" onClick={() => setPurging(true)} title={t("purge.hint")}>
                <IconTrash size={16} /> {t("purge.open")}
              </button>
            )}
            <button type="button" className="primary" onClick={() => setEditing("new")}>
              <IconPlus size={16} /> {t("corrections.new")}
            </button>
          </span>
        )}
      </div>
      {purging && (
        <PurgeDone
          endpoint="/api/corrections"
          labels="corrections"
          onClose={() => setPurging(false)}
          onDone={() => {
            setPurging(false);
            setChecked(new Set());
            setVersion((v) => v + 1);
          }}
          onChoose={(ids) => {
            // Les lignes terminées, toutes visibles et cochées : on décoche celles à garder.
            setPurging(false);
            setQuery("");
            setStatuses(["found", "not_found"]);
            // Toutes les terminées, anciennes comprises, dans la liste où on les coche.
            setShowOld(true);
            setPrefs({ layout: "list" });
            setChecked(new Set(ids));
          }}
        />
      )}
      <details className="how-it-works">
        <summary>{t("common.howItWorks")}</summary>
        <p>{t("corrections.how")}</p>
      </details>
      {canEdit && <MissingVitals onOpenPerson={onOpenPerson} />}
      {editing && (
        <CorrectionForm
          key={editing === "new" ? "new" : editing.id}
          correction={editing === "new" ? null : editing}
          onDone={() => {
            setEditing(null);
            setVersion((v) => v + 1);
          }}
          onCancel={() => setEditing(null)}
        />
      )}
      <div className="filters">
        <label className="people-search">
          <IconSearch size={18} />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("corrections.search")} aria-label={t("corrections.search")} />
        </label>
        <StatusFilter value={statuses} onChange={setStatuses} labels="corrections" />
        <DoneHiding days={prefs.hideDays} onDays={(hideDays) => setPrefs({ hideDays })} hidden={oldCount} showing={showOld} onShow={setShowOld} />
        <LayoutSwitch value={prefs.layout} onChange={(layout) => setPrefs({ layout })} />
      </div>
      {prefs.layout === "board" ? (
        <TaskBoard
          rows={shown}
          statusLabel={statusLabel}
          canEdit={canEdit}
          onMove={(c, s) => void setStatus(c, s)}
          empty={t("tasks.emptyColumn")}
          card={(c) => (
            <>
              <div className="task-card-head">
                <strong>
                  <People people={c.people} onOpenPerson={onOpenPerson} />
                </strong>
                {canEdit && (
                  <button type="button" className="icon-button" onClick={() => setEditing(c)} title={t("edit.edit")} aria-label={t("edit.edit")}>
                    <IconPencil size={14} />
                  </button>
                )}
              </div>
              {(c.subject || c.eventType) && <p className="hint">{[c.subject, c.eventType && [eventLabel(c.eventType), c.eventDate].filter(Boolean).join(" ")].filter(Boolean).join(" · ")}</p>}
              <InlineText value={c.problem} canEdit={canEdit} onSave={(v) => saveText(c, "problem", v)} />
              {c.proposedFix && <p className="hint pre">→ {c.proposedFix}</p>}
              {statusNote(c)}
            </>
          )}
        />
      ) : (
        <DataTable
          rows={shown}
          columns={columns}
          selection={canEdit ? { ids: checked, onChange: setChecked } : undefined}
          selectedId={editing && editing !== "new" ? editing.id : null}
          empty={list.length === 0 ? t("corrections.empty") : t("research.noneShown")}
        />
      )}
      {canEdit && prefs.layout === "list" && (
        <BulkBar
          endpoint="/api/corrections"
          ids={chosen}
          labels="corrections"
          onDone={() => {
            setChecked(new Set());
            setVersion((v) => v + 1);
          }}
          onClear={() => setChecked(new Set())}
        />
      )}
    </div>
  );
}

/** Sous le statut : « Corrigée par Claude le … », la note, et de quoi l'annuler. */
function StatusNote({ correction: c, onUndo }: { correction: Correction; onUndo?: () => void }) {
  if (!c.note && !c.statusAt) return null;
  return (
    <div className="status-note">
      {c.statusAt && (
        <strong>
          {t(`corrections.by.${c.status}` as TextKey, {
            who: c.statusBy ?? t("corrections.byAi"),
            date: new Date(c.statusAt).toLocaleDateString(localeTag(), { day: "numeric", month: "long", year: "numeric" }),
          })}
        </strong>
      )}
      {c.note && <p className="pre">{c.note}</p>}
      {c.statusAt && onUndo && (
        <button type="button" className="link" onClick={onUndo} title={t("corrections.undoAiHint")}>
          <IconArrowBackUp size={14} /> {t("corrections.undoAi")}
        </button>
      )}
    </div>
  );
}

function CorrectionForm({ correction, onDone, onCancel }: { correction: Correction | null; onDone: () => void; onCancel: () => void }) {
  const [person, setPerson] = useState<PersonListItem | null>(null);
  const [d, setD] = useState({
    subject: correction?.subject ?? "",
    problem: correction?.problem ?? "",
    proposedFix: correction?.proposedFix ?? "",
    reference: correction?.reference ?? "",
    checkedOn: correction?.checkedOn ?? "",
    note: correction?.note ?? "",
    status: correction?.status ?? "todo",
  });
  const set = (patch: Partial<typeof d>) => setD({ ...d, ...patch });
  const { busy, error, run } = useSave(onDone);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if ((!correction && !person) || !d.problem.trim()) return;
    void run(async () => (correction ? api("PATCH", `/api/corrections/${correction.id}`, d) : api("POST", "/api/corrections", { ...d, personId: person!.id })));
  };
  const remove = correction
    ? () => {
        if (!confirm(t("corrections.confirmDelete"))) return;
        void run(async () => api("DELETE", `/api/corrections/${correction.id}`));
      }
    : undefined;
  return (
    <form className="edit-form tracking-form" onSubmit={submit}>
      <h2>{correction ? t("corrections.edit") : t("corrections.new")}</h2>
      <div className="form-grid">
        <Field label={t("research.who")} wide>
          {correction ? <p className="picked">{correction.people.map((p) => p.name).join(t("common.and")) || "—"}</p> : <PersonPicker value={person} onChange={setPerson} />}
        </Field>
        <Field label={t("corrections.subject")} wide>
          <input value={d.subject} onChange={(e) => set({ subject: e.target.value })} placeholder={t("corrections.subjectHint")} />
        </Field>
        <Field label={t("corrections.problem")} wide>
          <textarea rows={2} value={d.problem} onChange={(e) => set({ problem: e.target.value })} required />
        </Field>
        <Field label={t("corrections.proposedFix")} wide>
          <textarea rows={2} value={d.proposedFix} onChange={(e) => set({ proposedFix: e.target.value })} />
        </Field>
        <Field label={t("corrections.reference")}>
          <input value={d.reference} onChange={(e) => set({ reference: e.target.value })} />
        </Field>
        <Field label={t("corrections.checkedOn")}>
          <input value={d.checkedOn} onChange={(e) => set({ checkedOn: e.target.value })} placeholder={t("corrections.checkedOnHint")} />
        </Field>
        <Field label={t("corrections.note")} wide>
          <textarea rows={2} maxLength={1000} value={d.note} onChange={(e) => set({ note: e.target.value })} placeholder={t("corrections.noteHint")} />
        </Field>
        <Field label={t("research.status")}>
          <select value={d.status} onChange={(e) => set({ status: e.target.value })}>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`corrections.status.${s}` as "corrections.status.todo")}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {!correction && !person && <p className="hint">{t("research.choosePerson")}</p>}
      {error && <p className="error">{error}</p>}
      <Buttons busy={busy} onCancel={onCancel} onDelete={remove} deleteLabel={t("corrections.delete")} />
    </form>
  );
}
