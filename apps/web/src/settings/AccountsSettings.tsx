/**
 * Réglages → Comptes et partage (propriétaire seulement).
 *
 * Trois cartes : les comptes (éditeur : modifie l'arbre ; lecteur : consulte
 * sans rien modifier) et les liens de partage
 * (lecture seule, sans mot de passe). Le propriétaire choisit, pour chaque lecteur
 * et chaque lien, s'il voit aussi les personnes vivantes et ce qui est privé.
 * Le mot de passe provisoire d'un compte et l'adresse d'un lien ne sont montrés
 * qu'une fois, à la création : le serveur ne les garde pas en clair.
 * La troisième carte règle qui est tenu pour vivant et ce qu'un nouvel accès montre au départ.
 */
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api, type Role } from "../api.ts";
import { DEFAULT_PREFERENCES, PRIVACY_YEARS, type Preferences, type PrivacyRules } from "@stemma84/core";
import { BranchChoice, branchBody, branchSummary, type Branch, type BranchDraft } from "./BranchChoice.tsx";
import { errorText, formatDateTime, t, type TextKey } from "../i18n.ts";

/** Ce qu'un lecteur ou un lien voit en plus des personnes décédées. */
type Shows = PrivacyRules["shows"];
const SHOWS = ["living", "privatePeople", "privateActs"] as const;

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
  shows: Shows;
  branch: Branch | null;
  ai: boolean;
  contributes: boolean;
}

/** Durées proposées pour un lien, en jours ; null = jusqu'à ce qu'on le retire. */
const LINK_DAYS = [7, 30, 365, null] as const;

/** Adresse à envoyer : le jeton est dans la partie après #, qui n'est jamais envoyée aux serveurs ni gardée dans leurs journaux. */
export const shareUrl = (token: string) => `${location.origin}${location.pathname}#/partage/${token}`;

export function AccountsSettings() {
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [rules, setRules] = useState<PrivacyRules | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    api<Account[]>("GET", "/api/accounts").then(setAccounts, (e) => setError(errorText(e)));
    api<Preferences>("GET", "/api/preferences").then((p) => setRules(p.privacy), (e) => setError(errorText(e)));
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

  if (!accounts || !rules) return <p>{error ?? t("common.loading")}</p>;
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
        <NewAccount defaults={rules.shows} onCreated={load} />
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
                <LinkRow key={l.id} link={l} act={act} />
              ))}
            </tbody>
          </table>
        )}
        <NewLink defaults={rules.shows} onCreated={load} />
      </div>
      <PrivacyCard saved={rules} onSaved={load} />
    </>
  );
}

/** Règles de confidentialité de l'arbre (préférences, `privacy`). */
function PrivacyCard({ saved, onSaved }: { saved: PrivacyRules; onSaved: () => void }) {
  const [rules, setRules] = useState(saved);
  const [living, setLiving] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const count = useCallback(() => {
    api<{ count: number }>("GET", "/api/accounts/living").then((r) => setLiving(r.count), () => setLiving(null));
  }, []);
  useEffect(count, [count]);

  const change = (part: Partial<PrivacyRules>) => {
    setMessage(null);
    setRules({ ...rules, ...part });
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    try {
      // Relues juste avant : une autre préférence a pu changer entre-temps.
      const current = await api<Preferences>("GET", "/api/preferences");
      const stored = await api<Preferences>("PUT", "/api/preferences", { ...current, privacy: rules });
      setRules(stored.privacy);
      setMessage(t("privacy.saved"));
      count();
      onSaved();
    } catch (e) {
      setError(errorText(e));
    }
  };
  const years = (key: "livingYears" | "parentYears") => (
    <label>
      {t(`privacy.${key}`)}
      <input
        type="number"
        required
        min={PRIVACY_YEARS[key].min}
        max={PRIVACY_YEARS[key].max}
        value={rules[key] || ""}
        onChange={(e) => change({ [key]: Number(e.target.value) })}
      />
    </label>
  );

  return (
    <div className="card">
      <h2>{t("privacy.title")}</h2>
      <p className="hint">{t("privacy.hint")}</p>
      <form className="form edit-form" onSubmit={submit}>
        {years("livingYears")}
        {years("parentYears")}
        <label className="checkbox">
          <input type="checkbox" checked={rules.undatedIsLiving} onChange={(e) => change({ undatedIsLiving: e.target.checked })} />
          {t("privacy.undated")}
        </label>
        {living !== null && <p className="hint">{t("privacy.count", { n: living })}</p>}
        <ShowsChoice legend={t("privacy.defaults")} value={rules.shows} onChange={(part) => change({ shows: { ...rules.shows, ...part } })} />
        {error && <p className="error">{error}</p>}
        {message && <p role="status">{message}</p>}
        <div className="form-buttons">
          <button className="primary">{t("edit.save")}</button>
          <button type="button" className="secondary" onClick={() => change(DEFAULT_PREFERENCES.privacy)}>
            {t("privacy.reset")}
          </button>
        </div>
      </form>
    </div>
  );
}

