/**
 * Réglages → Synchronisation.
 *
 * Sur le serveur : les portables reliés (le propriétaire en ajoute un, et reçoit
 * la clé à coller dans l'application Windows) et les conflits à revoir.
 * Dans l'application Windows : relier le portable au serveur, puis « Synchroniser ».
 * Fonctionnement : docs/synchronisation.md.
 */
import { TREE_BASE } from "../treeBase.ts";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { IconRefresh } from "@tabler/icons-react";
import { ApiError, api, type User } from "../api.ts";
import { errorText, formatDateTime, hasText, t, type TextKey } from "../i18n.ts";
import { ServerSignInForm } from "../auth/ServerSignIn.tsx";
import { OneTimeSecret } from "./AccountsSettings.tsx";

export interface DesktopSync {
  /** Choisi à l'installation : seule, ou reliée à un serveur (les échanges se font alors d'eux-mêmes). */
  mode: "alone" | "server";
  connected: boolean;
  server: string | null;
  deviceName: string | null;
  lastSyncAt: string | null;
  pending: number;
  needsCopy: boolean;
  lastResult: SyncResult & { kind: string; at: string } | null;
  job: {
    kind: "copy" | "sync";
    running: boolean;
    step: string;
    done: number;
    total: number;
    error: string | null;
    result: SyncResult | null;
  } | null;
}
interface SyncResult {
  sent: number;
  received: number;
  conflicts: number;
  filesSent: number;
  filesReceived: number;
  missingFiles: number;
}

/** État de la synchronisation dans l'application Windows ; null sur le serveur (pas de route). */
export async function readDesktopSync(): Promise<DesktopSync | null> {
  try {
    return await api<DesktopSync>("GET", "/api/desktop/sync");
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

export function SyncSettings({ user }: { user: User }) {
  const [desktop, setDesktop] = useState<DesktopSync | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    readDesktopSync().then(setDesktop, (e) => setError(errorText(e)));
  }, []);
  if (desktop === undefined) return <p>{error ?? t("common.loading")}</p>;
  if (desktop) return <DesktopPanel initial={desktop} />;
  return (
    <>
      {user.role === "owner" && <DevicesPanel />}
      <ConflictsPanel />
    </>
  );
}

const syncErrorText = (code: string) => (hasText(`sync.error.${code}`) ? t(`sync.error.${code}` as TextKey) : t("sync.error.failed"));

