/**
 * Réglages → Comptes et partage (propriétaire seulement).
 *
 * Deux cartes : les comptes (éditeur : modifie l'arbre ; lecteur : consulte
 * sans les personnes vivantes ni les données privées) et les liens de partage
 * (lecture seule, sans mot de passe). Le mot de passe provisoire d'un compte et
 * l'adresse d'un lien ne sont montrés qu'une fois, à la création : le serveur ne
 * les garde pas en clair.
 */
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api, type Role } from "../api.ts";
import { errorText, formatDateTime, t, type TextKey } from "../i18n.ts";

interface Account {
  id: string;
  username: string;
  displayName: string;
  role: Role;
  kind: "account" | "link";
  createdAt: string;
  disabled: boolean;
  expiresAt: string | null;
  expired: boolean;
  lastSeenAt: string | null;
  totpEnabled: boolean;
  mustChangePassword: boolean;
}

/** Durées proposées pour un lien, en jours ; null = jusqu'à ce qu'on le retire. */
const LINK_DAYS = [7, 30, 365, null] as const;

/** Adresse à envoyer : le jeton est dans la partie après #, qui n'est jamais envoyée aux serveurs ni gardée dans leurs journaux. */
export const shareUrl = (token: string) => `${location.origin}${location.pathname}#/partage/${token}`;

