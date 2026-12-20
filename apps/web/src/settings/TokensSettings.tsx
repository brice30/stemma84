/**
 * Réglages → Accès de l'IA (propriétaire) : jetons d'accès personnels.
 *
 * Un jeton permet à un programme (Claude, par le serveur MCP de Stemma84) de
 * travailler sur l'arbre en votre nom, sans votre mot de passe : lecture seule,
 * ou lecture et propositions (que l'on accepte dans Suivi → Propositions de
 * l'IA). Rien que l'arbre (ni comptes, ni sauvegardes). Montré une seule fois,
 * retirable à tout moment. L'adresse du serveur MCP est rappelée sous la liste.
 */
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "../api.ts";
import { errorText, formatDateTime, t, type TextKey } from "../i18n.ts";
import { OneTimeSecret } from "./AccountsSettings.tsx";
import { McpGuide } from "./McpGuide.tsx";

interface Token {
  id: string;
  name: string;
  scope: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

export function TokensSettings() {
  const [tokens, setTokens] = useState<Token[] | null>(null);
  const [name, setName] = useState("");
  const [scope, setScope] = useState<"read" | "propose">("read");
  const [created, setCreated] = useState<string | null>(null);
  /** Dernier jeton créé : le mode d'emploi le reprend tant qu'on reste sur l'écran. */
  const [guideToken, setGuideToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    api<Token[]>("GET", "/api/tokens").then(setTokens, (e) => setError(errorText(e)));
  }, []);
  useEffect(load, [load]);

  const create = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    try {
      const token = (await api<{ token: string }>("POST", "/api/tokens", { name, scope })).token;
      setCreated(token);
      setGuideToken(token);
      setName("");
    } catch (e) {
      setError(errorText(e));
    }
    load();
  };

  const revoke = async (token: Token) => {
    if (!confirm(t("tokens.revokeConfirm", { name: token.name }))) return;
    try {
      await api("DELETE", `/api/tokens/${token.id}`);
    } catch (e) {
      setError(errorText(e));
    }
    load();
  };

  if (!tokens) return <p>{error ?? t("common.loading")}</p>;
  return (
    <div className="card">
      <h2>{t("tokens.title")}</h2>
      <p className="hint">{t("tokens.hint")}</p>
      {tokens.length > 0 && (
        <table className="table accounts-table">
          <thead>
            <tr>
              <th>{t("tokens.name")}</th>
              <th>{t("tokens.created")}</th>
              <th>{t("tokens.lastUsed")}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {tokens.map((tk) => (
              <tr key={tk.id} className={tk.revokedAt ? "row-muted" : ""}>
                <td>
                  {tk.name}
                  <br />
                  <small>{t(`tokens.scope.${tk.scope}` as TextKey)}</small>
                </td>
                <td>{formatDateTime(tk.createdAt)}</td>
                <td>{formatDateTime(tk.lastUsedAt)}</td>
                <td className="row-actions">
                  {tk.revokedAt ? (
                    <small>{t("tokens.revokedOn", { date: formatDateTime(tk.revokedAt) })}</small>
                  ) : (
                    <button className="secondary danger" onClick={() => void revoke(tk)}>
                      {t("tokens.revoke")}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {created && <OneTimeSecret label={t("tokens.createdLabel")} value={created} onClose={() => setCreated(null)} />}
      <form className="form edit-form" onSubmit={create}>
        <label>
          {t("tokens.name")}
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} placeholder={t("tokens.nameExample")} />
        </label>
        <fieldset className="role-choice">
          <legend>{t("tokens.scope")}</legend>
          {(["read", "propose"] as const).map((s) => (
            <label key={s} className="radio">
              <input type="radio" name="scope" checked={scope === s} onChange={() => setScope(s)} />
              <span>
                <strong>{t(`tokens.scope.${s}`)}</strong> — {t(`tokens.scope.${s}.hint`)}
              </span>
            </label>
          ))}
        </fieldset>
        <div className="form-buttons">
          <button className="primary">{t("tokens.create")}</button>
        </div>
      </form>
      <McpGuide token={guideToken} />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
