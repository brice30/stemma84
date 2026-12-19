/**
 * The gauge of the person list (Heredis-style): three bars, birth (violet),
 * union (yellow) and death (slate). Bar height: almost empty when nothing is
 * entered, half when entered, full when complete (see docs/preferences.md).
 */
import { IconCheck } from "@tabler/icons-react";
import { t } from "../i18n.ts";

export type GaugeState = "missing" | "entered" | "complete";

export function Gauge({ states }: { states: GaugeState[] }) {
  const kinds = ["birth", "union", "death"] as const;
  const label = kinds.map((k, i) => `${t(`gauge.${k}`)} : ${t(`gauge.${states[i] ?? "missing"}`)}`).join(", ");
  return (
    <span className="gauge" role="img" aria-label={label} title={label}>
      {kinds.map((k, i) => (
        <span key={k} className={`${k} ${states[i] ?? "missing"}`} />
      ))}
    </span>
  );
}

/** Fiche marquée terminée : une pastille verte cochée remplace les trois barres. */
export function CompleteMark() {
  return (
    <span className="complete-mark" role="img" aria-label={t("gauge.recordComplete")} title={t("gauge.recordComplete")}>
      <IconCheck size={11} stroke={3} aria-hidden="true" />
    </span>
  );
}

export function GaugeLegend() {
  return (
    <div className="legend" title={t("gauge.help")}>
      <span><i style={{ background: "var(--gauge-birth)" }} />{t("gauge.birth")}</span>
      <span><i style={{ background: "var(--gauge-union)" }} />{t("gauge.union")}</span>
      <span><i style={{ background: "var(--gauge-death)" }} />{t("gauge.death")}</span>
    </div>
  );
}
