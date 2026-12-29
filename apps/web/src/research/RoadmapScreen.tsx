/**
 * Écran « Feuille de route » : les recherches à faire et en cours, par dépôt
 * d'archives, puis commune et registre, à consulter sur la tablette ou à
 * imprimer avant une visite. Ce que le journal des dépouillements dit déjà est
 * signalé sous chaque recherche (roadmap.ts).
 */
import { useEffect, useMemo, useState } from "react";
import { IconExternalLink, IconPrinter } from "@tabler/icons-react";
import { api } from "../api.ts";
import { dateText, errorText, t } from "../i18n.ts";
import { HelpButton } from "../help/HelpButton.tsx";
import { eventLabel, noteSummary, People, type Task } from "./ResearchScreen.tsx";
import { coverage, roadmap, type Coverage, type LogEntry, type RepositoryGroup } from "./roadmap.ts";

const actLabel = (a: string) => t(`searchLog.act.${a}` as "searchLog.act.birth");

function CoverageNote({ found }: { found: Coverage }) {
  if (!found) return null;
  const what = found.entries
    .map((e) => `${e.yearFrom === e.yearTo ? e.yearFrom : `${e.yearFrom}–${e.yearTo}`} (${t(`searchLog.result.${e.result}` as "searchLog.result.found").toLowerCase()})`)
    .join(", ");
  return <p className={`roadmap-seen ${found.level}`}>{t(`roadmap.seen.${found.level}` as "roadmap.seen.done", { what })}</p>;
}

const groupName = (g: RepositoryGroup<Task>) => g.name ?? (g.departmentCode ? t("roadmap.departmentArchives", { code: g.departmentCode }) : t("roadmap.noRepository"));

export function RoadmapScreen({ canReadLog, onOpenPerson }: { canReadLog: boolean; onOpenPerson: (id: string) => void }) {
  const [data, setData] = useState<{ tasks: Task[]; log: LogEntry[] } | null>(null);
  const [error, setError] = useState("");
  const [only, setOnly] = useState("");
  const [hideDone, setHideDone] = useState(false);

  useEffect(() => {
    Promise.all([api<Task[]>("GET", "/api/research"), canReadLog ? api<LogEntry[]>("GET", "/api/search-log") : Promise.resolve([])])
      .then(([tasks, log]) => setData({ tasks, log }))
      .catch((e) => setError(errorText(e)));
  }, [canReadLog]);

  const all = useMemo(() => roadmap(data?.tasks ?? []), [data]);
  const groups = useMemo(
    () => (hideDone && data ? roadmap(data.tasks.filter((r) => coverage(r, data.log)?.level !== "done")) : all),
    [all, data, hideDone],
  );

  if (error) return <p className="error">{error}</p>;
  if (!data) return <p className="hint">{t("common.loading")}</p>;
  const shown = groups.filter((g) => !only || g.key === only);

  return (
    <div className="card tracking roadmap">
      <div className="tracking-head">
        <h1>
          {t("nav.roadmap")} <span className="no-print"><HelpButton topic="roadmap" /></span>
        </h1>
        <span className="hint">{t("roadmap.count", { count: shown.reduce((n, g) => n + g.count, 0) })}</span>
        <span className="tracking-actions no-print">
          <button type="button" className="primary" onClick={() => window.print()} disabled={shown.length === 0}>
            <IconPrinter size={16} /> {t("roadmap.print")}
          </button>
        </span>
      </div>
      <div className="filters no-print">
        <select value={only} onChange={(e) => setOnly(e.target.value)} aria-label={t("roadmap.repository")}>
          <option value="">{t("roadmap.allRepositories")}</option>
          {all.map((g) => (
            <option key={g.key} value={g.key}>
              {groupName(g)} ({g.count})
            </option>
          ))}
        </select>
        {canReadLog && (
          <label className="checkbox">
            <input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} />
            {t("roadmap.hideDone")}
          </label>
        )}
      </div>
      {shown.length === 0 && <p className="hint">{t("roadmap.empty")}</p>}
      {shown.map((g) => (
        <section key={g.key} className="roadmap-repository">
          <h2>
            {groupName(g)} <span className="hint">{g.count}</span>
          </h2>
          {g.communes.map((c) => (
            <div key={`${c.commune}|${c.departmentCode}`} className="roadmap-commune">
              <h3>{c.commune ? (c.departmentCode ? `${c.commune} (${c.departmentCode})` : c.commune) : t("roadmap.noCommune")}</h3>
              {c.registers.map((r) => (
                <div key={r.register ?? r.category ?? ""} className="roadmap-register">
                  <h4>{r.register ?? (r.category ? actLabel(r.category) : t("roadmap.noRegister"))}</h4>
                  <ul>
                    {r.tasks.map((task) => (
                      <li key={task.id}>
                        <span className="roadmap-box" aria-hidden="true" />
                        <div>
                          <p>
                            <strong>
                              <People people={task.people} onOpenPerson={onOpenPerson} />
                            </strong>
                            {[
                              eventLabel(task.eventType) || noteSummary(task.notes),
                              (task.expectedDate ? dateText(task.expectedDate, false) : task.expectedDateText) ?? "",
                              task.estimatedView && t("research.viewShort", { view: task.estimatedView }),
                              task.priority < 3 && t(`research.priority.${task.priority}` as "research.priority.1"),
                            ]
                              .filter(Boolean)
                              .map((part) => ` · ${part}`)}
                            {task.url && /^https?:\/\//i.test(task.url) && (
                              <a className="no-print" href={task.url} target="_blank" rel="noopener noreferrer" title={t("research.openUrl")} aria-label={t("research.openUrl")}>
                                {" "}
                                <IconExternalLink size={14} />
                              </a>
                            )}
                          </p>
                          {(task.landmark || task.toCompare) && <p className="hint">{[task.landmark, task.toCompare].filter(Boolean).join(" · ")}</p>}
                          <CoverageNote found={coverage(task, data.log)} />
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