/** Application Windows : relier, synchroniser, recopier. */
function DesktopPanel({ initial }: { initial: DesktopSync }) {
  const [state, setState] = useState(initial);
  const [url, setUrl] = useState("");
  const [key, setKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(() => readDesktopSync().then((s) => s && setState(s), (e) => setError(errorText(e))), []);
  const running = Boolean(state.job?.running);
  // Pendant un échange, l'avancement est relu chaque seconde.
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => void refresh(), 1000);
    return () => clearInterval(timer);
  }, [running, refresh]);

  const act = async (path: string, body?: unknown) => {
    setError(null);
    try {
      await api("POST", path, body ?? {});
    } catch (e) {
      setError(e instanceof ApiError ? syncErrorText(e.code) : errorText(e));
    }
    await refresh();
  };
  const connect = (event: FormEvent) => {
    event.preventDefault();
    if (!confirm(t("sync.connectConfirm"))) return;
    void act("/api/desktop/sync/connect", { url, key }).then(() => setKey(""));
  };

  const job = state.job;
  const result = job && !job.running && !job.error ? job.result : null;
  return (
    <div className="card sync-panel">
      <h2>{t("sync.desktopTitle")}</h2>
      {!state.connected ? (
        <>
          <p className="hint">{t("sync.connectHint")}</p>
          <ServerSignInForm onDone={() => void refresh()} disabled={running} />
          <details>
            <summary>{t("sync.withKey")}</summary>
            <p className="hint">{t("sync.withKeyHint")}</p>
            <form className="form edit-form" onSubmit={connect}>
              <label>
                {t("sync.serverUrl")}
                <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} required placeholder="https://genealogie.example.org" disabled={running} />
              </label>
              <label>
                {t("sync.key")}
                <input value={key} onChange={(e) => setKey(e.target.value)} required placeholder="stemma84sync_…" autoComplete="off" spellCheck={false} disabled={running} />
              </label>
              <div className="form-buttons">
                <button className="primary" disabled={running}>
                  {t("sync.connect")}
                </button>
              </div>
            </form>
          </details>
        </>
      ) : (
        <>
          {state.mode === "server" && <p className="hint">{t("sync.automatic")}</p>}
          <dl className="sync-facts">
            <dt>{t("sync.server")}</dt>
            <dd>{state.server}</dd>
            {state.deviceName && (
              <>
                <dt>{t("sync.deviceName")}</dt>
                <dd>{state.deviceName}</dd>
              </>
            )}
            <dt>{t("sync.lastSync")}</dt>
            <dd>{state.lastSyncAt ? formatDateTime(state.lastSyncAt) : t("sync.never")}</dd>
            <dt>{t("sync.pending")}</dt>
            <dd>{state.pending === 0 ? t("sync.pendingNone") : t("sync.pendingCount", { count: state.pending })}</dd>
          </dl>
          {state.needsCopy ? (
            <div className="notice">
              <p>{t("sync.needsCopy")}</p>
              <button className="secondary danger" disabled={running} onClick={() => confirm(t("sync.recopyConfirm")) && void act("/api/desktop/sync/recopy")}>
                {t("sync.recopy")}
              </button>
            </div>
          ) : (
            <div className="form-buttons">
              <button className="primary" disabled={running} onClick={() => void act("/api/desktop/sync/run")}>
                <IconRefresh size={16} /> {t("sync.run")}
              </button>
            </div>
          )}
        </>
      )}
      {job?.running && (
        <div className="sync-progress" role="status">
          <span>{t(`sync.step.${job.step || "download"}` as TextKey)}</span>
          {job.total > 0 && (
            <>
              <progress max={job.total} value={job.done} />
              <span className="hint">
                {job.done} / {job.total}
              </span>
            </>
          )}
        </div>
      )}
      {job?.running && job.kind === "copy" && state.mode === "server" && <p className="hint">{t("sync.afterCopy")}</p>}
      {job?.error && <p className="error">{syncErrorText(job.error)}</p>}
      {result && (
        <p className="notice" role="status">
          {job?.kind === "copy"
            ? t("sync.copied", { rows: result.received, files: result.filesReceived })
            : t("sync.done", { sent: result.sent, received: result.received, filesSent: result.filesSent, filesReceived: result.filesReceived })}
          {result.conflicts > 0 && <> {t("sync.conflictsOnServer", { count: result.conflicts })}</>}
          {result.missingFiles > 0 && <> {t("sync.missingFiles", { count: result.missingFiles })}</>}
        </p>
      )}
      {error && <p className="error">{error}</p>}
      {state.connected && !running && (
        <p>
          <button className="link" onClick={() => confirm(t("sync.disconnectConfirm")) && void act("/api/desktop/sync/disconnect")}>
            {t("sync.disconnect")}
          </button>
        </p>
      )}
    </div>
  );
}

interface Device {
  id: string;
  name: string;
  createdAt: string;
  lastSyncAt: string | null;
  revokedAt: string | null;
}

