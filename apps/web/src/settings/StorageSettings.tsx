/**
 * Réglages → Espace disque (propriétaire) : place libre sur le disque de Stemma84, et sur
 * celui des sauvegardes s'il est différent. Le bandeau d'alerte s'affiche sur tous les écrans.
 */
import { useEffect, useState } from "react";
import { api } from "../api.ts";
import { errorText, formatBytes, formatPercent, t } from "../i18n.ts";

type UsageKind = "images" | "backups" | "other";
interface Disk {
  folder: string;
  totalBytes: number;
  freeBytes: number;
  level: "ok" | "low" | "critical";
  holds: UsageKind[];
}

const free = (d: Disk) => ({ free: formatBytes(d.freeBytes), percent: formatPercent(d.freeBytes / d.totalBytes) });

function alertText(d: Disk): string {
  const backupsOnly = d.holds.length === 1;
  if (d.level === "critical") return t(backupsOnly ? "storage.alert.criticalBackups" : "storage.alert.critical", free(d));
  return t(backupsOnly ? "storage.alert.lowBackups" : "storage.alert.low", free(d));
}

export function StorageAlert({ onOpen }: { onOpen: () => void }) {
  const [disks, setDisks] = useState<Disk[]>([]);
  useEffect(() => {
    const load = () => void api<{ disks: Disk[] }>("GET", "/api/storage").then((r) => setDisks(r.disks)).catch(() => {});
    load();
    const timer = setInterval(load, 10 * 60_000);
    return () => clearInterval(timer);
  }, []);
  return disks
    .filter((d) => d.level !== "ok")
    .map((d) => (
      <div key={d.folder} className={`alert ${d.level === "low" ? "warn" : ""}`} role="alert">
        {alertText(d)}{" "}
        <button className="link" onClick={onOpen}>
          {t("storage.alert.open")}
        </button>
      </div>
    ));
}

export function StorageSettings() {
  const [disks, setDisks] = useState<Disk[] | null>(null);
  const [usage, setUsage] = useState<Record<UsageKind, number> | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<{ disks: Disk[] }>("GET", "/api/storage").then((r) => setDisks(r.disks), (e) => setError(errorText(e)));
    // Plus long sur un NAS (tous les fichiers sont comptés) : la place libre s'affiche sans l'attendre.
    api<Record<UsageKind, number>>("GET", "/api/storage/usage").then(setUsage, (e) => setError(errorText(e)));
  }, []);

  return (
    <div className="settings-section">
      {error && <p className="error">{error}</p>}
      {!disks && !error && <p>{t("common.loading")}</p>}
      {disks?.length === 0 && <p>{t("storage.unknown")}</p>}
      {disks?.map((d) => (
        <DiskGauge key={d.folder} disk={d} usage={usage} title={t(disks.length === 1 ? "storage.disk" : d.holds.includes("backups") ? "storage.diskBackups" : "storage.diskData")} />
      ))}
      <p className="hint">{t("storage.hint")}</p>
    </div>
  );
}

function DiskGauge({ disk, usage, title }: { disk: Disk; usage: Record<UsageKind, number> | null; title: string }) {
  const used = disk.totalBytes - disk.freeBytes;
  const mine = usage ? Math.min(used, disk.holds.reduce((total, kind) => total + usage[kind], 0)) : 0;
  const width = (bytes: number) => ({ width: `${(bytes / disk.totalBytes) * 100}%` });
  return (
    <section className="disk">
      <h2>{title}</h2>
      <p>
        <strong className="disk-free">{t("storage.free", { free: formatBytes(disk.freeBytes) })}</strong>{" "}
        {t("storage.share", { percent: formatPercent(disk.freeBytes / disk.totalBytes), total: formatBytes(disk.totalBytes) })}
      </p>
      <div className={`disk-gauge ${disk.level}`} aria-hidden="true">
        <span className="mine" style={width(mine)} />
        <span className="others" style={width(used - mine)} />
      </div>
      {disk.level !== "ok" && <p className={disk.level === "low" ? "warning" : "error"}>{alertText(disk)}</p>}
      <p className={`disk-legend ${disk.level}`}>
        {usage ? (
          <>
            <span className="mine">{t("storage.mine", { size: formatBytes(mine) })}</span>
            <span className="others">{t("storage.others", { size: formatBytes(used - mine) })}</span>
          </>
        ) : (
          t("storage.counting")
        )}
      </p>
      {usage && disk.holds.length > 1 && <small>{disk.holds.map((kind) => t(`storage.${kind}`, { size: formatBytes(usage[kind]) })).join(" · ")}</small>}
      <small>{t("backup.folder", { folder: disk.folder })}</small>
    </section>
  );
}
