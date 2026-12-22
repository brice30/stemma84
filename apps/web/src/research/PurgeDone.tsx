/**
 * « Purger… » des tableaux Recherches et Corrections, et de l'historique des
 * propositions de l'IA : supprime d'un coup les lignes terminées (trouvées ou
 * introuvables ; corrigées ou sans suite ; acceptées ou refusées),
 * toutes ou seulement celles qui n'ont pas bougé depuis un certain temps. Le
 * nombre de lignes concernées est montré avant de confirmer ; une ligne à faire
 * ou en cours n'est jamais supprimée. « Choisir dans le tableau » coche ces
 * lignes à la place : on décoche celles à garder, puis Supprimer dans la barre
 * des lignes cochées (BulkBar).
 *
 * Serveur : POST /api/research/purge, /api/corrections/purge et /api/proposals/purge
 * {statuses, olderThanDays, dryRun?} (routes/research.ts, routes/proposals.ts).
 */
import { useEffect, useState } from "react";
import { IconTrash, IconX } from "@tabler/icons-react";
import { api } from "../api.ts";
import { errorText, t } from "../i18n.ts";

/** Ancienneté proposée, en jours (0 : toutes). */
const AGES = [0, 30, 90, 180, 365] as const;

export function PurgeDone({
  endpoint,
  labels,
  onClose,
  onDone,
  onChoose,
}: {
  endpoint: string;
  labels: "research" | "corrections" | "proposals";
  onClose: () => void;
  onDone: () => void;
  /** Coche ces lignes dans le tableau, pour n'en supprimer que certaines (absent : pas de tableau). */
  onChoose?: (ids: string[]) => void;
}) {
  const DONE = labels === "proposals" ? ["accepted", "rejected"] : ["found", "not_found"];
  const [statuses, setStatuses] = useState<string[]>(DONE);
  const [days, setDays] = useState<number>(0);
  const [count, setCount] = useState<number | null>(null);
  const [ids, setIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const statusLabel = (s: string) =>
    labels === "proposals"
      ? t(`proposals.status.${s}` as "proposals.status.accepted")
      : labels === "corrections"
        ? t(`corrections.status.${s}` as "corrections.status.todo")
        : t(`record.task.${s}` as "record.task.todo");

  // Combien de lignes partiraient, recompté à chaque choix.
  useEffect(() => {
    setCount(null);
    if (statuses.length === 0) {
      setIds([]);
      return setCount(0);
    }
    let live = true;
    api<{ count: number; ids: string[] }>("POST", `${endpoint}/purge`, { statuses, olderThanDays: days, dryRun: true }).then(
      (r) => {
        if (!live) return;
        setCount(r.count);
        setIds(r.ids ?? []);
      },
      (e) => live && setError(errorText(e)),
    );
    return () => {
      live = false;
    };
  }, [endpoint, statuses, days]);

  const purge = async () => {
    if (!count || !confirm(t(labels === "proposals" ? "purge.confirmProposals" : "purge.confirm", { count }))) return;
    setBusy(true);
    setError("");
    try {
      await api("POST", `${endpoint}/purge`, { statuses, olderThanDays: days });
      onDone();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <section className="purge-panel" aria-label={t("purge.title")}>
      <div className="move-image-head">
        <strong>{t(labels === "proposals" ? "purge.titleProposals" : labels === "corrections" ? "purge.titleCorrections" : "purge.titleResearch")}</strong>
        <button type="button" className="icon-button" onClick={onClose} title={t("common.close")} aria-label={t("common.close")}>
          <IconX size={16} />
        </button>
      </div>
      <p className="hint">{t(labels === "proposals" ? "purge.introProposals" : "purge.intro")}</p>
      <div className="purge-choices">
        {DONE.map((s) => (
          <label key={s} className="check">
            <input type="checkbox" checked={statuses.includes(s)} onChange={(e) => setStatuses((list) => (e.target.checked ? [...list, s] : list.filter((x) => x !== s)))} />
            {statusLabel(s)}
          </label>
        ))}
        <label>
          {t("purge.age")}{" "}
          <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
            {AGES.map((d) => (
              <option key={d} value={d}>
                {d === 0 ? t("purge.ageAll") : t("purge.ageDays", { days: d })}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p>
        <button type="button" className="danger" disabled={busy || !count} onClick={() => void purge()}>
          <IconTrash size={16} /> {count === null ? t("common.loading") : t(labels === "proposals" ? "purge.buttonProposals" : "purge.button", { count })}
        </button>{" "}
        {onChoose && (
          <button type="button" className="secondary" disabled={busy || !count} onClick={() => onChoose(ids)} title={t("purge.chooseHint")}>
            {t("purge.choose")}
          </button>
        )}
      </p>
      {error && <p className="error">{error}</p>}
    </section>
  );
}
