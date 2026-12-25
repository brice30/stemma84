/**
 * Fusionner deux personnes (un doublon), à la façon d'Heredis.
 *
 * 1. On choisit la personne 2 (si elle n'est pas déjà donnée, depuis le contrôle des doublons).
 * 2. Le tableau met face à face la personne 1 et la personne 2, détail par détail.
 *    Pour chaque détail qui diffère, on coche ce qu'on garde : la personne 1, la
 *    personne 2, ou les deux pour un événement. Rien n'est coché d'avance : chaque
 *    différence doit être tranchée. Les détails identiques sont repliés.
 * 3. Première confirmation : le récapitulatif de ce qui sera gardé et de ce qui passe.
 * 4. Seconde confirmation, puis la fusion. Elle s'annule depuis l'Historique.
 */
import { useEffect, useState } from "react";
import { IconArrowsExchange, IconGitMerge } from "@tabler/icons-react";
import { api } from "../api.ts";
import { dateText, errorText, hasText, t, type TextKey } from "../i18n.ts";
import { PersonPicker } from "../research/PersonPicker.tsx";
import type { PersonListItem } from "./PeopleScreen.tsx";
import { portraitUrl } from "./Portrait.tsx";

type Side = "a" | "b" | "both";
interface EventSummary {
  id: string;
  type: string;
  label: string | null;
  date: string | null;
  place: string | null;
  placeDetail: string | null;
  sources: number;
}
interface Detail {
  key: string;
  kind: "field" | "name" | "event";
  name: string;
  a: string | null;
  b: string | null;
  eventA?: EventSummary;
  eventB?: EventSummary;
  same: boolean;
  suggested: Side;
}
interface Comparison {
  a: { id: string; name: string };
  b: { id: string; name: string };
  details: Detail[];
  moved: Record<"events" | "notes" | "names" | "families" | "parents" | "citations" | "media" | "research", number>;
}

const FLAGS = new Set(["is_private", "died_for_france", "father_unfindable", "mother_unfindable", "no_descendants", "no_union", "is_secondary", "is_marked", "is_complete"]);

function detailLabel(d: Detail): string {
  if (d.kind === "event") {
    const key = `event.${d.name}`;
    return hasText(key) ? t(key as TextKey) : d.name;
  }
  return t(`merge.field.${d.name}` as TextKey);
}

/** Ce qu'une personne a pour ce détail, lisible. */
function DetailValue({ d, side }: { d: Detail; side: "a" | "b" }) {
  if (d.kind === "event") {
    const e = side === "a" ? d.eventA : d.eventB;
    if (!e) return <span className="hint">—</span>;
    const parts = [e.label, dateText(e.date), [e.placeDetail, e.place].filter(Boolean).join(", ")].filter(Boolean);
    return (
      <span>
        {parts.length ? parts.join(" · ") : <span className="hint">{t("merge.eventEmpty")}</span>}
        {e.sources > 0 && <span className="hint"> · {t("merge.sources", { count: e.sources })}</span>}
      </span>
    );
  }
  const v = side === "a" ? d.a : d.b;
  if (d.name === "portrait_media_id") return v ? <img className="merge-portrait" src={portraitUrl(v)} alt={t("merge.field.portrait_media_id")} /> : <span className="hint">—</span>;
  if (FLAGS.has(d.name)) return <span>{v === "1" ? t("merge.yes") : t("merge.no")}</span>;
  if (d.name === "sex") return <span>{t(`edit.sex.${v ?? "U"}` as TextKey)}</span>;
  if (d.name === "signature") return <span>{t(`merge.signature.${v ?? "unknown"}` as TextKey)}</span>;
  return v ? <span>{v}</span> : <span className="hint">—</span>;
}

