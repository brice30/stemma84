/** Password, two-factor authentication, signed-in devices and activity log. */
import { useEffect, useRef, useState, type FormEvent } from "react";
import qrcode from "qrcode-generator";
import { api, type User } from "../api.ts";
import { errorText, formatDateTime, t, type TextKey, hasText } from "../i18n.ts";
import { ResetKeySettings } from "./ResetKey.tsx";

/** `offerCut` : proposer de couper aussi l'IA et les portables reliés (inutile au tout premier changement). */
export function ChangePasswordForm({ onDone, offerCut = false }: { onDone?: () => void; offerCut?: boolean }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [cutAccess, setCutAccess] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (next !== confirm) return setMessage({ ok: false, text: t("auth.passwordMismatch") });
    try {
      await api("POST", "/api/auth/password", { currentPassword: current, newPassword: next, cutAccess });
      setCurrent("");
      setNext("");
      setConfirm("");
      setMessage({ ok: true, text: [t("security.password.done"), offerCut && t(cutAccess ? "security.password.cutDone" : "security.password.kept")].filter(Boolean).join(" ") });
      setCutAccess(false);
      onDone?.();
    } catch (e) {
      setMessage({ ok: false, text: errorText(e) });
    }
  };

  return (
    <form className="form" onSubmit={submit}>
      <label>
        {t("security.password.current")}
        <input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" required />
      </label>
      <label>
        {t("security.password.new")}
        <input type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" required minLength={12} />
      </label>
      <label>
        {t("auth.passwordConfirm")}
        <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required />
      </label>
      <p className="hint">{t("auth.passwordHint")}</p>
      {offerCut && <CutAccess checked={cutAccess} onChange={setCutAccess} />}
      {message && <p className={message.ok ? "success" : "error"}>{message.text}</p>}
      <button className="primary">{t("security.password.submit")}</button>
    </form>
  );
}

/** Case « couper aussi l'IA et les portables » : le mot de passe seul ne les arrête pas. */
export function CutAccess({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <>
      <label className="checkbox">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-describedby="cut-access-help" />
        {t("security.password.cut")}
      </label>
      <p className="hint" id="cut-access-help">{t("security.password.cutHelp")}</p>
    </>
  );
}

/** Enrolment: QR code and key, confirmation code, then the recovery codes (shown once). */
export function TwoFactorSetup({ onDone }: { onDone: () => void }) {
  const [secret, setSecret] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [code, setCode] = useState("");
  const [recovery, setRecovery] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // The secret is created as soon as the form appears. The ref makes sure it
  // is requested only once (React calls effects twice in development).
  const started = useRef(false);
  const start = async () => {
    setError(null);
    try {
      setSecret(await api("POST", "/api/auth/two-factor/start", {}));
    } catch (e) {
      setError(errorText(e));
    }
  };
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void start();
  }, []);

  const enable = async (event: FormEvent) => {
    event.preventDefault();
    try {
      const result = await api<{ recoveryCodes: string[] }>("POST", "/api/auth/two-factor/enable", { code });
      setRecovery(result.recoveryCodes);
    } catch (e) {
      setError(errorText(e));
    }
  };

  if (recovery) {
    return (
      <div className="form">
        <p className="notice">{t("security.2fa.recovery")}</p>
        <ul className="recovery-codes">
          {recovery.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <button className="primary" onClick={onDone}>
          {t("security.2fa.recoveryDone")}
        </button>
      </div>
    );
  }
  if (!secret) return error ? <p className="error">{error}</p> : <p>{t("common.loading")}</p>;
  const qr = qrcode(0, "M");
  qr.addData(secret.otpauthUrl);
  qr.make();
  return (
    <form className="form" onSubmit={enable}>
      <p>{t("security.2fa.scan")}</p>
      <img className="qr" src={qr.createDataURL(5, 4)} alt="QR code" width={qr.getModuleCount() * 5 + 40} />
      <code className="secret">{secret.secret.match(/.{1,4}/g)?.join(" ")}</code>
      <label>
        {t("security.2fa.confirm")}
        <input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" required />
      </label>
      {error && <p className="error">{error}</p>}
      <button className="primary">{t("security.2fa.enable")}</button>
    </form>
  );
}

