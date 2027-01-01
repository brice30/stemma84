/**
 * Supprimer un foyer recensé, saisi en double par exemple. La confirmation montre la
 * date, la commune, l'adresse, les membres et la source, et signale une source sans
 * image. Seuls le foyer et ses lignes partent (serveur : census/delete.ts).
 *
 * HouseholdRemoval sert aussi aux Propositions de l'IA (delete_household).
 */
import { useEffect, useRef, useState } from "react";
import { IconTrash, IconX } from "@tabler/icons-react";
import { api } from "../api.ts";
import { ageText, dateText, errorText, t } from "../i18n.ts";

interface Removal {
  date: string;
  place: string | null;
  placeDetail: string | null;
  members: { name: string; age: string | null; relation: string | null }[];
  source: { title: string; callNumber: string | null; view: string | null; images: number } | null;
  /** Événements qui ne sont dans aucun autre foyer. */
  eventsLeftAlone: number;
}

/** Ce qui partirait, et les deux boutons. */
export function HouseholdRemoval({ id, busy, onConfirm, onCancel }: { id: string; busy: boolean; onConfirm: () => void; onCancel: () => void }) {
  const [data, setData] = useState<Removal | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<Removal>("GET", `/api/census/${encodeURIComponent(id)}/removal`).then(setData, (e: unknown) => setError(errorText(e)));
  }, [id]);
  const s = data?.source;
  return (
    <>
      {error && <p className="error">{error}</p>}
      {!data && !error && <p className="hint">{t("common.loading")}</p>}
      {data && (
        <>
          <table className="household-removal">
            <tbody>
              <tr>
                <th>{t("householdDelete.date")}</th>
                <td>{dateText(data.date) ?? data.date}</td>
              </tr>
              <tr>
                <th>{t("householdDelete.commune")}</th>
                <td>{data.place ?? "—"}</td>
              </tr>
              <tr>
                <th>{t("householdDelete.address")}</th>
                <td>{data.placeDetail ?? "—"}</td>
              </tr>
              <tr>
                <th>{t("householdDelete.members")}</th>
                <td>
                  <ul>
                    {data.members.map((m, i) => (
                      <li key={i}>{[m.name, m.relation, m.age && ageText(m.age)].filter(Boolean).join(", ")}</li>
                    ))}
                  </ul>
                </td>
              </tr>
              <tr>
                <th>{t("householdDelete.source")}</th>
                <td>
                  {s ? [s.title, s.callNumber && t("proposals.actCall", { call: s.callNumber }), s.view && t("proposals.actView", { view: s.view }), s.images > 0 && t("householdDelete.images", { count: s.images })].filter(Boolean).join(" · ") : t("householdDelete.noSource")}
                </td>
              </tr>
            </tbody>
          </table>
          {s?.images === 0 && <p className="notice warn">{t("householdDelete.noImage")}</p>}
          {data.eventsLeftAlone > 0 && <p className="notice warn">{t("householdDelete.alone", { count: data.eventsLeftAlone })}</p>}
          <p className="hint">{t("householdDelete.keeps")}</p>
        </>
      )}
      <div className="form-buttons">
        {data && (
          <button type="button" className="secondary danger" disabled={busy} onClick={onConfirm}>
            <IconTrash size={16} /> {t("householdDelete.confirm")}
          </button>
        )}
        <button type="button" className="secondary" disabled={busy} onClick={onCancel}>
          <IconX size={16} /> {t("common.cancel")}
        </button>
      </div>
    </>
  );
}

export function DeleteHouseholdButton({ id, onDeleted }: { id: string; onDeleted: (revisionId: string) => void }) {
  const [asked, setAsked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!asked) return;
    dialog.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setAsked(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [asked]);
  const remove = async () => {
    setBusy(true);
    setError("");
    try {
      const { revisionId } = await api<{ revisionId: string }>("DELETE", `/api/census/${encodeURIComponent(id)}`);
      setAsked(false);
      onDeleted(revisionId);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <p className="household-delete">
        <button type="button" className="secondary danger" onClick={() => setAsked(true)}>
          <IconTrash size={16} /> {t("householdDelete.button")}
        </button>
      </p>
      {asked && (
        <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && !busy && setAsked(false)}>
          <div className="modal card stack" role="dialog" aria-modal="true" aria-label={t("householdDelete.title")} tabIndex={-1} ref={dialog}>
            <h2>{t("householdDelete.title")}</h2>
            {error && <p className="error">{error}</p>}
            <HouseholdRemoval id={id} busy={busy} onConfirm={() => void remove()} onCancel={() => setAsked(false)} />
          </div>
        </div>
      )}
    </>
  );
}

/** « Foyer supprimé · Annuler » : `deleted` l'affiche, `view` le montre, `onUndone` recharge. */
export function useHouseholdUndo(onUndone: () => void) {
  const [revisionId, setRevisionId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const undo = async () => {
    try {
      await api("POST", `/api/revisions/${revisionId}/undo`, {});
      setMessage({ text: t("householdDelete.undone"), error: false });
      setRevisionId(null);
      onUndone();
    } catch (e) {
      setMessage({ text: errorText(e), error: true });
    }
  };
  const view = (
    <>
      {revisionId && (
        <p className="notice" role="status">
          {t("householdDelete.done")}{" "}
          <button type="button" className="link" onClick={() => void undo()}>
            {t("householdDelete.undo")}
          </button>
        </p>
      )}
      {message && <p className={message.error ? "error" : "notice"}>{message.text}</p>}
    </>
  );
  return {
    deleted: (id: string) => {
      setMessage(null);
      setRevisionId(id);
    },
    view,
  };
}
