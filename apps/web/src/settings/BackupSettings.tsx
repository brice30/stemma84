/**
 * Backups screen (owner): state of the automatic backup, "back up now",
 * list with verify / restore / delete, and the downloadable archive.
 */
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "../api.ts";
import { errorText, formatBytes, formatDateTime, t, type TextKey } from "../i18n.ts";

export interface BackupStatus {
  lastSuccessAt: string | null;
  lastFailure: { at: string; message: string } | null;
  alert: "failed" | "stale" | null;
  nextRunAt: string | null;
  backupDir: string;
}

interface BackupSummary {
  id: string;
  createdAt: string;
  kind: "daily" | "manual" | "before-operation" | "before-restore";
  reason: string;
  counts: { persons: number; media: number };
  mediaBytes: number;
  databaseBytes: number;
  warnings: string[];
}

/** Red banner shown at the top of every screen to the owner when backups fail. */
export function BackupAlert({ onOpen }: { onOpen: () => void }) {
  const [status, setStatus] = useState<BackupStatus | null>(null);
  useEffect(() => {
    const load = () => void api<{ status: BackupStatus }>("GET", "/api/backups").then((r) => setStatus(r.status)).catch(() => {});
    load();
    const timer = setInterval(load, 10 * 60_000);
    return () => clearInterval(timer);
  }, []);
  if (!status?.alert) return null;
  return (
    <div className="alert" role="alert">
      {status.alert === "failed"
        ? t("backup.alert.failed", { message: status.lastFailure?.message ?? "" })
        : t("backup.alert.stale")}{" "}
      <button className="link" onClick={onOpen}>
        {t("backup.alert.open")}
      </button>
    </div>
  );
}

export function BackupSettings() {
  const [data, setData] = useState<{ status: BackupStatus; backups: BackupSummary[] } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(() => void api<typeof data>("GET", "/api/backups").then(setData), []);
  useEffect(load, [load]);

  /** Runs an action with a "busy" state and a message at the end. */
  const run = async (label: string, action: () => Promise<string>) => {
    setBusy(label);
    setMessage(null);
    try {
      setMessage({ ok: true, text: await action() });
    } catch (e) {
      setMessage({ ok: false, text: errorText(e) });
    } finally {
      setBusy(null);
      load();
    }
  };

  const backupNow = () =>
    run("now", async () => {
      await api("POST", "/api/backups", {});
      return t("backup.done");
    });

  const verify = async (b: BackupSummary) => {
    setBusy(b.id);
    setMessage(null);
    try {
      const r = await api<{ ok: boolean; problems: string[] }>("POST", `/api/backups/${b.id}/verify`, {});
      setMessage(
        r.ok
          ? { ok: true, text: t("backup.verify.ok") }
          : { ok: false, text: t("backup.verify.bad", { problems: r.problems.slice(0, 5).join(" ; ") }) },
      );
    } catch (e) {
      setMessage({ ok: false, text: errorText(e) });
    } finally {
      setBusy(null);
    }
  };

  const restore = (b: BackupSummary) => {
    if (!confirm(t("backup.restore.confirm", { date: formatDateTime(b.createdAt) }))) return;
    void run(b.id, async () => {
      await api("POST", `/api/backups/${b.id}/restore`, {});
      return t("backup.restore.done");
    });
  };

  const remove = (b: BackupSummary) => {
    if (!confirm(t("backup.delete.confirm", { date: formatDateTime(b.createdAt) }))) return;
    void run(b.id, async () => {
      await api("DELETE", `/api/backups/${b.id}`);
      return "";
    });
  };

  if (!data) return <p>{t("common.loading")}</p>;
  const { status, backups } = data;
  return (
    <div className="settings-section">
      {status.alert && (
        <p className="alert">
          {status.alert === "failed" ? t("backup.alert.failed", { message: status.lastFailure?.message ?? "" }) : t("backup.alert.stale")}
        </p>
      )}
      <p>
        {t("backup.last", { date: formatDateTime(status.lastSuccessAt) })}
        <br />
        {status.nextRunAt && t("backup.next", { date: formatDateTime(status.nextRunAt) })}
        <br />
        <small>{t("backup.folder", { folder: status.backupDir })}</small>
      </p>
      <button className="primary" onClick={backupNow} disabled={busy !== null}>
        {busy === "now" ? t("backup.running") : t("backup.now")}
      </button>
      {message?.text && <p className={message.ok ? "success" : "error"}>{message.text}</p>}

      <h2>{t("backup.list")}</h2>
      <ul className="list">
        {backups.map((b) => (
          <li key={b.id}>
            <span>
              <strong>{formatDateTime(b.createdAt)}</strong> · {t(`backup.kind.${b.kind}` as TextKey)}
              {b.reason && b.kind !== "daily" ? ` · ${b.reason}` : ""}
              <br />
              <small>
                {t("backup.contents", {
                  persons: b.counts.persons,
                  media: b.counts.media,
                  size: formatBytes(b.databaseBytes + b.mediaBytes),
                })}
                {b.warnings.length > 0 && <span className="warning"> · {t("backup.warnings", { count: b.warnings.length })}</span>}
              </small>
            </span>
            <span className="actions">
              <button onClick={() => void verify(b)} disabled={busy !== null}>
                {t("backup.verify")}
              </button>
              <button onClick={() => restore(b)} disabled={busy !== null}>
                {t("backup.restore")}
              </button>
              <button onClick={() => remove(b)} disabled={busy !== null}>
                {t("backup.delete")}
              </button>
            </span>
          </li>
        ))}
      </ul>

      <h2>{t("backup.download")}</h2>
      <DownloadArchive />
    </div>
  );
}

function DownloadArchive() {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { downloadUrl, fileName } = await api<{ downloadUrl: string; fileName: string }>("POST", "/api/backups/archive", { password });
      // A plain link: the browser saves the archive straight to disk, however large.
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setPassword("");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="form" onSubmit={submit}>
      <p>{t("backup.download.intro")}</p>
      <label>
        {t("backup.download.password")}
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" minLength={12} />
      </label>
      {password && <p className="hint">{t("backup.download.passwordWarning")}</p>}
      {error && <p className="error">{error}</p>}
      <button className="primary" disabled={busy}>
        {busy ? t("backup.download.preparing") : t("backup.download.submit")}
      </button>
    </form>
  );
}
