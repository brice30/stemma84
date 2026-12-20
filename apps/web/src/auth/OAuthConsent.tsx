/**
 * Écran « Autoriser l'accès à votre arbre », ouvert par un connecteur (Claude…)
 * à l'adresse #/autoriser/<demande> (voir apps/server/src/routes/oauth.ts).
 *
 * Il passe après la connexion : AuthGate garde la demande pendant que
 * l'utilisateur se connecte. Le propriétaire choisit ce que l'assistant pourra
 * faire, puis accepte ou refuse ; le navigateur repart alors vers le site du
 * connecteur. Le nom annoncé par le connecteur n'est pas vérifié : c'est le
 * site de retour, montré en gras, qui fait foi.
 */
import { useEffect, useState } from "react";
import { api, ApiError, type User } from "../api.ts";
import { errorText, t } from "../i18n.ts";

interface Pending {
  clientName: string;
  redirectHost: string;
}

export function OAuthConsent({
  requestId,
  user,
  onLeave,
  onSignOut,
}: {
  requestId: string;
  user: User;
  onLeave: () => void;
  onSignOut: () => void;
}) {
  const [pending, setPending] = useState<Pending | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [scope, setScope] = useState<"read" | "propose">("propose");
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    api<Pending>("GET", `/api/oauth/requests/${requestId}`).then(
      setPending,
      (e) => {
        if (e instanceof ApiError && e.code === "oauth_request_expired")
          setProblem(t("oauth.expired"));
        else if (e instanceof ApiError && e.code === "forbidden")
          setProblem(t("oauth.ownerOnly"));
        else setProblem(errorText(e));
      },
    );
  }, [requestId]);

  const answer = async (allow: boolean) => {
    setLeaving(true);
    try {
      const { redirect } = await api<{ redirect: string }>(
        "POST",
        `/api/oauth/requests/${requestId}`,
        { allow, scope },
      );
      onLeave();
      location.assign(redirect);
    } catch (e) {
      setLeaving(false);
      setProblem(
        e instanceof ApiError && e.code === "oauth_request_expired"
          ? t("oauth.expired")
          : errorText(e),
      );
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card oauth-card">
        <h1>{t("oauth.title")}</h1>
        <p className="hint">
          {t("oauth.signedInAs", { name: user.displayName })}
        </p>
        {problem ? (
          <>
            <p className="error" role="alert">
              {problem}
            </p>
            <div className="form-buttons">
              <button className="primary" onClick={onLeave}>
                {t("oauth.continue")}
              </button>
              <button className="link" onClick={onSignOut}>
                {t("auth.logout")}
              </button>
            </div>
          </>
        ) : !pending ? (
          <p>{t("common.loading")}</p>
        ) : (
          <>
            <p>{t("oauth.intro", { client: pending.clientName })}</p>
            <p>
              {t("oauth.siteBefore")} <strong>{pending.redirectHost}</strong>.{" "}
              {t("oauth.siteAfter")}
            </p>
            <fieldset className="role-choice">
              <legend>{t("oauth.scope")}</legend>
              {(["propose", "read"] as const).map((s) => (
                <label key={s} className="radio">
                  <input
                    type="radio"
                    name="oauth-scope"
                    checked={scope === s}
                    onChange={() => setScope(s)}
                  />
                  <span>
                    <strong>{t(`tokens.scope.${s}`)}</strong> —{" "}
                    {t(`tokens.scope.${s}.hint`)}
                  </span>
                </label>
              ))}
            </fieldset>
            <p className="hint">{t("oauth.privacy")}</p>
            <div className="form-buttons">
              <button
                className="primary"
                disabled={leaving}
                onClick={() => void answer(true)}
              >
                {leaving
                  ? t("oauth.leaving", { host: pending.redirectHost })
                  : t("oauth.allow")}
              </button>
              <button
                className="secondary"
                disabled={leaving}
                onClick={() => void answer(false)}
              >
                {t("oauth.deny")}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