export function AccountsSettings() {
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    api<Account[]>("GET", "/api/accounts").then(setAccounts, (e) => setError(errorText(e)));
  }, []);
  useEffect(load, [load]);

  const act = async (run: () => Promise<unknown>) => {
    setError(null);
    try {
      await run();
    } catch (e) {
      setError(errorText(e));
    }
    load();
  };

  if (!accounts) return <p>{error ?? t("common.loading")}</p>;
  const people = accounts.filter((a) => a.kind === "account");
  const links = accounts.filter((a) => a.kind === "link");
  return (
    <>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="card">
        <h2>{t("accounts.title")}</h2>
        <p className="hint">{t("accounts.hint")}</p>
        <table className="table accounts-table">
          <thead>
            <tr>
              <th>{t("accounts.name")}</th>
              <th>{t("accounts.role")}</th>
              <th>{t("accounts.lastSeen")}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {people.map((a) => (
              <AccountRow key={a.id} account={a} act={act} />
            ))}
          </tbody>
        </table>
        <NewAccount onCreated={load} />
      </div>
      <div className="card">
        <h2>{t("links.title")}</h2>
        <p className="hint">{t("links.hint")}</p>
        {links.length > 0 && (
          <table className="table accounts-table">
            <thead>
              <tr>
                <th>{t("links.label")}</th>
                <th>{t("links.validity")}</th>
                <th>{t("accounts.lastSeen")}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {links.map((l) => (
                <tr key={l.id} className={l.disabled || l.expired ? "row-muted" : ""}>
                  <td>{l.displayName}</td>
                  <td>
                    {l.disabled
                      ? t("accounts.disabled")
                      : l.expired
                        ? t("links.expired")
                        : l.expiresAt
                          ? t("links.until", { date: formatDateTime(l.expiresAt) })
                          : t("links.noLimit")}
                  </td>
                  <td>{formatDateTime(l.lastSeenAt)}</td>
                  <td className="row-actions">
                    {!l.expired && (
                      <button className="secondary" onClick={() => act(() => api("PATCH", `/api/accounts/${l.id}`, { disabled: !l.disabled }))}>
                        {l.disabled ? t("accounts.enable") : t("links.suspend")}
                      </button>
                    )}
                    <button
                      className="secondary danger"
                      onClick={() => confirm(t("links.deleteConfirm", { name: l.displayName })) && act(() => api("DELETE", `/api/accounts/${l.id}`))}
                    >
                      {t("edit.delete")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <NewLink onCreated={load} />
      </div>
    </>
  );
}

function AccountRow({ account: a, act }: { account: Account; act: (run: () => Promise<unknown>) => Promise<void> }) {
  const [password, setPassword] = useState<string | null>(null);
  const owner = a.role === "owner";
  return (
    <>
      <tr className={a.disabled ? "row-muted" : ""}>
        <td>
          {a.displayName}
          <br />
          <small>{a.username}</small>
        </td>
        <td>
          {owner ? (
            t("role.owner")
          ) : (
            <select
              value={a.role}
              aria-label={t("accounts.role")}
              onChange={(e) => act(() => api("PATCH", `/api/accounts/${a.id}`, { role: e.target.value }))}
            >
              <option value="editor">{t("role.editor")}</option>
              <option value="reader">{t("role.reader")}</option>
            </select>
          )}
          {a.disabled && <small> · {t("accounts.disabled")}</small>}
          {!a.disabled && a.mustChangePassword && <small> · {t("accounts.waiting")}</small>}
        </td>
        <td>{formatDateTime(a.lastSeenAt)}</td>
        <td className="row-actions">
          {!owner && (
            <>
              <button
                className="secondary"
                onClick={() =>
                  confirm(t("accounts.resetConfirm", { name: a.displayName })) &&
                  act(async () => setPassword((await api<{ password: string }>("POST", `/api/accounts/${a.id}/password`, {})).password))
                }
              >
                {t("accounts.reset")}
              </button>
              <button className="secondary" onClick={() => act(() => api("PATCH", `/api/accounts/${a.id}`, { disabled: !a.disabled }))}>
                {a.disabled ? t("accounts.enable") : t("accounts.disable")}
              </button>
              <button
                className="secondary danger"
                onClick={() => confirm(t("accounts.deleteConfirm", { name: a.displayName })) && act(() => api("DELETE", `/api/accounts/${a.id}`))}
              >
                {t("edit.delete")}
              </button>
            </>
          )}
        </td>
      </tr>
      {password && (
        <tr>
          <td colSpan={4}>
            <OneTimeSecret label={t("accounts.tempPassword", { name: a.username })} value={password} onClose={() => setPassword(null)} />
          </td>
        </tr>
      )}
    </>
  );
}

function NewAccount({ onCreated }: { onCreated: () => void }) {
  const [open, setOpen] = useState(false);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<Role>("reader");
  const [created, setCreated] = useState<{ username: string; password: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    try {
      const result = await api<{ password: string }>("POST", "/api/accounts", { username, displayName, role });
      setCreated({ username, password: result.password });
      setUsername("");
      setDisplayName("");
      setOpen(false);
      onCreated();
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <>
      {created && (
        <OneTimeSecret label={t("accounts.tempPassword", { name: created.username })} value={created.password} onClose={() => setCreated(null)} />
      )}
      {!open ? (
        <button className="primary" onClick={() => setOpen(true)}>
          {t("accounts.add")}
        </button>
      ) : (
        <form className="form edit-form" onSubmit={submit}>
          <label>
            {t("accounts.displayName")}
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={100} />
          </label>
          <label>
            {t("auth.username")}
            <input value={username} onChange={(e) => setUsername(e.target.value)} required autoComplete="off" maxLength={40} />
          </label>
          <fieldset className="role-choice">
            <legend>{t("accounts.role")}</legend>
            {(["reader", "editor"] as const).map((r) => (
              <label key={r} className="radio">
                <input type="radio" name="role" checked={role === r} onChange={() => setRole(r)} />
                <span>
                  <strong>{t(`role.${r}`)}</strong> — {t(`role.${r}.hint` as TextKey)}
                </span>
              </label>
            ))}
          </fieldset>
          {error && <p className="error">{error}</p>}
          <div className="form-buttons">
            <button className="primary">{t("accounts.create")}</button>
            <button type="button" className="secondary" onClick={() => setOpen(false)}>
              {t("common.cancel")}
            </button>
          </div>
        </form>
      )}
    </>
  );
}

function NewLink({ onCreated }: { onCreated: () => void }) {
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [days, setDays] = useState<number | null>(30);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    try {
      const result = await api<{ token: string }>("POST", "/api/accounts/links", { label, days });
      setUrl(shareUrl(result.token));
      setLabel("");
      setOpen(false);
      onCreated();
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <>
      {url && <OneTimeSecret label={t("links.created")} value={url} onClose={() => setUrl(null)} />}
      {!open ? (
        <button className="primary" onClick={() => setOpen(true)}>
          {t("links.add")}
        </button>
      ) : (
        <form className="form edit-form" onSubmit={submit}>
          <label>
            {t("links.label")}
            <input value={label} onChange={(e) => setLabel(e.target.value)} required maxLength={100} placeholder={t("links.labelExample")} />
          </label>
          <label>
            {t("links.validity")}
            <select value={days ?? ""} onChange={(e) => setDays(e.target.value ? Number(e.target.value) : null)}>
              {LINK_DAYS.map((d) => (
                <option key={d ?? "none"} value={d ?? ""}>
                  {d === null ? t("links.noLimit") : t("links.days", { n: d })}
                </option>
              ))}
            </select>
          </label>
          {error && <p className="error">{error}</p>}
          <div className="form-buttons">
            <button className="primary">{t("links.create")}</button>
            <button type="button" className="secondary" onClick={() => setOpen(false)}>
              {t("common.cancel")}
            </button>
          </div>
        </form>
      )}
    </>
  );
}

/** Secret montré une seule fois, avec un bouton pour le copier. */
export function OneTimeSecret({ label, value, onClose }: { label: string; value: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="notice one-time" role="status">
      <p>{label}</p>
      <p>
        <code className="secret">{value}</code>
      </p>
      <p className="hint">{t("accounts.onlyOnce")}</p>
      <div className="form-buttons">
        <button type="button" className="secondary" onClick={copy}>
          {copied ? t("accounts.copied") : t("accounts.copy")}
        </button>
        <button type="button" className="secondary" onClick={onClose}>
          {t("accounts.done")}
        </button>
      </div>
    </div>
  );
}
