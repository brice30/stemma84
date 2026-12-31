/**
 * Réglages → Affichage : langue de l'interface (voir LanguageChoice.tsx), mode clair ou sombre (theme.ts), sigles de l'arbre devant les dates (naissance, union,
 * décès). Trois modèles (sigles généalogiques, lettres, émojis) ou ses propres
 * signes, émojis compris. Puis les repères de la liste des sources (transcrite,
 * images), lettres T et M ou émojis. Retenu sur cet appareil.
 */
import { useState } from "react";
import { t } from "../i18n.ts";
import { readSymbols, saveSymbols, SYMBOL_PRESETS, type TreeSymbols } from "../tree/symbols.ts";
import { saveShowsMarks, showsMarks } from "../related/marks.ts";
import { LanguageSettings } from "./LanguageChoice.tsx";
import { readTheme, saveTheme, THEMES, type Theme } from "./theme.ts";
import { readSourceFlags, saveSourceFlags, SOURCE_FLAG_PRESETS, type SourceFlags } from "../sources/flags.ts";

const KINDS = ["birth", "union", "death"] as const;

export function DisplaySettings() {
  return (
    <>
      <LanguageSettings />
      <ThemeSettings />
      <TreeSymbolSettings />
      <KinshipMarkSettings />
      <SourceFlagSettings />
    </>
  );
}

/** Mode clair ou sombre : celui de l'appareil, ou toujours le même. */
function ThemeSettings() {
  const [value, setValue] = useState<Theme>(readTheme);
  return (
    <div className="card">
      <h2>{t("display.theme")}</h2>
      <p className="hint">{t("display.themeHint")}</p>
      <div className="form-buttons" role="group" aria-label={t("display.theme")}>
        {THEMES.map((theme) => (
          <button
            key={theme}
            type="button"
            className="secondary"
            aria-pressed={value === theme}
            onClick={() => {
              setValue(theme);
              saveTheme(theme);
            }}
          >
            {t(`display.theme.${theme}`)}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Montrer ou masquer les repères : couples apparentés, croisements, naissances multiples. */
function KinshipMarkSettings() {
  const [on, setOn] = useState(showsMarks);
  return (
    <div className="card">
      <h2>{t("display.marks")}</h2>
      <p className="hint">{t("display.marksHint")}</p>
      <label className="checkbox">
        <input
          type="checkbox"
          checked={on}
          onChange={(e) => {
            setOn(e.target.checked);
            saveShowsMarks(e.target.checked);
          }}
        />
        {t("display.marksShow")}
      </label>
    </div>
  );
}

const FLAG_KINDS = ["transcription", "media"] as const;

function SourceFlagSettings() {
  const [value, setValue] = useState<SourceFlags>(readSourceFlags);
  const [saved, setSaved] = useState(false);
  const change = (next: SourceFlags) => {
    setValue(next);
    saveSourceFlags(next);
    setSaved(true);
  };
  return (
    <div className="card">
      <h2>{t("display.sourceFlags")}</h2>
      <p className="hint">{t("display.sourceFlagsHint")}</p>
      <div className="form-buttons" role="group" aria-label={t("display.presets")}>
        {SOURCE_FLAG_PRESETS.map((p) => (
          <button key={p.key} type="button" className="secondary" onClick={() => change(p.value)} aria-pressed={FLAG_KINDS.every((k) => value[k] === p.value[k])}>
            {t(`display.preset.${p.key}`)} : {p.value.transcription} {p.value.media}
          </button>
        ))}
      </div>
      <div className="form-grid symbols-grid edit-form">
        {FLAG_KINDS.map((k) => (
          <label key={k}>
            {t(`display.flag.${k}`)}
            <input value={value[k]} maxLength={8} onChange={(e) => change({ ...value, [k]: e.target.value })} aria-describedby="flags-example" />
          </label>
        ))}
      </div>
      <p id="flags-example" className="symbols-example">
        {t("display.example")} : {t("display.flagExample")}{" "}
        <span className="source-flags">
          <abbr>{value.transcription}</abbr>
          <abbr>{value.media}</abbr>
        </span>
      </p>
      {saved && (
        <p className="hint" role="status">
          {t("display.flagsSaved")}
        </p>
      )}
    </div>
  );
}

function TreeSymbolSettings() {
  const [value, setValue] = useState<TreeSymbols>(readSymbols);
  const [saved, setSaved] = useState(false);
  const change = (next: TreeSymbols) => {
    setValue(next);
    saveSymbols(next);
    setSaved(true);
  };
  return (
    <div className="card">
      <h2>{t("display.symbols")}</h2>
      <p className="hint">{t("display.symbolsHint")}</p>
      <div className="form-buttons" role="group" aria-label={t("display.presets")}>
        {SYMBOL_PRESETS.map((p) => (
          <button key={p.key} type="button" className="secondary" onClick={() => change(p.value)} aria-pressed={KINDS.every((k) => value[k] === p.value[k])}>
            {t(`display.preset.${p.key}`)} : {p.value.birth} {p.value.union} {p.value.death}
          </button>
        ))}
      </div>
      <div className="form-grid symbols-grid edit-form">
        {KINDS.map((k) => (
          <label key={k}>
            {t(`display.symbol.${k}`)}
            <input value={value[k]} maxLength={8} onChange={(e) => change({ ...value, [k]: e.target.value })} aria-describedby="symbols-example" />
          </label>
        ))}
      </div>
      <p id="symbols-example" className="symbols-example">
        {t("display.example")} : <strong>{value.birth}</strong> 12 mars 1825 · <strong>{value.union}</strong> 4 mai 1850 · <strong>{value.death}</strong> 1890
      </p>
      {saved && (
        <p className="hint" role="status">
          {t("display.saved")}
        </p>
      )}
    </div>
  );
}