export function MergeDialog({ personId, otherId, onMerged, onClose }: { personId: string; otherId?: string; onMerged: (keptId: string) => void; onClose: () => void }) {
  const [pair, setPair] = useState<[string, string] | null>(otherId ? [personId, otherId] : null);
  const [picked, setPicked] = useState<PersonListItem | null>(null);
  const [cmp, setCmp] = useState<Comparison | null>(null);
  const [choices, setChoices] = useState<Record<string, Side>>({});
  const [step, setStep] = useState<"choose" | "confirm1" | "confirm2">("choose");
  const [showSame, setShowSame] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!pair) return;
    setCmp(null);
    setChoices({});
    setStep("choose");
    setError("");
    api<Comparison>("GET", `/api/persons/${pair[0]}/merge/${pair[1]}`)
      .then(setCmp)
      .catch((e) => setError(errorText(e)));
  }, [pair]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [busy, onClose]);

  const differing = cmp?.details.filter((d) => !d.same) ?? [];
  const same = cmp?.details.filter((d) => d.same) ?? [];
  const missing = differing.filter((d) => !choices[d.key]).length;

  const merge = async () => {
    if (!cmp) return;
    setBusy(true);
    setError("");
    try {
      const r = await api<{ kept: string }>("POST", `/api/persons/${cmp.a.id}/merge/${cmp.b.id}`, { choices, confirm: true });
      onMerged(r.kept);
    } catch (e) {
      setError(errorText(e));
      setStep("choose");
    } finally {
      setBusy(false);
    }
  };

  const movedText = cmp
    ? (Object.entries(cmp.moved) as [keyof Comparison["moved"], number][])
        .filter(([, n]) => n > 0)
        .map(([k, n]) => t(`merge.moved.${k}` as TextKey, { count: n }))
        .join(", ")
    : "";

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="modal card merge-dialog stack" role="dialog" aria-modal="true" aria-labelledby="merge-title">
        <h2 id="merge-title">
          <IconGitMerge size={18} aria-hidden="true" /> {t("merge.title")}
        </h2>

        {!pair && (
          <>
            <p className="hint">{t("merge.pickHint")}</p>
            <PersonPicker value={picked} onChange={setPicked} />
            <span className="form-buttons">
              <button type="button" className="primary" disabled={!picked || picked.id === personId} onClick={() => picked && setPair([personId, picked.id])}>
                {t("merge.compare")}
              </button>
              <button type="button" className="secondary" onClick={onClose}>
                {t("edit.cancel")}
              </button>
            </span>
            {picked?.id === personId && <p className="error">{t("error.same_person")}</p>}
          </>
        )}

        {pair && !cmp && !error && <p className="hint">{t("common.loading")}</p>}

        {cmp && step === "choose" && (
          <>
            <p className="hint">{t("merge.intro", { a: cmp.a.name, b: cmp.b.name })}</p>
            <table className="data-table merge-table">
              <thead>
                <tr>
                  <th>{t("merge.detail")}</th>
                  <th>
                    {t("merge.person1")}
                    <br />
                    <strong>{cmp.a.name}</strong>
                  </th>
                  <th>
                    {t("merge.person2")}
                    <br />
                    <strong>{cmp.b.name}</strong>
                  </th>
                </tr>
              </thead>
              <tbody>
                {differing.length === 0 && (
                  <tr>
                    <td colSpan={3} className="hint">
                      {t("merge.noDifference")}
                    </td>
                  </tr>
                )}
                {differing.map((d) => (
                  <tr key={d.key} className={choices[d.key] ? "" : "merge-open"}>
                    <th scope="row">{detailLabel(d)}</th>
                    {(["a", "b"] as const).map((side) => (
                      <td key={side}>
                        <label className="merge-choice">
                          <input type="radio" name={d.key} checked={choices[d.key] === side} onChange={() => setChoices((c) => ({ ...c, [d.key]: side }))} />
                          <DetailValue d={d} side={side} />
                        </label>
                      </td>
                    ))}
                  </tr>
                ))}
                {differing.some((d) => d.kind === "event") && (
                  <tr>
                    <td colSpan={3} className="hint">
                      {t("merge.eventsHint")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            {differing
              .filter((d) => d.kind === "event")
              .map((d) => (
                <label key={d.key} className="merge-both">
                  <input type="radio" name={d.key} checked={choices[d.key] === "both"} onChange={() => setChoices((c) => ({ ...c, [d.key]: "both" }))} />
                  {t("merge.keepBoth", { event: detailLabel(d) })}
                </label>
              ))}
            {same.length > 0 && (
              <details open={showSame} onToggle={(e) => setShowSame((e.target as HTMLDetailsElement).open)}>
                <summary>{t("merge.sameDetails", { count: same.length })}</summary>
                <table className="data-table merge-table">
                  <tbody>
                    {same.map((d) => (
                      <tr key={d.key}>
                        <th scope="row">{detailLabel(d)}</th>
                        <td>
                          <DetailValue d={d} side="a" />
                        </td>
                        <td>
                          <DetailValue d={d} side="b" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            )}
            {movedText && <p>{t("merge.movedIntro", { b: cmp.b.name, list: movedText })}</p>}
            <span className="form-buttons">
              <button type="button" className="primary" disabled={missing > 0} onClick={() => setStep("confirm1")}>
                {t("merge.next")}
              </button>
              <button type="button" className="secondary" onClick={() => setPair([cmp.b.id, cmp.a.id])} title={t("merge.swapHint")}>
                <IconArrowsExchange size={15} /> {t("merge.swap")}
              </button>
              <button type="button" className="secondary" onClick={onClose}>
                {t("edit.cancel")}
              </button>
            </span>
            {missing > 0 && <p className="hint">{t("merge.missing", { count: missing })}</p>}
          </>
        )}

        {cmp && step === "confirm1" && (
          <>
            <p>
              <strong>{t("merge.confirm1Title")}</strong>
            </p>
            <p>{t("merge.confirm1", { a: cmp.a.name, b: cmp.b.name })}</p>
            {differing.length > 0 && (
              <ul>
                {differing.map((d) => (
                  <li key={d.key}>
                    {detailLabel(d)} :{" "}
                    {choices[d.key] === "both" ? (
                      t("merge.keptBoth")
                    ) : (
                      <>
                        <DetailValue d={d} side={choices[d.key] === "b" ? "b" : "a"} /> ({t(choices[d.key] === "b" ? "merge.person2" : "merge.person1")})
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {movedText && <p>{t("merge.movedIntro", { b: cmp.b.name, list: movedText })}</p>}
            <span className="form-buttons">
              <button type="button" className="primary" onClick={() => setStep("confirm2")}>
                {t("merge.confirm1Button")}
              </button>
              <button type="button" className="secondary" onClick={() => setStep("choose")}>
                {t("merge.back")}
              </button>
            </span>
          </>
        )}

        {cmp && step === "confirm2" && (
          <>
            <p className="merge-warning">
              <strong>{t("merge.confirm2Title")}</strong>
            </p>
            <p>{t("merge.confirm2", { a: cmp.a.name, b: cmp.b.name })}</p>
            <span className="form-buttons">
              <button type="button" className="danger" disabled={busy} onClick={() => void merge()} autoFocus>
                {busy ? t("merge.merging") : t("merge.confirm2Button")}
              </button>
              <button type="button" className="secondary" disabled={busy} onClick={() => setStep("choose")}>
                {t("merge.back")}
              </button>
            </span>
          </>
        )}

        {error && <p className="error">{error}</p>}
      </div>
    </div>
  );
}
