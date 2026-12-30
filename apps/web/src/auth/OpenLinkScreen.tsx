/**
 * Un lien de partage ouvert alors qu'un compte est déjà connecté dans ce
 * navigateur : l'ouvrir déconnecte ce compte (une seule session par navigateur),
 * donc on demande d'abord. Un lien périmé est signalé sans rien déconnecter.
 */
import { useState } from "react";
import { api, type SignedIn, type User } from "../api.ts";
import { errorText, t } from "../i18n.ts";

export function OpenLinkScreen({
  token,
  user,
  onStay,
  onOpened,
}: {
  token: string;
  user: User;
  onStay: () => void;
  onOpened: (result: SignedIn) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = async () => {
    setBusy(true);
    setError(null);
    try {
      onOpened(await api<SignedIn>("POST", "/api/auth/link", { token }));
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1>{t("links.confirm.title")}</h1>
        <p>{t("links.confirm.text", { name: user.displayName })}</p>
        <p className="hint">{t("links.testHint")}</p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="form-buttons">
          <button className="primary" onClick={onStay} disabled={busy} autoFocus>
            {t("links.confirm.stay")}
          </button>
          <button className="secondary" onClick={() => void open()} disabled={busy}>
            {t("links.confirm.open")}
          </button>
        </div>
      </div>
    </div>
  );
}
