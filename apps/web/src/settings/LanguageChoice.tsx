/**
 * Choix de la langue de l'interface, retenu sur cet appareil : une carte dans
 * Réglages → Affichage, et deux liens discrets sous les écrans de connexion.
 * Changer de langue recharge la page.
 */
import { chooseLocale, getLocale, LOCALES, t } from "../i18n.ts";

export function LanguageSettings() {
  const current = getLocale();
  return (
    <div className="card">
      <h2>{t("language.label")}</h2>
      <p className="hint">{t("language.hint")}</p>
      <div className="form-buttons" role="group" aria-label={t("language.label")}>
        {LOCALES.map((l) => (
          <button key={l} type="button" className="secondary" lang={l} aria-pressed={l === current} onClick={() => l !== current && chooseLocale(l)}>
            {t(`language.${l}`)}
          </button>
        ))}
      </div>
    </div>
  );
}

/** « Français · English », sous la carte de connexion. Chaque nom est écrit dans sa langue. */
export function LanguageLinks() {
  const current = getLocale();
  return (
    <nav className="language-links" aria-label={t("language.label")}>
      {LOCALES.map((l, i) => (
        <span key={l}>
          {i > 0 && " · "}
          {l === current ? (
            <strong lang={l}>{NATIVE[l]}</strong>
          ) : (
            <button type="button" className="link" lang={l} onClick={() => chooseLocale(l)}>
              {NATIVE[l]}
            </button>
          )}
        </span>
      ))}
    </nav>
  );
}

const NATIVE = { fr: "Français", en: "English" } as const;