interface Device {
  id: string;
  lastSeenAt: string;
  userAgent: string | null;
  ip: string | null;
  current: boolean;
}

/** Short description of a browser from its user agent. */
function deviceName(agent: string | null): string {
  if (!agent) return "?";
  const os = /iPad/.test(agent) ? "iPad" : /iPhone/.test(agent) ? "iPhone" : /Windows/.test(agent) ? "Windows" : /Mac OS/.test(agent) ? "Mac" : /Android/.test(agent) ? "Android" : /Linux/.test(agent) ? "Linux" : "";
  const browser = /Edg\//.test(agent) ? "Edge" : /Firefox\//.test(agent) ? "Firefox" : /Chrome\//.test(agent) ? "Chrome" : /Safari\//.test(agent) ? "Safari" : "";
  return [browser, os].filter(Boolean).join(" · ") || agent.slice(0, 40);
}

export function SecuritySettings({ user, onChanged }: { user: User; onChanged: () => void }) {
  const [enrolling, setEnrolling] = useState(false);
  return (
    <div className="settings-section">
      <h2>{t("security.resetKey.title")}</h2>
      <ResetKeySettings user={user} onChanged={onChanged} />
      <h2>{t("security.2fa.title")}</h2>
      <p>{user.totpEnabled ? t("security.2fa.on") : t("security.2fa.off")}</p>
      {!user.totpEnabled &&
        (enrolling ? (
          <TwoFactorSetup
            onDone={() => {
              setEnrolling(false);
              onChanged();
            }}
          />
        ) : (
          <button className="primary" onClick={() => setEnrolling(true)}>
            {t("security.2fa.start")}
          </button>
        ))}
      <h2>{t("security.password.title")}</h2>
      <ChangePasswordForm offerCut={user.role !== "reader"} />
    </div>
  );
}

export function DevicesSettings() {
  const [devices, setDevices] = useState<Device[] | null>(null);
  const load = () => void api<Device[]>("GET", "/api/auth/sessions").then(setDevices);
  useEffect(load, []);
  if (!devices) return <p>{t("common.loading")}</p>;
  return (
    <ul className="list">
      {devices.map((d) => (
        <li key={d.id}>
          <span>
            <strong>{deviceName(d.userAgent)}</strong> {d.current && <em>({t("devices.current")})</em>}
            <br />
            <small>
              {t("devices.lastSeen", { date: formatDateTime(d.lastSeenAt) })} · {d.ip}
            </small>
          </span>
          {!d.current && (
            <button onClick={() => void api("DELETE", `/api/auth/sessions/${d.id}`).then(load)}>{t("devices.signOut")}</button>
          )}
        </li>
      ))}
    </ul>
  );
}

interface ActivityEntry {
  at: string;
  username: string | null;
  action: string;
  ip: string | null;
  detail: Record<string, unknown> | null;
}

export function ActivitySettings() {
  const [entries, setEntries] = useState<ActivityEntry[] | null>(null);
  useEffect(() => void api<ActivityEntry[]>("GET", "/api/auth/activity").then(setEntries), []);
  if (!entries) return <p>{t("common.loading")}</p>;
  return (
    <table className="table">
      <tbody>
        {entries.map((e, i) => (
          <tr key={i} className={e.action.endsWith("failed") ? "row-warning" : ""}>
            <td>{formatDateTime(e.at)}</td>
            <td>{e.username ?? ""}</td>
            <td>{hasText(`activity.${e.action}`) ? t(`activity.${e.action}` as TextKey) : e.action}</td>
            <td>{e.ip ?? ""}</td>
            <td>
              <small>{e.detail ? JSON.stringify(e.detail) : ""}</small>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