function LinkRow({ link: l, act }: { link: Account; act: (run: () => Promise<unknown>) => Promise<void> }) {
  const [choosing, setChoosing] = useState(false);
  const [limiting, setLimiting] = useState(false);
  return (
    <>
      <tr className={l.disabled || l.expired ? "row-muted" : ""}>
        <td>
          {l.displayName}
          <br />
          <small>{showsSummary(l.shows)}</small>
          <BranchLine branch={l.branch} />
          {!l.expired && <ContributesChoice checked={l.contributes} onChange={(contributes) => void act(() => api("PATCH", `/api/accounts/${l.id}`, { contributes }))} />}
        </td>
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
            <button className="secondary" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>
              {t("shows.button")}
            </button>
          )}
          {!l.expired && (
            <button className="secondary" aria-expanded={limiting} onClick={() => setLimiting(!limiting)}>
              {t("branch.button")}
            </button>
          )}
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
      {choosing && <ShowsRow account={l} act={act} />}
      {limiting && <BranchRow account={l} act={act} onClose={() => setLimiting(false)} />}
    </>
  );
}

/** « Tout est montré », ou la liste de ce qui est masqué. */
function showsSummary(shows: Shows): string {
  const hidden = SHOWS.filter((k) => !shows[k]).map((k) => t(`shows.${k}.short` as TextKey));
  return hidden.length === 0 ? t("shows.all") : t("shows.hidden", { list: hidden.join(", ") });
}

function ShowsChoice({ legend, value, onChange }: { legend?: string; value: Shows; onChange: (change: Partial<Shows>) => void }) {
  return (
    <fieldset className="role-choice">
      <legend>{legend ?? t("shows.legend")}</legend>
      {SHOWS.map((k) => (
        <label key={k} className="checkbox">
          <input type="checkbox" checked={value[k]} onChange={(e) => onChange({ [k]: e.target.checked })} />
          {t(`shows.${k}` as TextKey)}
        </label>
      ))}
    </fieldset>
  );
}

/** Choix d'un accès déjà donné : enregistré à chaque case. */
function ShowsRow({ account, act }: { account: Account; act: (run: () => Promise<unknown>) => Promise<void> }) {
  return (
    <tr>
      <td colSpan={4}>
        <ShowsChoice value={account.shows} onChange={(shows) => act(() => api("PATCH", `/api/accounts/${account.id}`, { shows }))} />
        <p className="hint">{t("shows.savedHint")}</p>
      </td>
    </tr>
  );
}

function BranchLine({ branch }: { branch: Branch | null }) {
  const text = branchSummary(branch);
  return text ? (
    <>
      <br />
      <small>{text}</small>
    </>
  ) : null;
}

/** Partie de l'arbre ouverte à un accès déjà donné : changée au clic sur Enregistrer. */
function BranchRow({ account, act, onClose }: { account: Account; act: (run: () => Promise<unknown>) => Promise<void>; onClose: () => void }) {
  const [draft, setDraft] = useState<BranchDraft>(account.branch?.personName === null ? "incomplete" : account.branch);
  return (
    <tr>
      <td colSpan={4}>
        <div className="edit-form">
          <BranchChoice initial={account.branch} onChange={setDraft} />
          <div className="form-buttons">
            <button
              className="primary"
              disabled={draft === "incomplete"}
              onClick={() => {
                if (draft === "incomplete") return;
                onClose();
                void act(() => api("PATCH", `/api/accounts/${account.id}`, { branch: branchBody(draft) }));
              }}
            >
              {t("edit.save")}
            </button>
            <button className="secondary" onClick={onClose}>
              {t("common.cancel")}
            </button>
          </div>
        </div>
      </td>
    </tr>
  );
}

