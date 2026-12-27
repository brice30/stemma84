/**
 * Barre d'actions groupées des tableaux Recherches et Corrections : elle
 * apparaît dès qu'une ligne est cochée et applique d'un coup un statut, une
 * priorité (recherches seulement) ou la suppression aux lignes cochées qui sont
 * affichées. Une ligne cochée puis cachée par un filtre n'est pas touchée.
 */
import { useState } from "react";
import { IconTrash, IconX } from "@tabler/icons-react";
import { api } from "../api.ts";
import { errorText, t } from "../i18n.ts";

const STATUSES = ["todo", "in_progress", "found", "not_found"] as const;

/** Réponse d'une suppression : combien de lignes, et la révision de l'historique qui les a supprimées. */
export interface Deleted {
  count: number;
  revisionId: string | null;
}

export function BulkBar({
  endpoint,
  ids,
  labels,
  withPriority = false,
  onDone,
  onClear,
}: {
  /** « /api/research » ou « /api/corrections ». */
  endpoint: string;
  /** Les lignes cochées et affichées. */
  ids: string[];
  labels: "research" | "corrections";
  withPriority?: boolean;
  /** Après l'action ; `deleted` : ce qui a été supprimé, et la révision à annuler pour le remettre. */
  onDone: (deleted?: Deleted) => void;
  onClear: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (ids.length === 0) return null;

  const statusLabel = (s: string) => (labels === "corrections" ? t(`corrections.status.${s}` as "corrections.status.todo") : t(`record.task.${s}` as "record.task.todo"));
  const apply = async (change: { status?: string; priority?: number; delete?: true }) => {
    if (change.delete && !confirm(t(labels === "corrections" ? "bulk.deleteConfirmCorrections" : "bulk.deleteConfirm", { count: ids.length }))) return;
    setBusy(true);
    setError("");
    try {
      const result = await api<Deleted>("POST", `${endpoint}/bulk`, { ids, ...change });
      onDone(change.delete ? result : undefined);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bulk-bar" role="region" aria-label={t("bulk.title")}>
      <strong>{t("bulk.selected", { count: ids.length })}</strong>
      <label>
        {t("bulk.setStatus")}
        <select
          value=""
          disabled={busy}
          onChange={(e) => {
            if (e.target.value) void apply({ status: e.target.value });
          }}
        >
          <option value="">—</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {statusLabel(s)}
            </option>
          ))}
        </select>
      </label>
      {withPriority && (
        <label>
          {t("bulk.setPriority")}
          <select
            value=""
            disabled={busy}
            onChange={(e) => {
              if (e.target.value) void apply({ priority: Number(e.target.value) });
            }}
          >
            <option value="">—</option>
            {[1, 2, 3, 4, 5].map((p) => (
              <option key={p} value={p}>
                {t(`research.priority.${p}` as "research.priority.1")}
              </option>
            ))}
          </select>
        </label>
      )}
      <button type="button" className="secondary danger" disabled={busy} onClick={() => void apply({ delete: true })}>
        <IconTrash size={15} /> {t("bulk.delete")}
      </button>
      <button type="button" className="link" onClick={onClear}>
        <IconX size={14} /> {t("bulk.clear")}
      </button>
      {error && <span className="error">{error}</span>}
    </div>
  );
}
