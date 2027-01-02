/**
 * Outils → Contrôle des données : doublons, personnes et branches isolées,
 * liens douteux, dates impossibles entre personnes, rubriques vides ou mal
 * importées. Chaque problème dit pourquoi il en est un.
 *
 * L'analyse est refaite par le serveur à chaque ouverture de l'écran (et par
 * le bouton Actualiser) : la liste suit toujours les dernières modifications.
 * Un problème peut être noté dans les Corrections, ou ignoré s'il est normal.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { IconAlertOctagon, IconAlertTriangle, IconArrowBackUp, IconCheck, IconFileText, IconEye, IconEyeOff, IconInfoCircle, IconListCheck, IconRefresh, IconShieldCheck, IconGitMerge, IconTrash } from "@tabler/icons-react";
import { api } from "../api.ts";
import { errorText, hasText, t, type TextKey, yearText } from "../i18n.ts";
import { eventLabel } from "../research/ResearchScreen.tsx";
import { HelpButton } from "../help/HelpButton.tsx";
import { MergeDialog } from "../people/MergeDialog.tsx";

type Category = "duplicates" | "links" | "dates" | "data";
type Severity = "error" | "warning" | "info";

interface Finding {
  key: string;
  code: string;
  category: Category;
  severity: Severity;
  personIds: string[];
  familyId?: string;
  otherFamilyId?: string;
  eventId?: string;
  /** Sources concernées. */
  sources?: { id: string; title: string }[];
  values: Record<string, number | string>;
}
interface Result {
  findings: Finding[];
  ignoredFindings: Finding[];
  people: Record<string, { surname: string; given: string; years: string }>;
  ignored: number;
}

const CATEGORIES: Category[] = ["duplicates", "links", "dates", "data"];
const SEVERITY_ORDER: Record<Severity, number> = { error: 0, warning: 1, info: 2 };
const PAGE = 100;

/** Durée lisible : « 3 ans », « 5 mois », « 12 jours ». */
function duration(days: number): string {
  if (days >= 730) return t("checks.years", { n: Math.floor(days / 365.25) });
  if (days >= 60) return t("checks.months", { n: Math.floor(days / 30.44) });
  return t("checks.days", { n: days });
}

/** Valeurs du texte : durées en clair, types d'événements en toutes lettres. */
function textValues(f: Finding): Record<string, string | number> {
  const v: Record<string, string | number> = { ...f.values };
  if (typeof f.values.days === "number") v.duration = duration(f.values.days);
  if (typeof f.values.type === "string") v.type = eventLabel(f.values.type);
  if (typeof f.values.reason === "string") v.reason = t(`checks.reason.${f.values.reason}` as TextKey);
  return v;
}

export function checkTitle(f: Finding): string {
  const k = `checks.${f.code}`;
  return hasText(k) ? t(k, textValues(f)) : f.code;
}
export function checkWhy(f: Finding): string {
  const k = `checks.${f.code}.why`;
  return hasText(k) ? t(k, textValues(f)) : "";
}

function SeverityIcon({ severity }: { severity: Severity }) {
  const label = t(`checks.severity.${severity}`);
  const Icon = severity === "error" ? IconAlertOctagon : severity === "warning" ? IconAlertTriangle : IconInfoCircle;
  return (
    <span className={`severity severity-${severity}`} title={label} role="img" aria-label={label}>
      <Icon size={20} />
    </span>
  );
}