/** « Je sais quelque chose » : ce visiteur peut écrire au propriétaire. */
function ContributesChoice({ checked, onChange }: { checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="checkbox" title={t("accounts.contributesHint")}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {t("accounts.contributes")}
    </label>
  );
}

function AiChoice({ checked, onChange }: { checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="checkbox">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {t("accounts.ai")}
    </label>
  );
}

function AccountRow({ account: a, act }: { account: Account; act: (run: () => Promise<unknown>) => Promise<void> }) {
  const [password, setPassword] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [limiting, setLimiting] = useState(false);
  const owner = a.role === "owner";
  return (
    <>
      <tr className={a.disabled ? "row-muted" : ""}>
        <td>
          {a.displayName}
          <br />
          <small>{a.username}</small>
          {a.role === "reader" && (
            <>
              <br />
              <small>{showsSummary(a.shows)}</small>
            </>
          )}
          <BranchLine branch={a.branch} />
          {a.role === "reader" && <ContributesChoice checked={a.contributes} onChange={(contributes) => void act(() => api("PATCH", `/api/accounts/${a.id}`, { contributes }))} />}
          {a.role === "editor" && <AiChoice checked={a.ai} onChange={(ai) => void act(() => api("PATCH", `/api/accounts/${a.id}`, { ai }))} />}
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
              {a.role === "reader" && (
                <button className="secondary" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>
                  {t("shows.button")}
                </button>
              )}
              <button className="secondary" aria-expanded={limiting} onClick={() => setLimiting(!limiting)}>
                {t("branch.button")}
              </button>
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
      {choosing && a.role === "reader" && <ShowsRow account={a} act={act} />}
      {limiting && !owner && <BranchRow account={a} act={act} onClose={() => setLimiting(false)} />}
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

function NewAccount({ defaults, onCreated }: { defaults: Shows; onCreated: () => void }) {
  const [open, setOpen] = useState(false);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<Role>("reader");
  const [shows, setShows] = useState(defaults);
  const [branch, setBranch] = useState<BranchDraft>(null);
  const [ai, setAi] = useState(false);
  const [contributes, setContributes] = useState(false);
  const [created, setCreated] = useState<{ username: string; password: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (branch === "incomplete") return setError(t("branch.missing"));
    try {
      const result = await api<{ password: string }>("POST", "/api/accounts", { username, displayName, role, shows, branch: branchBody(branch), ai: role === "editor" && ai, contributes: role === "reader" && contributes });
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
        <button
          className="primary"
          onClick={() => {
            setShows(defaults);
            setBranch(null);
            setAi(false);
            setContributes(false);
            setOpen(true);
          }}
        >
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
          {role === "reader" && <ShowsChoice value={shows} onChange={(change) => setShows({ ...shows, ...change })} />}
          <BranchChoice initial={null} onChange={setBranch} />
          {role === "reader" && <ContributesChoice checked={contributes} onChange={setContributes} />}
          {role === "editor" && <AiChoice checked={ai} onChange={setAi} />}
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

function NewLink({ defaults, onCreated }: { defaults: Shows; onCreated: () => void }) {
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [days, setDays] = useState<number | null>(30);
  const [shows, setShows] = useState(defaults);
  const [branch, setBranch] = useState<BranchDraft>(null);
  const [contributes, setContributes] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (branch === "incomplete") return setError(t("branch.missing"));
    try {
      const result = await api<{ token: string }>("POST", "/api/accounts/links", { label, days, shows, branch: branchBody(branch), contributes });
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
      {url && (
        <>
          <OneTimeSecret label={t("links.created")} value={url} onClose={() => setUrl(null)} />
          <p className="hint">{t("links.testHint")}</p>
        </>
      )}
      {!open ? (
        <button
          className="primary"
          onClick={() => {
            setShows(defaults);
            setBranch(null);
            setContributes(false);
            setOpen(true);
          }}
        >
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
          <ShowsChoice value={shows} onChange={(change) => setShows({ ...shows, ...change })} />
          <BranchChoice initial={null} onChange={setBranch} />
          <ContributesChoice checked={contributes} onChange={setContributes} />
          {contributes && <p className="hint">{t("accounts.contributesHint")}</p>}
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
