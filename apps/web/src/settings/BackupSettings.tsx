/**
 * Backups screen (owner): state of the automatic backup, "back up now",
 * list with verify / restore / delete, the downloadable archive, and the
 * import of an archive downloaded earlier (it joins the list, then is restored
 * like any other backup).
 */
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api, isWithoutPassword, uploadFile } from "../api.ts";
import { IconLock, IconLockOpen } from "@tabler/icons-react";
import { downloadFullBackup } from "./backupDownload.ts";
import { errorText, formatBytes, formatDateTime, t, type TextKey } from "../i18n.ts";

export interface BackupStatus {
  lastSuccessAt: string | null;
  lastFailure: { at: string; message: string } | null;
  alert: "failed" | "stale" | null;
  nextRunAt: string | null;
  backupDir: string;
  /** « light » : les images ne sont pas recopiées, l'original sert de copie. */
  mode: "full" | "light";
  reminder: "monthly" | "quarterly" | "never";
  lastDownloadAt: string | null;
}

interface BackupSummary {
  id: string;
  createdAt: string;
  kind: "daily" | "manual" | "before-operation" | "before-restore" | "imported";
  reason: string;
  counts: { persons: number; media: number };
  mediaBytes: number;
  databaseBytes: number;
  warnings: string[];
  locked: boolean;
}

/** Red banner shown at the top of every screen to the owner when backups fail. */
/**
 * Raison d'une sauvegarde, dans la langue choisie. Le serveur écrit en français
 * les raisons qu'il donne lui-même ; celles tapées par l'utilisateur restent telles quelles.
 */
function reasonText(reason: string): string {
  let m: RegExpExecArray | null;
  if (reason === "archive téléchargée") return t("backup.reason.downloaded");
  if ((m = /^archive du (\d{2}\/\d{2}\/\d{4})$/.exec(reason))) return t("backup.reason.archiveOf", { date: m[1]! });
  if ((m = /^Avant import GEDCOM ?(.*)$/.exec(reason))) return t("backup.reason.gedcomImport", { file: m[1]! }).trim();
  if ((m = /^avant restauration de la sauvegarde du (.+)$/.exec(reason))) return t("backup.reason.beforeRestore", { date: formatDateTime(m[1]!) });
  if (reason === "avant une fusion") return t("backup.reason.beforeMerge");
  if (reason === "avant un remplacement") return t("backup.reason.beforeReplace");
  if (reason === "avant une suppression en masse") return t("backup.reason.beforeDelete");
  return reason;
}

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
    const question = t("backup.restore.confirm", { date: formatDateTime(b.createdAt) });
    // Une archive venue d'ailleurs apporte ses propres comptes et mots de passe.
    if (!confirm(b.kind === "imported" && !isWithoutPassword() ? `${question}\n\n${t("backup.import.accountsWarning")}` : question)) return;
    void run(b.id, async () => {
      const { missingMedia } = await api<{ missingMedia: string[] }>("POST", `/api/backups/${b.id}/restore`, {});
      const lost = missingMedia.length ? ` ${t("backup.restore.missing", { count: missingMedia.length, files: missingMedia.slice(0, 5).join(" ; ") })}` : "";
      return t("backup.restore.done") + lost;
    });
  };

  const remove = (b: BackupSummary) => {
    if (!confirm(t("backup.delete.confirm", { date: formatDateTime(b.createdAt) }))) return;
    void run(b.id, async () => {
      await api("DELETE", `/api/backups/${b.id}`);
      return "";
    });
  };

  const toggleLock = (b: BackupSummary) =>
    run(b.id, async () => {
      await api("PUT", `/api/backups/${b.id}/lock`, { locked: !b.locked });
      return "";
    });

  const setMode = (full: boolean) => {
    // Seul le passage en légère efface quelque chose : les copies des images.
    if (!full && !confirm(t("backup.mode.confirmLight"))) return;
    void run("mode", async () => {
      await api("PUT", "/api/backups/settings", { mode: full ? "full" : "light" });
      return t(full ? "backup.mode.fullDone" : "backup.mode.lightDone");
    });
  };

  const setReminder = (reminder: string) =>
    run("reminder", async () => {
      await api("PUT", "/api/backups/settings", { reminder });
      return "";
    });

  if (!data) return <p>{t("common.loading")}</p>;
  const { status, backups } = data;
  const full = status.mode === "full";
  const imageBytes = backups[0]?.mediaBytes ?? 0;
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

      <div className="switch-row">
        <span>
          <strong id="backup-mode">{t("backup.mode.title")}</strong>
          <br />
          <span className="hint">{t(full ? "backup.mode.full" : "backup.mode.light")}</span>
          {imageBytes > 0 && (
            <>
              <br />
              <span className="hint">{t(full ? "backup.mode.fullSize" : "backup.mode.lightSize", { size: formatBytes(full ? 2 * imageBytes : imageBytes), copy: formatBytes(imageBytes) })}</span>
            </>
          )}
        </span>
        <span className="switch-state">
          <span aria-hidden="true">{busy === "mode" ? t("backup.mode.working") : t(full ? "common.on" : "common.off")}</span>
          <button type="button" role="switch" className="switch" aria-checked={full} aria-labelledby="backup-mode" disabled={busy !== null} onClick={() => setMode(!full)} />
        </span>
      </div>
      {!full && <p className="notice warn">{t("backup.mode.lightWarning")}</p>}

      <h2>{t("backup.download")}</h2>
      <p className="hint">{status.lastDownloadAt ? t("backup.download.last", { date: formatDateTime(status.lastDownloadAt) }) : t("backup.download.noneYet")}</p>
      <label className="reminder-choice">
        {t("backup.reminder.label")}
        <select value={status.reminder} disabled={busy !== null} onChange={(e) => void setReminder(e.target.value)}>
          <option value="monthly">{t("backup.reminder.monthly")}</option>
          <option value="quarterly">{t("backup.reminder.quarterly")}</option>
          <option value="never">{t("backup.reminder.off")}</option>
        </select>
      </label>
      <DownloadArchive />

      <h2>{t("backup.list")}</h2>
      <p className="hint">{t("backup.lock.hint")}</p>
      <ul className="list">
        {backups.map((b) => (
          <li key={b.id}>
            <span>
              <strong>{formatDateTime(b.createdAt)}</strong> · {t(`backup.kind.${b.kind}` as TextKey)}
              {b.reason && b.kind !== "daily" ? ` · ${reasonText(b.reason)}` : ""}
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
              <button className={b.locked ? "locked" : ""} aria-pressed={b.locked} onClick={() => void toggleLock(b)} disabled={busy !== null}>
                {b.locked ? <IconLock size={16} /> : <IconLockOpen size={16} />} {t(b.locked ? "backup.locked" : "backup.lock")}
              </button>
              <button onClick={() => void verify(b)} disabled={busy !== null}>
                {t("backup.verify")}
              </button>
              <button onClick={() => restore(b)} disabled={busy !== null}>
                {t("backup.restore")}
              </button>
              <button onClick={() => remove(b)} disabled={busy !== null || b.locked} title={b.locked ? t("backup.locked.noDelete") : undefined}>
                {t("backup.delete")}
              </button>
            </span>
          </li>
        ))}
      </ul>

      <h2>{t("backup.import")}</h2>
      <ImportArchive onImported={load} />
    </div>
  );
}

