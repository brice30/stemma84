/** Rappel de l'accueil (propriétaire) : télécharger une sauvegarde complète, à garder ailleurs que sur le serveur. */
import { useState } from "react";
import { IconBell } from "@tabler/icons-react";
import { api } from "../api.ts";
import { errorText, localeTag, t } from "../i18n.ts";
import { downloadFullBackup } from "../settings/backupDownload.ts";

export function DownloadReminder({ lastDownloadAt }: { lastDownloadAt: string | null }) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState("");
  const [error, setError] = useState("");

  const run = async (action: () => Promise<string>) => {
    setBusy(true);
    setError("");
    try {
      setDone(await action());
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const download = async () => {
    await downloadFullBackup();
    return t("backup.reminder.started");
  };
  /** Il revient toujours : pour l'arrêter, c'est « jamais » dans les réglages. */
  const postpone = async (skip: boolean) => {
    const { remindAfter } = await api<{ remindAfter: string }>("POST", "/api/backups/reminder/later", { skip });
    return t("backup.reminder.next", { date: new Date(remindAfter).toLocaleDateString(localeTag(), { day: "numeric", month: "long", year: "numeric" }) });
  };

  if (done) return <p className="notice" role="status">{done}</p>;
  const days = lastDownloadAt ? Math.floor((Date.now() - Date.parse(lastDownloadAt)) / 86_400_000) : null;
  return (
    <div className="notice warn download-reminder">
      <span className="download-reminder-text">
        <IconBell size={18} aria-hidden="true" /> {days === null ? t("backup.reminder.never") : t("backup.reminder.days", { days })}
        {error && <span className="error"> {error}</span>}
      </span>
      <span className="form-buttons">
        <button className="primary" disabled={busy} onClick={() => void run(download)}>
          {busy ? t("backup.download.preparing") : t("backup.reminder.download")}
        </button>
        <button className="secondary" disabled={busy} onClick={() => void run(() => postpone(false))}>
          {t("backup.reminder.later")}
        </button>
        <button className="secondary" disabled={busy} onClick={() => void run(() => postpone(true))}>
          {t("backup.reminder.skip")}
        </button>
      </span>
    </div>
  );
}
