import { t } from "../i18n.ts";
import { LanguageLinks } from "../settings/LanguageChoice.tsx";

/** Sous le formulaire : choix de la langue et version installée sur le serveur. */
export function AuthFooter({ version }: { version?: string }) {
  return (
    <>
      <LanguageLinks />
      {version && <p className="auth-version">{t("app.version", { version })}</p>}
    </>
  );
}
