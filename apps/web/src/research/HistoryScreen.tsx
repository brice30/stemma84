/**
 * Suivi → Historique : toutes les modifications de l'arbre, les plus récentes
 * d'abord, comme l'historique des révisions de Gramps Web. Une révision, c'est
 * tout ce qu'un enregistrement a changé d'un coup : qui, quand, d'où (saisie,
 * proposition de l'IA, annulation, synchronisation), et quelles fiches.
 *
 * Un clic sur une révision montre chaque fiche touchée, champ par champ (avant /
 * après), et permet de l'annuler. Si une fiche a changé depuis, l'annulation
 * propre n'est pas possible : on peut la forcer, en sachant que le changement
 * plus récent sera écrasé. Une annulation est elle-même une révision, qu'on peut
 * annuler pour revenir en arrière.
 *
 * HistoryList sert aussi dans la fiche d'une personne, limitée à ses changements.
 */
import { useCallback, useEffect, useState } from "react";
import { IconArrowBackUp, IconChevronDown, IconChevronRight } from "@tabler/icons-react";
import { api } from "../api.ts";
import { errorText, formatDateTime, t, type TextKey } from "../i18n.ts";
import { HelpButton } from "../help/HelpButton.tsx";
import { ChangeList, refText, type Ref, type RowChange } from "./ChangeList.tsx";

interface Revision {
  id: string;
  createdAt: string;
  username: string | null;
  kind: "edit" | "proposal" | "undo" | "sync";
  summary: string | null;
  undoes: string | null;
  undoneBy: string | null;
  count: number;
  subjects: (Ref & { table: string })[];
}
interface Detail extends Revision {
  changes: RowChange[];
  undo: { possible: true; conflicts: number } | { possible: false; reason: string };
}

function RevisionDetail({ id, canEdit, onOpenPerson, onUndone }: { id: string; canEdit: boolean; onOpenPerson?: (id: string) => void; onUndone: () => void }) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<Detail>("GET", `/api/revisions/${id}`)
      .then(setDetail)
      .catch((e: unknown) => setError(errorText(e)));
  }, [id]);
  if (error) return <p className="error">{error}</p>;
  if (!detail) return <p className="hint">{t("common.loading")}</p>;
  const undo = async (force: boolean) => {
    if (!confirm(t(force ? "history.confirmForce" : "history.confirmUndo"))) return;
    setBusy(true);
    setError("");
    try {
      await api("POST", `/api/revisions/${id}/undo`, { force });
      onUndone();
    } catch (e) {
      setError(errorText(e));
    }
    setBusy(false);
  };
  return (
    <div className="revision-detail">
      {detail.changes.length === 0 ? <p className="hint">{t("history.noVisibleChange")}</p> : <ChangeList changes={detail.changes} onOpenPerson={onOpenPerson} />}
      {canEdit &&
        (detail.undo.possible ? (
          detail.undo.conflicts === 0 ? (
            <button type="button" className="secondary" disabled={busy} onClick={() => void undo(false)}>
              <IconArrowBackUp size={16} /> {t("history.undo")}
            </button>
          ) : (
            <div className="notice">
              <p>{t("history.conflict", { count: detail.undo.conflicts })}</p>
              <button type="button" className="danger" disabled={busy} onClick={() => void undo(true)}>
                <IconArrowBackUp size={16} /> {t("history.force")}
              </button>
            </div>
          )
        ) : (
          <p className="hint">{t(`history.cannot.${detail.undo.reason}` as TextKey)}</p>
        ))}
      {error && <p className="error">{error}</p>}
    </div>
  );
}

/** Ce que l'IA a fait seule (statut des corrections) : le résumé est alors un code, traduit ici. */
const AI_ACTIONS = new Set(["close_corrections", "reopen_corrections"]);
const byAi = (r: Revision) => r.summary !== null && AI_ACTIONS.has(r.summary);

/** Ce qui désigne une révision dans la liste : le résumé de l'IA, ou les fiches touchées. */
function title(r: Revision): string {
  if (r.summary && !byAi(r)) return r.summary;
  const listed = r.subjects.map((s) => refText(s)).filter(Boolean);
  const more = r.count - listed.length;
  const names = listed.join(" · ") + (more > 0 ? ` ${t("history.andMore", { count: more })}` : "");
  return byAi(r) ? t(`history.${r.summary}` as TextKey, { count: r.count, names }) : names;
}

