/** First-start and sign-in forms. */
import { useState, type FormEvent } from "react";
import { api, ApiError, type SignedIn } from "../api.ts";
import { errorText, t } from "../i18n.ts";
import { AuthFooter } from "./AuthFooter.tsx";
import { ForgottenPasswordScreen } from "./ForgottenPassword.tsx";

export function SetupScreen({
  onDone,
  version,
  existingBackups,
  codeRequired,
}: {
  onDone: (result: SignedIn) => void;
  version?: string;
  existingBackups: number;
  codeRequired: boolean;
}) {
  const [code, setCode] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (password !== confirm) return setError(t("auth.passwordMismatch"));
    setBusy(true);
    setError(null);
    try {
      onDone(await api<SignedIn>("POST", "/api/auth/setup", { username, displayName, password, code }));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={submit}>
        <h1>{t("auth.setup.title")}</h1>
        <p>{t("auth.setup.intro")}</p>
        {existingBackups > 0 ? (
          <p className="error" role="alert">{t("auth.setup.backupsFound", { count: existingBackups })}</p>
        ) : (
          <p className="hint">{t("auth.setup.alreadyHadTree")}</p>
        )}
        {codeRequired && (
          <label>
            {t("auth.setup.code")}
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="xxxx-xxxx" autoComplete="off" autoCapitalize="none" spellCheck={false} required autoFocus aria-describedby="setup-code-help" />
          </label>
        )}
        {codeRequired && <p className="hint" id="setup-code-help">{t("auth.setup.codeHelp")}</p>}
        <label>
          {t("auth.username")}
          <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required autoFocus={!codeRequired} />
        </label>
        <label>
          {t("auth.displayName")}
          <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} autoComplete="name" />
        </label>
        <label>
          {t("auth.password")}
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" required minLength={12} />
        </label>
        <label>
          {t("auth.passwordConfirm")}
          <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required />
        </label>
        <p className="hint">{t("auth.passwordHint")}</p>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          {t("auth.setup.submit")}
        </button>
      </form>
      <AuthFooter version={version} />
    </div>
  );
}

export function LoginScreen({
  onDone,
  notice,
  hint,
  desktop,
  version,
}: {
  onDone: (result: SignedIn) => void;
  notice?: string | null;
  hint?: string | null;
  desktop?: "alone" | "server";
  version?: string;
}) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [needsCode, setNeedsCode] = useState(false);
  const [remember, setRemember] = useState(false);
  const [forgotten, setForgotten] = useState(false);
  const [resetDone, setResetDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onDone(await api<SignedIn>("POST", "/api/auth/login", { username, password, code, remember }));
    } catch (e) {
      if (e instanceof ApiError && e.code === "code_required") setNeedsCode(true);
      else setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  if (forgotten)
    return (
      <ForgottenPasswordScreen
        initialUsername={username}
        desktop={desktop}
        version={version}
        onBack={() => setForgotten(false)}
        onDone={(name) => {
          setUsername(name);
          setPassword("");
          setError(null);
          setResetDone(true);
          setForgotten(false);
        }}
      />
    );
  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={submit}>
        <h1>{t("app.title")}</h1>
        <h2>{t("auth.login.title")}</h2>
        {notice && (
          <p className="notice warn" role="alert">
            {notice}
          </p>
        )}
        {resetDone && <p className="success" role="status">{t("auth.forgot.done")}</p>}
        {hint && <p className="hint">{hint}</p>}
        <label>
          {t("auth.username")}
          <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required autoFocus />
        </label>
        <label>
          {t("auth.password")}
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        </label>
        {needsCode && (
          <label>
            {t("auth.code")}
            <input value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" inputMode="text" required autoFocus />
          </label>
        )}
        <label className="checkbox">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          {t("auth.remember")}
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          {t("auth.login.submit")}
        </button>
        <button type="button" className="link" onClick={() => setForgotten(true)}>
          {t("auth.forgot.open")}
        </button>
      </form>
      <AuthFooter version={version} />
    </div>
  );
}
