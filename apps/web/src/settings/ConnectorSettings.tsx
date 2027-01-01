/**
 * Réglages → Accès de l'IA, premier cadre : le connecteur Claude (OAuth).
 *
 * On ajoute Stemma84 comme connecteur dans son compte Claude (claude.ai), avec
 * l'adresse montrée ici, puis on clique sur « Autoriser » dans Stemma84 : le
 * connecteur marche alors partout où l'on utilise ce compte (navigateur,
 * tablette, téléphone, ordinateur). Il faut que Stemma84 soit en ligne en https.
 * Les accès donnés sont listés et se retirent ici (apps/server/src/routes/oauth.ts).
 */
import { useCallback, useEffect, useState } from "react";
import { api } from "../api.ts";
import { errorText, formatDateTime, t, type TextKey } from "../i18n.ts";
import { RichText } from "../help/HelpButton.tsx";
import { ConfirmedAddress } from "./OnlineAddress.tsx";
import { CopyBlock } from "./McpGuide.tsx";

interface Grant {
  id: string;
  clientName: string;
  site: string;
  scope: string;
  createdAt: string;
  lastUsedAt: string | null;
}

export function ConnectorSettings() {
  const [data, setData] = useState<{ mcpUrl: string; grants: Grant[] } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    api<{ mcpUrl: string; grants: Grant[] }>("GET", "/api/oauth/grants").then(
      setData,
      (e) => setError(errorText(e)),
    );
  }, []);
  useEffect(load, [load]);

  const revoke = async (grant: Grant) => {
    if (
      !confirm(
        t("connector.revokeConfirm", {
          name: grant.clientName,
          site: grant.site,
        }),
      )
    )
      return;
    try {
      await api("DELETE", `/api/oauth/grants/${grant.id}`);
    } catch (e) {
      setError(errorText(e));
    }
    load();
  };

  if (!data) return <div className="card">{error ?? t("common.loading")}</div>;
  const notHttps = !data.mcpUrl.startsWith("https://");
  return (
    <div className="card connector-card">
      <h2>{t("connector.title")}</h2>
      <p className="hint">{t("connector.hint")}</p>
      <CopyBlock text={data.mcpUrl} label={t("connector.urlLabel")} />
      <ConfirmedAddress onChanged={load} />
      {notHttps && (
        <p className="notice" role="note">
          {t("connector.httpWarning")}
        </p>
      )}
      <div className="mcp-steps">
        <RichText text={t("connector.steps")} />
      </div>
      <h3>{t("connector.grants")}</h3>
      {data.grants.length === 0 ? (
        <p className="hint">{t("connector.none")}</p>
      ) : (
        <table className="table accounts-table">
          <thead>
            <tr>
              <th>{t("connector.client")}</th>
              <th>{t("connector.authorizedOn")}</th>
              <th>{t("tokens.lastUsed")}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {data.grants.map((g) => (
              <tr key={g.id}>
                <td>
                  {g.clientName} <small>({g.site})</small>
                  <br />
                  <small>{t(`tokens.scope.${g.scope}` as TextKey)}</small>
                </td>
                <td>{formatDateTime(g.createdAt)}</td>
                <td>{formatDateTime(g.lastUsedAt)}</td>
                <td className="row-actions">
                  <button
                    className="secondary danger"
                    onClick={() => void revoke(g)}
                  >
                    {t("tokens.revoke")}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