export function HistoryList({
  canEdit,
  personId,
  onOpenPerson,
  filters,
  onUndone,
}: {
  /** Après une annulation (la fiche affichée doit se recharger). */
  onUndone?: () => void;
  canEdit: boolean;
  personId?: string;
  onOpenPerson?: (id: string) => void;
  filters?: { user: string; from: string; to: string };
}) {
  const [items, setItems] = useState<Revision[] | null>(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const query = useCallback(
    (before?: string) => {
      const q = new URLSearchParams();
      if (personId) q.set("person", personId);
      if (filters?.user) q.set("user", filters.user);
      if (filters?.from) q.set("from", filters.from);
      if (filters?.to) q.set("to", filters.to);
      if (before) q.set("before", before);
      return `/api/revisions?${q.toString()}`;
    },
    [personId, filters?.user, filters?.from, filters?.to],
  );
  useEffect(() => {
    api<{ revisions: Revision[]; more: boolean }>("GET", query())
      .then((r) => {
        setItems(r.revisions);
        setMore(r.more);
      })
      .catch((e: unknown) => setError(errorText(e)));
  }, [query, version]);
  const loadMore = async () => {
    if (!items?.length) return;
    try {
      const r = await api<{ revisions: Revision[]; more: boolean }>("GET", query(items[items.length - 1]!.createdAt));
      setItems([...items, ...r.revisions]);
      setMore(r.more);
    } catch (e) {
      setError(errorText(e));
    }
  };

  if (error) return <p className="error">{error}</p>;
  if (!items) return <p className="hint">{t("common.loading")}</p>;
  if (items.length === 0) return <p className="hint">{t(personId ? "history.noneForPerson" : "history.none")}</p>;
  return (
    <>
      <ul className="revision-list">
        {items.map((r) => (
          <li key={r.id} className={`revision${r.undoneBy ? " undone" : ""}`}>
            <button type="button" className="revision-head" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)}>
              {open === r.id ? <IconChevronDown size={14} /> : <IconChevronRight size={14} />}
              <span className="revision-date">{formatDateTime(r.createdAt)}</span>
              <span className={`revision-kind kind-${byAi(r) ? "proposal" : r.kind}`}>{byAi(r) ? t("history.kind.ai") : t(`history.kind.${r.kind}` as TextKey)}</span>
              <span className="revision-title">{title(r)}</span>
              <span className="hint">
                {r.username ?? t("history.unknownUser")} · {t("history.records", { count: r.count })}
                {r.undoneBy && <> · {t("history.undone")}</>}
              </span>
            </button>
            {open === r.id && (
              <RevisionDetail
                id={r.id}
                canEdit={canEdit}
                onOpenPerson={onOpenPerson}
                onUndone={() => {
                  setOpen(null);
                  setVersion((v) => v + 1);
                  onUndone?.();
                }}
              />
            )}
          </li>
        ))}
      </ul>
      {more && (
        <button type="button" className="secondary small" onClick={() => void loadMore()}>
          {t("history.more")}
        </button>
      )}
    </>
  );
}

export function HistoryScreen({ canEdit, onOpenPerson }: { canEdit: boolean; onOpenPerson: (id: string) => void }) {
  const [users, setUsers] = useState<string[]>([]);
  const [user, setUser] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  useEffect(() => void api<string[]>("GET", "/api/revisions/users").then(setUsers, () => setUsers([])), []);
  return (
    <div className="card">
      <h1>
        {t("nav.revisions")} <HelpButton topic="history" />
      </h1>
      <p className="hint">{t("history.intro")}</p>
      <div className="filters">
        {users.length > 1 && (
          <select value={user} onChange={(e) => setUser(e.target.value)} aria-label={t("history.user")}>
            <option value="">{t("history.allUsers")}</option>
            {users.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        )}
        <label>
          {t("history.from")} <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          {t("history.to")} <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
      </div>
      <HistoryList canEdit={canEdit} onOpenPerson={onOpenPerson} filters={{ user, from, to }} />
    </div>
  );
}