/** Envoi d'une archive (.tar ou .tar.chiffre), mot de passe si elle est chiffrée, puis import dans la liste. */
function ImportArchive({ onImported }: { onImported: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [upload, setUpload] = useState<{ uploadId: string; encrypted: boolean } | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const importNow = async (sent: { uploadId: string }, pass: string) => {
    setBusy(true);
    setMessage(null);
    try {
      const r = await api<{ imported: BackupSummary }>("POST", `/api/backups/upload/${sent.uploadId}/import`, { password: pass });
      setUpload(null);
      setFile(null);
      setPassword("");
      const warnings = r.imported.warnings.length > 0 ? ` ${t("backup.warnings", { count: r.imported.warnings.length })}.` : "";
      setMessage({ ok: true, text: t("backup.import.done", { reason: reasonText(r.imported.reason), persons: r.imported.counts.persons }) + warnings });
      onImported();
    } catch (e) {
      const code = (e as { code?: string }).code;
      // Mauvais mot de passe : l'envoi est gardé, on peut réessayer.
      if (code !== "archive_wrong_password" && code !== "archive_password_required") setUpload(null);
      setMessage({ ok: false, text: errorText(e) });
    } finally {
      setBusy(false);
    }
  };

  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (!file) return;
    setMessage(null);
    setProgress(0);
    try {
      const sent = await uploadFile<{ uploadId: string; encrypted: boolean }>("/api/backups/upload", file, setProgress);
      setProgress(null);
      setUpload(sent);
      if (!sent.encrypted) await importNow(sent, "");
    } catch (e) {
      setProgress(null);
      setMessage({ ok: false, text: errorText(e) });
    }
  };

  const cancel = async () => {
    if (upload) await api("DELETE", `/api/backups/upload/${upload.uploadId}`).catch(() => {});
    setUpload(null);
    setFile(null);
    setPassword("");
    setMessage(null);
  };

  return (
    <div className="form">
      <p>{t("backup.import.intro")}</p>
      {!upload ? (
        <form className="form" onSubmit={send}>
          <label>
            {t("backup.import.file")}
            {/* Pas de filtre « accept » : iOS ne connaît pas l'extension .chiffre et grise le fichier. Le serveur vérifie l'archive. */}
            <input type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} disabled={progress !== null} />
          </label>
          {progress !== null && (
            <p role="status">
              <progress value={progress} max={1} /> {t("backup.import.sending", { percent: Math.round(progress * 100) })}
            </p>
          )}
          <button className="primary" disabled={!file || progress !== null || busy}>
            {busy ? t("backup.import.checking") : t("backup.import.submit")}
          </button>
        </form>
      ) : (
        upload.encrypted && (
          <form className="form" onSubmit={(e) => (e.preventDefault(), void importNow(upload, password))}>
            <label>
              {t("backup.import.password")}
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="off" required autoFocus />
            </label>
            <div className="form-buttons">
              <button className="primary" disabled={busy || !password}>
                {busy ? t("backup.import.checking") : t("backup.import.decrypt")}
              </button>
              <button type="button" className="secondary" onClick={() => void cancel()} disabled={busy}>
                {t("common.cancel")}
              </button>
            </div>
          </form>
        )
      )}
      {message && <p className={message.ok ? "success" : "error"}>{message.text}</p>}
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
      await downloadFullBackup(password);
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
