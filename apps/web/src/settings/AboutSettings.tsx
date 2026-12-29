/** Réglages → À propos : version, licence et code source (AGPL), documentation, et comment aider le projet. */
import { IconBook, IconBrandGithub, IconHeart, IconMessageReport, IconRefresh } from "@tabler/icons-react";
import { t } from "../i18n.ts";
import { DESKTOP_APP, ISSUES_URL, SOURCE_URL, UPDATE_LINK, supportUrl, wikiUrl } from "../links.ts";

export function AboutSettings() {
  const link = (href: string, Icon: typeof IconBook, text: string) => (
    <a href={href} target="_blank" rel="noopener noreferrer">
      <Icon size={18} stroke={1.75} /> {text}
    </a>
  );
  return (
    <>
      <div className="card about">
        <h2>
          {t("app.title")} <small className="hint">{t("app.version", { version: __APP_VERSION__ })}</small>
        </h2>
        <p>{t("about.what")}</p>
        <p className="hint">{t("about.licence")}</p>
        <p className="about-links">
          {link(wikiUrl(), IconBook, t("about.docs"))}
          {link(SOURCE_URL, IconBrandGithub, t("about.source"))}
        </p>
        {DESKTOP_APP && (
          <p>
            <button className="secondary" onClick={() => window.open(UPDATE_LINK)}>
              <IconRefresh size={18} stroke={1.75} style={{ verticalAlign: -4 }} /> {t("about.checkUpdate")}
            </button>
          </p>
        )}
      </div>
      <div className="card about">
        <h2>{t("about.supportTitle")}</h2>
        <p>{t("about.support")}</p>
        <p className="about-links">
          {link(ISSUES_URL, IconMessageReport, t("about.feedback"))}
          {link(supportUrl(), IconHeart, t("about.donate"))}
        </p>
      </div>
    </>
  );
}
