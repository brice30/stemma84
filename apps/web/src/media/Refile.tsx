/**
 * Rangement des images par type d'acte et département : montre au propriétaire
 * ce qui va changer de dossier ou de nom, et ne déplace rien sans son accord
 * (GET puis POST /api/media/refile).
 */
import { useEffect, useState } from "react";
import { IconFolderSymlink } from "@tabler/icons-react";
import { api } from "../api.ts";
import { errorText, t } from "../i18n.ts";

interface Move {
  from: string;
  to: string;
}
/** Lignes montrées dans la liste ; au-delà, seul le nombre est donné. */
const SHOWN = 300;
const folderOf = (path: string) => path.slice(0, path.lastIndexOf("/")) || "/";

export function Refile({ onDone }: { onDone: () => void }) {
  const [moves, setMoves] = useState<Move[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const load = () => api<{ moves: Move[] }>("GET", "/api/media/refile").then((r) => setMoves(r.moves), () => setMoves([]));
  useEffect(() => void load(), []);
  if (moves.length === 0) return message ? <p className="notice">{message}</p> : null;

  const byFolder = new Map<string, number>();
  for (const m of moves) byFolder.set(folderOf(m.to), (byFolder.get(folderOf(m.to)) ?? 0) + 1);
  const apply = async () => {
    if (!confirm(t("refile.confirm", { count: moves.length }))) return;
    setBusy(true);
    try {
      const { renamed } = await api<{ renamed: number }>("POST", "/api/media/refile", {});
      setMessage(t("refile.done", { count: renamed }));
      await load();
      onDone();
    } catch (e) {
      setMessage(errorText(e));
    }
    setBusy(false);
  };
  return (
    <details className="media-order">
      <summary>
        <strong>{t("refile.title")}</strong> <span className="hint">{t("refile.count", { count: moves.length })}</span>
      </summary>
      <p className="hint">{t("refile.intro")}</p>
      <p>
        {[...byFolder.entries()]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([folder, n]) => (
            <span key={folder} className="chip">
              {folder} <span className="count">{n}</span>
            </span>
          ))}
      </p>
      <ul className="refile-list">
        {moves.slice(0, SHOWN).map((m) => (
          <li key={m.from}>
            <span className="hint">{m.from}</span> → {m.to}
          </li>
        ))}
      </ul>
      {moves.length > SHOWN && <p className="hint">{t("refile.more", { count: moves.length - SHOWN })}</p>}
      <button type="button" className="primary" onClick={() => void apply()} disabled={busy}>
        <IconFolderSymlink size={16} /> {busy ? t("refile.busy") : t("refile.apply", { count: moves.length })}
      </button>
      {message && <p className="notice">{message}</p>}
    </details>
  );
}
