/**
 * « Mot de passe oublié ? » : choisir un nouveau mot de passe avec la clé de
 * secours créée d'avance dans Réglages → Sécurité. Sans clé, l'écran dit quoi
 * faire : demander au propriétaire, ou passer par le serveur.
 */
import { useState, type FormEvent } from "react";
import { api } from "../api.ts";
import { errorText, t } from "../i18n.ts";
import { CutAccess } from "../settings/SecuritySettings.tsx";
import { AuthFooter } from "./AuthFooter.tsx";

export function ForgottenPasswordScreen({
  initialUsername,
  desktop,
  version,
  onBack,
  onDone,
}: {
  initialUsername: string;
  desktop?: "alone" | "server";
  version?: string;
  onBack: () => void;
  onDone: (username: string) => void;
}) {
  const [username, setUsername] = useState(initialUsername);
  const [key, setKey] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [cutAccess, setCutAccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (password !== confirm) return setError(t("auth.passwordMismatch"));
    setBusy(true);
    setError(null);
    try {
      await api("POST", "/api/auth/reset", { username, key, password, cutAccess });
      onDone(username);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  const back = (
    <button type="button" className="link" onClick={onBack}>
      {t("auth.forgot.back")}
    </button>
  );
  // Copie d'un serveur : le mot de passe est celui du serveur, c'est là qu'on le change.
  if (desktop === "server")
    return (
      <div className="auth-page">
        <div className="auth-card">
          <h1>{t("auth.forgot.title")}</h1>
          <p>{t("auth.forgot.onServer")}</p>
          {back}
        </div>
        <AuthFooter version={version} />
      </div>
    );
  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={submit}>
        <h1>{t("auth.forgot.title")}</h1>
        <p>{t("auth.forgot.intro")}</p>
        <label>
          {t("auth.username")}
          <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required autoFocus={!initialUsername} />
        </label>
        <label>
          {t("auth.forgot.key")}
          <input value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="xxxxx-xxxxx-xxxxx-xxxxx" required autoFocus={Boolean(initialUsername)} />
        </label>
        <label>
          {t("security.password.new")}
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" required minLength={12} />
        </label>
        <label>
          {t("auth.passwordConfirm")}
          <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required />
        </label>
        <p className="hint">{t("auth.passwordHint")}</p>
        <CutAccess checked={cutAccess} onChange={setCutAccess} />
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          {t("security.password.submit")}
        </button>
        {back}
        <details>
          <summary>{t("auth.forgot.noKey")}</summary>
          <p className="hint">{t("auth.forgot.noKeyMember")}</p>
          <p className="hint">{t(desktop === "alone" ? "auth.forgot.noKeyDesktop" : "auth.forgot.noKeyOwner")}</p>
        </details>
      </form>
      <AuthFooter version={version} />
    </div>
  );
}
