/**
 * Shows the right screen before the application itself:
 * - first start: creation of the owner account;
 * - not signed in: the sign-in form (with the 2FA code when needed);
 * - an obligation (password to change, 2FA to enable): that step only;
 * - an address #/partage/<jeton> (lien de partage): opens a reading session
 *   with that link, then removes the token from the address bar.
 * Once signed in, renders its children with the user.
 */
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { api, onSignedOut, setCsrfToken, type AuthStatus, type SignedIn, type User } from "../api.ts";
import { errorText, t } from "../i18n.ts";
import { LoginScreen, SetupScreen } from "./SignInScreens.tsx";
import { ChangePasswordForm, TwoFactorSetup } from "../settings/SecuritySettings.tsx";

export function AuthGate({ children }: { children: (user: User, signOut: () => void) => ReactNode }) {
  const [status, setStatus] = useState<AuthStatus | null>(null);

  const [linkError, setLinkError] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    const s = await api<AuthStatus>("GET", "/api/auth/status");
    setCsrfToken(s.csrfToken);
    setStatus(s);
  }, []);

  useEffect(() => {
    const shared = /^#\/partage\/([A-Za-z0-9_-]+)$/.exec(location.hash);
    if (shared) {
      // Le jeton ne reste pas dans la barre d'adresse ni dans l'historique.
      history.replaceState(null, "", location.pathname + location.search);
      api<SignedIn>("POST", "/api/auth/link", { token: shared[1] })
        .then(signedIn, (e) => {
          setLinkError(errorText(e));
          void refresh();
        });
      return onSignedOut(() => void refresh());
    }
    void refresh();
    return onSignedOut(() => void refresh());
  }, [refresh]);

  const signedIn = (result: SignedIn) => {
    setCsrfToken(result.csrfToken);
    setStatus({ setupRequired: false, version: status?.version, user: result.user, csrfToken: result.csrfToken, obligation: result.obligation });
  };

  const signOut = async () => {
    await api("POST", "/api/auth/logout", {});
    setCsrfToken(null);
    await refresh();
  };

  if (!status) return <p className="centered">{t("common.loading")}</p>;
  if (status.setupRequired) return <SetupScreen onDone={signedIn} version={status.version} existingBackups={status.existingBackups ?? 0} />;
  if (!status.user) return <LoginScreen onDone={signedIn} notice={linkError} version={status.version} />;
  if (status.obligation) {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <h1>{t("app.title")}</h1>
          <p className="notice">{t(`auth.obligation.${status.obligation}`)}</p>
          {status.obligation === "change_password" ? (
            <ChangePasswordForm onDone={refresh} />
          ) : (
            <TwoFactorSetup onDone={refresh} />
          )}
          <button className="link" onClick={signOut}>
            {t("auth.logout")}
          </button>
        </div>
      </div>
    );
  }
  return <>{children(status.user, () => void signOut())}</>;
}
