/** Clé de secours en cas de mot de passe oublié : création (Réglages → Sécurité) et rappel au propriétaire qui n'en a pas. */
import { useState, type FormEvent } from "react";
import { api, type User } from "../api.ts";
import { errorText, t } from "../i18n.ts";
import { OneTimeSecret } from "./AccountsSettings.tsx";

const LATER_KEY = "stemma84.resetKeyLater";

export function ResetKeySettings({ user, onChanged }: { user: User; onChanged: () => void }) {
  const [asking, setAsking] = useState(false);
  const [password, setPassword] = useState("");
  const [key, setKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const create = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    try {
      setKey((await api<{ key: string }>("POST", "/api/auth/reset-key", { password })).key);
      setPassword("");
    } catch (e) {
      setError(errorText(e));
    }
  };

  if (key) return <OneTimeSecret label={t("security.resetKey.note")} value={key} onClose={onChanged} />;
  return (
    <>
      <p>{t(user.hasResetKey ? "security.resetKey.on" : "security.resetKey.off")}</p>
      {asking ? (
        <form className="form" onSubmit={create}>
          {user.hasResetKey && <p className="hint">{t("security.resetKey.replaces")}</p>}
          <label>
            {t("security.password.current")}
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required autoFocus />
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="primary">{t("security.resetKey.create")}</button>
        </form>
      ) : (
        <button className={user.hasResetKey ? "secondary" : "primary"} onClick={() => setAsking(true)}>
          {t(user.hasResetKey ? "security.resetKey.renew" : "security.resetKey.create")}
        </button>
      )}
    </>
  );
}

/** Personne d'autre ne peut dépanner le propriétaire : on lui propose une clé avant qu'il en ait besoin. */
export function ResetKeyReminder({ user, onOpen }: { user: User; onOpen: () => void }) {
  const [hidden, setHidden] = useState(() => localStorage.getItem(LATER_KEY) !== null);
  if (hidden || user.hasResetKey) return null;
  return (
    <div className="alert info" role="status">
      {t("security.resetKey.reminder")}{" "}
      <button className="link" onClick={onOpen}>
        {t("security.resetKey.create")}
      </button>{" "}
      ·{" "}
      <button
        className="link"
        onClick={() => {
          localStorage.setItem(LATER_KEY, "1");
          setHidden(true);
        }}
      >
        {t("security.resetKey.hide")}
      </button>
    </div>
  );
}
