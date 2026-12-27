/**
 * Dans la fiche : « Jumeaux avec … », avec un lien vers les autres enfants de la
 * naissance. En mode Modifier, on confirme ou écarte ce que les dates ont montré,
 * et on indique une naissance multiple qu'elles ne montrent pas (date incomplète).
 */
import { useEffect, useState } from "react";
import { IconCheck, IconPlus } from "@tabler/icons-react";
import { api } from "../api.ts";
import { errorText, t } from "../i18n.ts";
import { multipleBirthName } from "../tree/kinshipName.ts";
import { briefName, type Brief } from "./UnionKinship.tsx";
import { showsMarks } from "./marks.ts";

interface Birth {
  members: Brief[];
  status: "detected" | "confirmed" | "dismissed";
  detected: boolean;
}

export function PersonBirth({
  personId,
  siblings,
  version,
  changing,
  onOpen,
  onChanged,
}: {
  personId: string;
  /** Frères et sœurs parmi lesquels choisir. */
  siblings: { id: string; given: string; surname: string; years: string }[];
  /** Change quand la fiche est relue. */
  version: number;
  changing: boolean;
  onOpen: (id: string) => void;
  onChanged: () => void;
}) {
  const [birth, setBirth] = useState<Birth | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    api<{ birth: Birth | null }>("GET", `/api/related/persons/${personId}/birth`).then((d) => setBirth(d.birth), () => setBirth(null));
  }, [personId, version]);
  const save = (members: string[], status: Birth["status"]) =>
    api("POST", "/api/related/births", { members, status }).then(
      () => {
        setChoosing(false);
        setChosen([]);
        setError("");
        onChanged();
      },
      (e) => setError(errorText(e)),
    );
  if (!changing && (!birth || birth.status === "dismissed" || !showsMarks())) return null;
  const ids = birth?.members.map((m) => m.id) ?? [];
  const others = birth?.members.filter((m) => m.id !== personId) ?? [];
  const name = birth ? multipleBirthName(birth.members.map((m) => m.sex)) : "";
  return (
    <div className="person-birth">
      {birth && (
        <p>
          <span className="kin-badge birth">{name.charAt(0).toUpperCase() + name.slice(1)}</span> {t("related.birthWith")}{" "}
          {others.map((m, i) => (
            <span key={m.id}>
              {i > 0 && ", "}
              <button type="button" className="link" onClick={() => onOpen(m.id)}>
                {briefName(m)}
              </button>
            </span>
          ))}{" "}
          <span className="hint">({t(`related.status.${birth.status}`)})</span>
          {changing && (
            <span className="birth-actions">
              {birth.status !== "confirmed" && (
                <button type="button" className="add-button small" onClick={() => void save(ids, "confirmed")}>
                  <IconCheck size={14} /> {t("related.confirm")}
                </button>
              )}
              {birth.status !== "dismissed" && birth.detected && (
                <button type="button" className="add-button small" onClick={() => void save(ids, "dismissed")}>
                  {t("related.dismiss")}
                </button>
              )}
              {birth.status !== "detected" && (
                <button type="button" className="add-button small" onClick={() => void save(ids, "detected")}>
                  {t(birth.detected ? "related.backToDetected" : "related.remove")}
                </button>
              )}
            </span>
          )}
        </p>
      )}
      {changing && !birth && siblings.length > 0 && !choosing && (
        <button type="button" className="add-button small" onClick={() => setChoosing(true)} title={t("related.addBirthHint")}>
          <IconPlus size={14} /> {t("related.addBirth")}
        </button>
      )}
      {choosing && (
        <fieldset className="birth-choice">
          <legend>{t("related.chooseSiblings")}</legend>
          {siblings.map((s) => (
            <label key={s.id} className="checkbox">
              <input type="checkbox" checked={chosen.includes(s.id)} onChange={(e) => setChosen(e.target.checked ? [...chosen, s.id] : chosen.filter((x) => x !== s.id))} />
              {[s.given, s.surname].filter(Boolean).join(" ") || t("people.unknownName")} {s.years && <span className="hint">({s.years})</span>}
            </label>
          ))}
          <div className="form-buttons">
            <button type="button" className="primary" disabled={chosen.length === 0} onClick={() => void save([personId, ...chosen], "confirmed")}>
              {t("edit.save")}
            </button>
            <button type="button" className="secondary" onClick={() => setChoosing(false)}>
              {t("common.cancel")}
            </button>
          </div>
        </fieldset>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  );
}
