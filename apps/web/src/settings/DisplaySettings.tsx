/**
 * Réglages → Affichage : sigles de l'arbre devant les dates (naissance, union,
 * décès). Trois modèles (sigles généalogiques, lettres, émojis) ou ses propres
 * signes, émojis compris. Retenu sur cet appareil.
 */
import { useState } from "react";
import { t } from "../i18n.ts";
import { readSymbols, saveSymbols, SYMBOL_PRESETS, type TreeSymbols } from "../tree/symbols.ts";

const KINDS = ["birth", "union", "death"] as const;

export function DisplaySettings() {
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
