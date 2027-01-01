/**
 * Shows the right screen before the application itself:
 * - Windows app working alone: no screen at all, the app opens the tree itself;
 * - first start: creation of the owner account (Windows app linked to a server:
 *   sign-in with the server's account instead);
 * - not signed in: the sign-in form (with the 2FA code when needed);
 * - an obligation (password to change, 2FA to enable): that step only;
 * - an address #/partage/<jeton> (lien de partage): opens a reading session
 *   with that link, then removes the token from the address bar. Si un compte est
 *   déjà connecté dans ce navigateur, on demande d'abord : le lien le déconnecte ;
 * - an address #/autoriser/<demande> (connecteur Claude, OAuth): once signed
 *   in, the « Autoriser » screen comes first. The request is kept in this tab
 *   (sessionStorage) while the user signs in.
 * Once signed in, renders its children with the user.
 */
import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  api,
  onSignedOut,
  setCsrfToken,
  setWithoutPassword,
  type AuthStatus,
  type SignedIn,
  type User,
} from "../api.ts";
import { errorText, t } from "../i18n.ts";
import { ServerSignInScreen } from "./ServerSignIn.tsx";
import { LoginScreen, SetupScreen } from "./SignInScreens.tsx";
import {
  ChangePasswordForm,
  TwoFactorSetup,
} from "../settings/SecuritySettings.tsx";
import { OAuthConsent } from "./OAuthConsent.tsx";
import { OpenLinkScreen } from "./OpenLinkScreen.tsx";

const OAUTH_KEY = "stemma84.oauthRequest";

/** Demande d'autorisation en cours : prise dans l'adresse, gardée le temps de se connecter. */
function takeOAuthRequest(): string | null {
  const match = /^#\/autoriser\/([A-Za-z0-9_-]+)$/.exec(location.hash);
  if (match) {
    sessionStorage.setItem(OAUTH_KEY, match[1]!);
    history.replaceState(null, "", location.pathname + location.search);
  }
  return sessionStorage.getItem(OAUTH_KEY);
}

export function AuthGate({
  children,
}: {
  children: (user: User, signOut: () => void) => ReactNode;
}) {
  const [status, setStatus] = useState<AuthStatus | null>(null);

  const [linkError, setLinkError] = useState<string | null>(null);
  /** Lien de partage en attente de l'accord du compte déjà connecté. */
  const [pendingLink, setPendingLink] = useState<string | null>(null);
  const [oauthRequest, setOAuthRequest] = useState<string | null>(
    takeOAuthRequest,
  );
  const leaveOAuth = () => {
    sessionStorage.removeItem(OAUTH_KEY);
    setOAuthRequest(null);
  };
  const refresh = useCallback(async () => {
    let s = await api<AuthStatus>("GET", "/api/auth/status");
    if (s.opensAlone && !s.user) {
      // Refusé hors de la fenêtre de l'application (navigateur ouvert sur la même adresse) : la connexion s'affiche.
      const opened = await api<SignedIn>("POST", "/api/auth/open", { displayName: t("auth.openAlone.owner") }).catch(() => null);
      s = opened ? { ...s, ...opened, setupRequired: false } : { ...s, opensAlone: false };
    }
    setWithoutPassword(Boolean(s.opensAlone));
    setCsrfToken(s.csrfToken);
    setStatus(s);
    return s;
  }, []);

  useEffect(() => {
    const shared = /^#\/partage\/([A-Za-z0-9_-]+)$/.exec(location.hash);
    if (shared) {
      // Le jeton ne reste pas dans la barre d'adresse ni dans l'historique.
      history.replaceState(null, "", location.pathname + location.search);
      const token = shared[1]!;
      void (async () => {
        // Toute la page attend cette réponse : un compte connecté n'est pas remplacé sans prévenir.
        const current = await api<AuthStatus>("GET", "/api/auth/status").catch(() => null);
        if (current?.user?.kind === "account") {
          setPendingLink(token);
          await refresh();
          return;
        }
        try {
          signedIn(await api<SignedIn>("POST", "/api/auth/link", { token }));
        } catch (e) {
          setLinkError(errorText(e));
          await refresh();
        }
      })();
      return onSignedOut(() => void refresh());
    }
    void refresh();
    return onSignedOut(() => void refresh());
  }, [refresh]);

  const signedIn = (result: SignedIn) => {
    setCsrfToken(result.csrfToken);
    setStatus({
      setupRequired: false,
      version: status?.version,
      desktop: status?.desktop,
      user: result.user,
      csrfToken: result.csrfToken,
      obligation: result.obligation,
    });
  };

  const signOut = async () => {
    await api("POST", "/api/auth/logout", {});
    setCsrfToken(null);
    await refresh();
  };

  if (!status) return <p className="centered">{t("common.loading")}</p>;
  if (status.setupRequired && status.desktop === "server") return <ServerSignInScreen onDone={signedIn} version={status.version} />;
  if (status.setupRequired)
    return (
      <SetupScreen
        onDone={signedIn}
        version={status.version}
        existingBackups={status.existingBackups ?? 0}
        codeRequired={status.setupCodeRequired === true}
      />
    );
  if (!status.user)
    return (
      <LoginScreen
        onDone={signedIn}
        notice={linkError}
        desktop={status.desktop}
        hint={status.desktop === "server" ? t("sync.signIn.localCopy") : null}
        version={status.version}
      />
    );
  if (pendingLink) {
    return (
      <OpenLinkScreen
        token={pendingLink}
        user={status.user}
        onStay={() => setPendingLink(null)}
        onOpened={(result) => {
          setPendingLink(null);
          signedIn(result);
        }}
      />
    );
  }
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
  if (oauthRequest) {
    return (
      <OAuthConsent
        requestId={oauthRequest}
        user={status.user}
        onLeave={leaveOAuth}
        onSignOut={() => void signOut()}
      />
    );
  }
  return <>{children(status.user, () => void signOut())}</>;
}