/** Serveur : portables reliés, et ajout d'un portable (clé montrée une fois). */
function DevicesPanel() {
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [name, setName] = useState("");
  const [created, setCreated] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    api<Device[]>("GET", "/api/sync/devices").then(setDevices, (e) => setError(errorText(e)));
  }, []);
  useEffect(load, [load]);
  const create = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    try {
      setCreated((await api<{ key: string }>("POST", "/api/sync/devices", { name })).key);
      setName("");
    } catch (e) {
      setError(errorText(e));
    }
    load();
  };
  const revoke = async (d: Device) => {
    if (!confirm(t("sync.revokeConfirm", { name: d.name }))) return;
    try {
      await api("DELETE", `/api/sync/devices/${d.id}`);
    } catch (e) {
      setError(errorText(e));
    }
    load();
  };
  if (!devices) return <p>{error ?? t("common.loading")}</p>;
  return (
    <div className="card">
      <h2>{t("sync.devicesTitle")}</h2>
      <p className="hint">{t("sync.devicesHint")}</p>
      <p>
        {t("sync.addressToEnter")} <code>{`${location.origin}${TREE_BASE}`}</code>
      </p>
      {devices.length > 0 && (
        <table className="table accounts-table">
          <thead>
            <tr>
              <th>{t("sync.deviceName")}</th>
              <th>{t("tokens.created")}</th>
              <th>{t("sync.lastSync")}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {devices.map((d) => (
              <tr key={d.id} className={d.revokedAt ? "row-muted" : ""}>
                <td>{d.name}</td>
                <td>{formatDateTime(d.createdAt)}</td>
                <td>{d.lastSyncAt ? formatDateTime(d.lastSyncAt) : t("sync.never")}</td>
                <td className="row-actions">
                  {d.revokedAt ? (
                    <small>{t("tokens.revokedOn", { date: formatDateTime(d.revokedAt) })}</small>
                  ) : (
                    <button className="secondary danger" onClick={() => void revoke(d)}>
                      {t("tokens.revoke")}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {created && <OneTimeSecret label={t("sync.keyCreated")} value={created} onClose={() => setCreated(null)} />}
      <form className="form edit-form" onSubmit={create}>
        <label>
          {t("sync.deviceName")}
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} placeholder={t("sync.deviceExample")} />
        </label>
        <div className="form-buttons">
          <button className="primary">{t("sync.addDevice")}</button>
        </div>
      </form>
      {error && <p className="error">{error}</p>}
    </div>
  );
}

interface Conflict {
  id: string;
  table: string;
  rowId: string;
  columns: string[];
  label: string;
  kept: { value: Record<string, unknown>; device: string };
  lost: { value: Record<string, unknown>; device: string };
  createdAt: string;
}

const deviceText = (device: string) => (device === "server" ? t("sync.onServer") : t("sync.onLaptop"));
/** Valeur lisible : les dates GEDCOM et les textes tels quels, le reste en JSON court. */
function valueText(value: Record<string, unknown>, columns: string[]): string {
  if (columns.includes("deleted_at")) return value?.deleted_at ? t("sync.deletedValue") : t("sync.presentValue");
  const shown = columns.filter((c) => c !== "date_sort").map((c) => value?.[c]);
  return shown.map((v) => (v === null || v === undefined || v === "" ? t("sync.empty") : typeof v === "string" ? v : JSON.stringify(v))).join(" · ");
}

/** Conflits à revoir : la valeur gardée, la valeur écartée, et « Rétablir ». */
function ConflictsPanel() {
  const [conflicts, setConflicts] = useState<Conflict[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    api<Conflict[]>("GET", "/api/sync/conflicts").then(setConflicts, (e) => setError(errorText(e)));
  }, []);
  useEffect(load, [load]);
  const resolve = async (c: Conflict, how: "restore" | "keep") => {
    setError(null);
    try {
      await api("POST", `/api/sync/conflicts/${c.id}/${how}`, {});
    } catch (e) {
      setError(errorText(e));
    }
    load();
  };
  if (!conflicts) return <p>{error ?? t("common.loading")}</p>;
  return (
    <div className="card">
      <h2>{t("sync.conflictsTitle")}</h2>
      <p className="hint">{t("sync.conflictsHint")}</p>
      {conflicts.length === 0 ? (
        <p>{t("sync.noConflicts")}</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>{t("sync.element")}</th>
              <th>{t("sync.kept")}</th>
              <th>{t("sync.lost")}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {conflicts.map((c) => {
              const tableKey = `sync.table.${c.table}`;
              return (
                <tr key={c.id}>
                  <td>
                    {hasText(tableKey) ? t(tableKey as TextKey) : c.table}
                    {c.label && <> · {c.label}</>}
                    <br />
                    <small className="hint">
                      {c.columns.includes("deleted_at") ? t("sync.deletion") : c.columns.filter((col) => col !== "date_sort").join(", ")} · {formatDateTime(c.createdAt)}
                    </small>
                  </td>
                  <td>
                    {valueText(c.kept.value, c.columns)}
                    <br />
                    <small className="hint">{deviceText(c.kept.device)}</small>
                  </td>
                  <td>
                    {valueText(c.lost.value, c.columns)}
                    <br />
                    <small className="hint">{deviceText(c.lost.device)}</small>
                  </td>
                  <td className="row-actions">
                    <button className="secondary" onClick={() => void resolve(c, "restore")}>
                      {t("sync.restore")}
                    </button>
                    <button className="link" onClick={() => void resolve(c, "keep")}>
                      {t("sync.keep")}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  );
}
