/**
 * Shows the right screen before the application itself:
 * - first start: creation of the owner account;
 * - not signed in: the sign-in form (with the 2FA code when needed);
 * - an obligation (password to change, 2FA to enable): that step only.
 * Once signed in, renders its children with the user.
 */
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { api, onSignedOut, setCsrfToken, type AuthStatus, type SignedIn, type User } from "../api.ts";
import { t } from "../i18n.ts";
import { LoginScreen, SetupScreen } from "./SignInScreens.tsx";
import { ChangePasswordForm, TwoFactorSetup } from "../settings/SecuritySettings.tsx";

export function AuthGate({ children }: { children: (user: User, signOut: () => void) => ReactNode }) {
  const [status, setStatus] = useState<AuthStatus | null>(null);

  const refresh = useCallback(async () => {
    const s = await api<AuthStatus>("GET", "/api/auth/status");
    setCsrfToken(s.csrfToken);
    setStatus(s);
  }, []);

  useEffect(() => {
    void refresh();
    return onSignedOut(() => void refresh());
  }, [refresh]);

  const signedIn = (result: SignedIn) => {
    setCsrfToken(result.csrfToken);
    setStatus({ setupRequired: false, user: result.user, csrfToken: result.csrfToken, obligation: result.obligation });
  };

  const signOut = async () => {
    await api("POST", "/api/auth/logout", {});
    setCsrfToken(null);
    await refresh();
  };

  if (!status) return <p className="centered">{t("common.loading")}</p>;
  if (status.setupRequired) return <SetupScreen onDone={signedIn} />;
  if (!status.user) return <LoginScreen onDone={signedIn} />;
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
