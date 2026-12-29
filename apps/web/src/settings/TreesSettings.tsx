/**
 * Réglages → Arbres (propriétaire) : plusieurs arbres sur le même serveur, sans
 * rien en commun que le compte du propriétaire. Un arbre supprimé est mis de
 * côté : on peut le remettre, ou l'effacer pour de bon.
 */
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "../api.ts";
import { errorText, formatDateTime, t } from "../i18n.ts";
import { openTree, readTrees, treeName, type TreeInfo, type TreeList } from "./trees.ts";

export function TreesSettings() {
  const [list, setList] = useState<TreeList | null>(null);
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [removing, setRemoving] = useState<{ url: string; name: string; erase: boolean; typed: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => readTrees().then(setList, (e) => setError(errorText(e))), []);
  useEffect(() => void load(), [load]);

  const act = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      await load();
      // Le choix de la barre du haut suit.
      dispatchEvent(new Event("stemma84:trees"));
      return true;
    } catch (e) {
      setError(errorText(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const create = (event: FormEvent) => {
    event.preventDefault();
    void act(() => api("POST", "/api/trees", { name })).then((ok) => ok && setName(""));
  };
  const rename = (event: FormEvent) => {
    event.preventDefault();
    if (editing) void act(() => api("PATCH", `/api/trees/${editing.id}`, { name: editing.name })).then((ok) => ok && setEditing(null));
  };
  const remove = (event: FormEvent) => {
    event.preventDefault();
    if (removing) void act(() => api("DELETE", removing.url, { confirm: removing.typed })).then((ok) => ok && setRemoving(null));
  };
  /** Le nom retapé : une suppression ne part pas d'un clic de trop. */
  const confirmRow = (key: string) =>
    removing && (
      <tr key={key}>
        <td colSpan={3}>
          <form className="tree-remove" onSubmit={remove}>
            <p>{t(removing.erase ? "trees.eraseConfirm" : "trees.removeConfirm", { name: removing.name })}</p>
            <div className="tree-rename">
              <input value={removing.typed} onChange={(e) => setRemoving({ ...removing, typed: e.target.value })} aria-label={t("trees.typeName")} placeholder={removing.name} required autoFocus />
              <button className="secondary danger" disabled={busy || removing.typed.trim().toLowerCase() !== removing.name.toLowerCase()}>
                {t(removing.erase ? "trees.erase" : "trees.remove")}
              </button>
              <button type="button" className="secondary" onClick={() => setRemoving(null)}>
                {t("common.cancel")}
              </button>
            </div>
          </form>
        </td>
      </tr>
    );

  if (!list) return <p>{error ?? t("common.loading")}</p>;
  if (!list.canManage) return <p className="card">{t("trees.elsewhere")}</p>;
  const row = (tree: TreeInfo) => {
    const current = tree.id === list.current;
    if (removing?.url === `/api/trees/${tree.id}`) return confirmRow(tree.id);
    if (editing?.id === tree.id) {
      return (
        <tr key={tree.id}>
          <td colSpan={3}>
            <form className="tree-rename" onSubmit={rename}>
              <input value={editing.name} onChange={(e) => setEditing({ id: tree.id, name: e.target.value })} aria-label={t("trees.name")} maxLength={80} required autoFocus />
              <button className="primary" disabled={busy}>
                {t("trees.save")}
              </button>
              <button type="button" className="secondary" onClick={() => setEditing(null)}>
                {t("common.cancel")}
              </button>
            </form>
          </td>
        </tr>
      );
    }
    return (
      <tr key={tree.id}>
        <td>
          <strong>{treeName(tree)}</strong>
          {current && <small className="hint"> · {t("trees.current")}</small>}
          {tree.broken && <p className="error">{t("trees.broken")}</p>}
          {tree.backupAlert && <p className="error">{t("trees.backupAlert")}</p>}
        </td>
        <td>{tree.persons !== null && t(tree.persons === 1 ? "trees.onePerson" : "trees.persons", { count: tree.persons })}</td>
        <td className="row-actions">
          {!tree.broken && (
            <>
              {!current && (
                <button className="primary" disabled={busy} onClick={() => void act(() => openTree(tree))}>
                  {t("trees.open")}
                </button>
              )}
              <button className="secondary" disabled={busy} onClick={() => setEditing({ id: tree.id, name: treeName(tree) })}>
                {t("trees.rename")}
              </button>
              {!tree.main && !current && (
                <button className="secondary danger" disabled={busy} onClick={() => setRemoving({ url: `/api/trees/${tree.id}`, name: treeName(tree), erase: false, typed: "" })}>
                  {t("trees.remove")}
                </button>
              )}
            </>
          )}
        </td>
      </tr>
    );
  };
  return (
    <>
      <div className="card">
        <h2>{t("trees.title")}</h2>
        <p className="hint">{t("trees.hint")}</p>
        <table className="table accounts-table trees-table">
          <tbody>{list.trees.map(row)}</tbody>
        </table>
        <form className="form edit-form" onSubmit={create}>
          <label>
            {t("trees.newName")}
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required placeholder={t("trees.example")} />
          </label>
          <div className="form-buttons">
            <button className="primary" disabled={busy}>
              {t("trees.create")}
            </button>
          </div>
        </form>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </div>
      {list.removed.length > 0 && (
        <div className="card">
          <h2>{t("trees.removedTitle")}</h2>
          <p className="hint">{t("trees.removedHint")}</p>
          <table className="table accounts-table trees-table">
            <tbody>
              {list.removed.map((tree) => removing?.url === `/api/trees/removed/${tree.id}` ? confirmRow(tree.id) : (
                <tr key={tree.id}>
                  <td>
                    <strong>{tree.name}</strong>
                    {tree.removedAt && <small className="hint"> · {t("trees.removedOn", { date: formatDateTime(tree.removedAt) })}</small>}
                  </td>
                  <td className="row-actions">
                    <button className="secondary" disabled={busy} onClick={() => void act(() => api("POST", `/api/trees/removed/${tree.id}/restore`, {}))}>
                      {t("trees.putBack")}
                    </button>
                    <button className="secondary danger" disabled={busy} onClick={() => setRemoving({ url: `/api/trees/removed/${tree.id}`, name: tree.name, erase: true, typed: "" })}>
                      {t("trees.erase")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
