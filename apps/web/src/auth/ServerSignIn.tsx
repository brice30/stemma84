/**
 * Application Windows reliée à un serveur : adresse du serveur, puis identifiant
 * et mot de passe habituels, les mêmes que dans le navigateur. Le PC reçoit une
 * copie de l'arbre et ce même compte (apps/server/src/sync/client.ts).
 * Montré au premier lancement, et dans Réglages → Synchronisation.
 */
import { useState, type FormEvent } from "react";
import { ApiError, api, type SignedIn } from "../api.ts";
import { errorText, hasText, t, type TextKey } from "../i18n.ts";
import { AuthFooter } from "./AuthFooter.tsx";

function useServerSignIn(onDone: (account: { username: string; password: string }) => Promise<void> | void) {
  const [url, setUrl] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [needsCode, setNeedsCode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("POST", "/api/desktop/sync/sign-in", { url, username, password, code });
      await onDone({ username, password });
    } catch (e) {
      const key = e instanceof ApiError ? `sync.error.${e.code}` : "";
      if (e instanceof ApiError && e.code === "code_required") setNeedsCode(true);
      else setError(hasText(key) ? t(key as TextKey) : errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const fields = (
    <>
      <label>
        {t("sync.serverUrl")}
        <input value={url} onChange={(e) => setUrl(e.target.value)} required placeholder="https://genealogie.example.org" inputMode="url" autoComplete="url" spellCheck={false} />
      </label>
      <label>
        {t("auth.username")}
        <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required />
      </label>
      <label>
        {t("auth.password")}
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
      </label>
      {needsCode && (
        <label>
          {t("auth.code")}
          <input value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" required autoFocus />
        </label>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </>
  );
  return { submit, fields, busy };
}

/** Premier lancement : aucun compte sur ce PC. */
export function ServerSignInScreen({ onDone, version }: { onDone: (result: SignedIn) => void; version?: string }) {
  const { submit, fields, busy } = useServerSignIn(async (account) => onDone(await api<SignedIn>("POST", "/api/auth/login", account)));
  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={submit}>
        <h1>{t("sync.signIn.title")}</h1>
        <p>{t("sync.signIn.intro")}</p>
        {fields}
        <button className="primary" disabled={busy}>
          {t(busy ? "sync.signIn.busy" : "auth.login.submit")}
        </button>
        <p className="hint">{t("sync.signIn.modeHint")}</p>
      </form>
      <AuthFooter version={version} />
    </div>
  );
}

/** Dans les réglages : l'arbre de ce PC sera remplacé par celui du serveur. */
export function ServerSignInForm({ onDone, disabled }: { onDone: () => void; disabled: boolean }) {
  const { submit, fields, busy } = useServerSignIn(onDone);
  return (
    <form
      className="form edit-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (confirm(t("sync.connectConfirm"))) void submit(event);
      }}
    >
      {fields}
      <div className="form-buttons">
        <button className="primary" disabled={disabled || busy}>
          {t("sync.connect")}
        </button>
      </div>
    </form>
  );
}