export function ChecksScreen({ canEdit, onOpenPerson, onOpenSource, onOpenCorrections }: { canEdit: boolean; onOpenPerson: (id: string) => void; onOpenSource: (id: string) => void; onOpenCorrections: () => void }) {
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [merging, setMerging] = useState<[string, string] | null>(null);
  const [category, setCategory] = useState<Category | "all">("all");
  const [showInfo, setShowInfo] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [noted, setNoted] = useState<Set<string>>(new Set());
  const [message, setMessage] = useState("");
  const [showIgnored, setShowIgnored] = useState(false);
  /** Dernier problème ignoré, que le lien « Annuler » remontre. */
  const [lastIgnored, setLastIgnored] = useState<Finding | null>(null);
  /**
   * Après « Ignorer », la ligne disparaît et la suivante remonte sous le pointeur :
   * un double clic ignorerait aussi celle-là. Les boutons restent donc inactifs un instant.
   */
  const [settling, setSettling] = useState(false);
  const settleTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(settleTimer.current), []);

  const load = useCallback(() => {
    setLoading(true);
    api<Result>("GET", "/api/checks")
      .then((r) => {
        setResult(r);
        setError("");
      })
      .catch((e) => setError(errorText(e)))
      .finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);

  const sorted = useMemo(
    () => (result?.findings ?? []).slice().sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || a.code.localeCompare(b.code)),
    [result],
  );
  const visible = sorted.filter((f) => (showInfo || f.severity !== "info") && (category === "all" || f.category === category));
  const count = (c: Category | "all") => sorted.filter((f) => (showInfo || f.severity !== "info") && (c === "all" || f.category === c)).length;
  const infoCount = sorted.filter((f) => f.severity === "info").length;

  if (error) return <p className="error">{error}</p>;
  if (!result) return <p className="hint">{t("checks.running")}</p>;

  const name = (id: string) => {
    const p = result.people[id];
    return p ? `${p.surname} ${p.given}`.trim() || t("people.unknownName") : t("people.unknownName");
  };
  const ignore = async (f: Finding) => {
    if (settling) return;
    if (!confirm(t("checks.confirmIgnore", { title: checkTitle(f) }))) return;
    setSettling(true);
    try {
      await api("POST", "/api/checks/ignore", { key: f.key });
      setResult((r) =>
        r ? { ...r, findings: r.findings.filter((x) => x.key !== f.key), ignoredFindings: [...r.ignoredFindings, f], ignored: r.ignored + 1 } : r,
      );
      setLastIgnored(f);
      setMessage("");
    } catch (e) {
      alert(errorText(e));
    } finally {
      settleTimer.current = window.setTimeout(() => setSettling(false), 700);
    }
  };
  const unignore = async (f: Finding) => {
    try {
      await api("POST", "/api/checks/unignore", { key: f.key });
      setResult((r) =>
        r ? { ...r, findings: [...r.findings, f], ignoredFindings: r.ignoredFindings.filter((x) => x.key !== f.key), ignored: Math.max(0, r.ignored - 1) } : r,
      );
      if (lastIgnored?.key === f.key) setLastIgnored(null);
      if ((result?.ignoredFindings.length ?? 0) <= 1) setShowIgnored(false);
    } catch (e) {
      alert(errorText(e));
    }
  };
  const note = async (f: Finding) => {
    const who = f.personIds.map(name).join(", ");
    try {
      await api("POST", "/api/corrections", {
        // Une union vide : sur la personne, sinon la correction elle-même empêcherait de supprimer l'union.
        ...(f.eventId ? { eventId: f.eventId } : f.familyId && f.code !== "empty_union" ? { familyId: f.familyId } : { personId: f.personIds[0] }),
        subject: who,
        problem: `${checkTitle(f)}. ${checkWhy(f)}`.trim(),
      });
      setNoted((s) => new Set(s).add(f.key));
      setMessage(t("checks.notedMessage"));
    } catch (e) {
      alert(errorText(e));
    }
  };
  /** Couple saisi deux fois : le second est réuni au premier. */
  const joinCouples = async (f: Finding) => {
    if (settling || !confirm(t("checks.confirmJoin", { names: f.personIds.map(name).join(" × ") }))) return;
    setSettling(true);
    try {
      await api("POST", `/api/families/${f.otherFamilyId}/merge`, { familyId: f.familyId });
      setMessage(t("checks.joined"));
      load();
    } catch (e) {
      alert(errorText(e));
    } finally {
      settleTimer.current = window.setTimeout(() => setSettling(false), 700);
    }
  };
  const removeUnion = async (f: Finding) => {
    if (settling || !confirm(t("link.confirmDeleteUnion"))) return;
    setSettling(true);
    try {
      await api("DELETE", `/api/families/${f.familyId}`);
      setMessage(t("checks.unionDeleted"));
      load();
    } catch (e) {
      alert(errorText(e));
    } finally {
      settleTimer.current = window.setTimeout(() => setSettling(false), 700);
    }
  };
  const showAgain = async () => {
    await api("DELETE", "/api/checks/ignore");
    setLastIgnored(null);
    setShowIgnored(false);
    load();
  };
  const ignoredList = (result.ignoredFindings ?? [])
    .slice()
    .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || a.code.localeCompare(b.code));
  // Le dernier problème ignoré remis dans la liste : l'onglet disparaît, on revient à la liste.
  const inIgnored = showIgnored && ignoredList.length > 0;
  const list = inIgnored ? ignoredList : visible;

  return (
    <div className="checks">
      {merging && (
        <MergeDialog
          personId={merging[0]}
          otherId={merging[1]}
          onClose={() => setMerging(null)}
          onMerged={() => {
            setMerging(null);
            load();
          }}
        />
      )}
      <div className="tracking-head">
        <h1>
          <IconShieldCheck size={22} aria-hidden="true" /> {t("nav.checks")} <HelpButton topic="checks" />
        </h1>
        <span className="tracking-actions">
          <button className="secondary" onClick={load} disabled={loading}>
            <IconRefresh size={16} /> {loading ? t("checks.running") : t("checks.refresh")}
          </button>
          <button className="secondary" onClick={onOpenCorrections}>
            <IconListCheck size={16} /> {t("checks.toCorrections")}
          </button>
        </span>
      </div>
      <p className="hint checks-intro">{t("checks.intro")}</p>

      <div className="checks-tabs" role="tablist" aria-label={t("checks.categories")}>
        {(["all", ...CATEGORIES] as const).map((c) => (
          <button key={c} role="tab" aria-selected={!inIgnored && category === c} className={!inIgnored && category === c ? "active" : ""} onClick={() => { setCategory(c); setShowIgnored(false); setLimit(PAGE); }}>
            {t(`checks.category.${c}`)} <span className="count">{count(c)}</span>
          </button>
        ))}
        {ignoredList.length > 0 && (
          <button role="tab" aria-selected={inIgnored} className={inIgnored ? "active" : ""} onClick={() => { setShowIgnored(true); setLimit(PAGE); }}>
            <IconEyeOff size={14} aria-hidden="true" /> {t("checks.category.ignored")} <span className="count">{ignoredList.length}</span>
          </button>
        )}
        <label className="checkbox checks-info-toggle">
          <input type="checkbox" checked={showInfo} onChange={(e) => setShowInfo(e.target.checked)} />
          {t("checks.showInfo", { count: infoCount })}
        </label>
      </div>
      {message && (
        <p className="hint" role="status">
          {message}
        </p>
      )}
      {lastIgnored && !inIgnored && (
        <p className="hint" role="status">
          {t("checks.ignoredOne", { title: checkTitle(lastIgnored) })}{" "}
          <button className="link" onClick={() => void unignore(lastIgnored)}>
            <IconArrowBackUp size={14} aria-hidden="true" /> {t("checks.undo")}
          </button>
        </p>
      )}
      {inIgnored && <p className="hint">{t("checks.ignoredIntro")}</p>}

      {list.length === 0 ? (
        <div className="card empty">
          <IconCheck className="icon" size={36} />
          <p>{t("checks.none")}</p>
        </div>
      ) : (
        <ul className="check-list">
          {list.slice(0, limit).map((f) => (
            <li key={f.key} className={`card check-item severity-${f.severity}`}>
              <SeverityIcon severity={f.severity} />
              <div className="check-body">
                <strong>{checkTitle(f)}</strong>
                {f.sources && (
                  <div className="check-people">
                    {f.sources.map((s) => (
                      <button key={s.id} className="link" onClick={() => onOpenSource(s.id)}>
                        <IconFileText size={15} aria-hidden="true" /> {s.title}
                      </button>
                    ))}
                  </div>
                )}
                <div className="check-people">
                  {f.personIds.map((id) => (
                    <button key={id} className="link" onClick={() => onOpenPerson(id)}>
                      {name(id)}
                      {result.people[id]?.years && <span className="years"> ({yearText(result.people[id]!.years)})</span>}
                    </button>
                  ))}
                  {f.code === "isolated_branch" && Number(f.values.count) > f.personIds.length && (
                    <span className="hint">{t("checks.andMore", { n: Number(f.values.count) - f.personIds.length })}</span>
                  )}
                </div>
                <p className="check-why">{checkWhy(f)}</p>
              </div>
              {canEdit && inIgnored && (
                <div className="check-actions">
                  <button className="secondary" onClick={() => void unignore(f)}>
                    <IconEye size={15} /> {t("checks.unignore")}
                  </button>
                </div>
              )}
              {canEdit && !inIgnored && (
                <div className="check-actions">
                  {/* Une correction se rattache à une personne : deux actes vides n'en nomment aucune. */}
                  {f.personIds.length > 0 && (
                    <button className="secondary" onClick={() => void note(f)} disabled={noted.has(f.key)} title={t("checks.noteHint")}>
                      <IconListCheck size={15} /> {noted.has(f.key) ? t("checks.noted") : t("checks.note")}
                    </button>
                  )}
                  {f.code === "possible_duplicate" && f.personIds.length === 2 && (
                    <button className="secondary" onClick={() => setMerging([f.personIds[0]!, f.personIds[1]!])} title={t("checks.mergeHint")}>
                      <IconGitMerge size={15} /> {t("checks.merge")}
                    </button>
                  )}
                  {f.code === "duplicate_couple" && f.familyId && f.otherFamilyId && (
                    <button className="secondary" onClick={() => void joinCouples(f)} disabled={settling} title={t("checks.joinHint")}>
                      <IconGitMerge size={15} /> {t("checks.join")}
                    </button>
                  )}
                  {f.code === "empty_union" && f.familyId && (
                    <button className="secondary" onClick={() => void removeUnion(f)} disabled={settling} title={t("link.deleteUnionHint")}>
                      <IconTrash size={15} /> {t("link.deleteUnion")}
                    </button>
                  )}
                  <button className="secondary" onClick={() => void ignore(f)} disabled={settling} title={t("checks.ignoreHint")}>
                    <IconEyeOff size={15} /> {t("checks.ignore")}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {list.length > limit && (
        <button className="secondary" onClick={() => setLimit((l) => l + PAGE)}>
          {t("checks.more", { n: list.length - limit })}
        </button>
      )}
      {inIgnored && (
        <p className="hint">
          {t("checks.ignoredCount", { n: result.ignored })}{" "}
          {canEdit && (
            <button className="link" onClick={() => void showAgain()}>
              {t("checks.showAgain")}
            </button>
          )}
        </p>
      )}
    </div>
  );
}
