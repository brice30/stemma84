/**
 * Réglages → Accès de l'IA : « Bien utiliser l'IA ». Le même guide que celui
 * que l'assistant donne à « bonjour stemma84 » (packages/core/src/ai-guide.ts),
 * lu ici sans rien coûter, avec les demandes à copier.
 */
import { useEffect, useState } from "react";
import { GUIDE_INTRO, GUIDE_MODEL_NOTE, GUIDE_RULES, GUIDE_TASKS, guidePlan, type GuideCounts, type GuideTask } from "@stemma84/core";
import { api } from "../api.ts";
import { getLocale, t } from "../i18n.ts";
import { CopyBlock } from "./McpGuide.tsx";

/** Ce qui attend dans l'arbre ; une liste refusée ou en échec compte pour zéro. */
async function loadCounts(): Promise<GuideCounts> {
  const read = <T,>(url: string) => api<T>("GET", url).catch(() => null);
  const [sources, imported, census, leads] = await Promise.all([
    read<{ hasTranscription: boolean; images: number }[]>("/api/sources"),
    read<{ total: number }>("/api/media/import?limit=1"),
    read<{ toEnter: unknown[] }>("/api/census"),
    read<{ research: { withoutParents: { total: number }; unsourcedActs: { total: number } } }>("/api/research/leads"),
  ]);
  return {
    untranscribed: sources?.filter((s) => !s.hasTranscription && s.images > 0).length ?? 0,
    importFiles: imported?.total ?? 0,
    censusToEnter: census?.toEnter.length ?? 0,
    withoutParents: leads?.research.withoutParents.total ?? 0,
    unsourced: leads?.research.unsourcedActs.total ?? 0,
  };
}

function Task({ task, detail }: { task: GuideTask; detail?: string }) {
  const lang = getLocale();
  return (
    <li>
      <strong>{task.title[lang]}</strong>
      {detail ? ` (${detail})` : ""} · {t("aiGuide.model", { model: task.model[lang] })}
      <CopyBlock text={task.prompt[lang]} label={task.title[lang]} />
    </li>
  );
}

export function AiGuide() {
  const [open, setOpen] = useState(false);
  const [counts, setCounts] = useState<GuideCounts | null>(null);
  const lang = getLocale();
  // Les comptes ne sont demandés qu'à l'ouverture du guide.
  useEffect(() => {
    if (open && !counts) void loadCounts().then(setCounts);
  }, [open, counts]);
  const plan = counts ? guidePlan(counts) : [];
  return (
    <details className="mcp-guide ai-guide" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{t("aiGuide.title")}</summary>
      <p className="hint">{t("aiGuide.phrase")}</p>
      <p>{GUIDE_INTRO[lang]}</p>
      {plan.length > 0 && (
        <>
          <h3>{t("aiGuide.plan")}</h3>
          <ol>
            {plan.map((s) => (
              <Task key={s.task.id} task={s.task} detail={t("aiGuide.count", { what: s.what[lang], count: s.count })} />
            ))}
          </ol>
        </>
      )}
      <h3>{t("aiGuide.tasks")}</h3>
      <ul>
        {GUIDE_TASKS.map((task) => (
          <Task key={task.id} task={task} />
        ))}
      </ul>
      <h3>{t("aiGuide.rules")}</h3>
      <ul>
        {GUIDE_RULES.map((rule) => (
          <li key={rule.fr}>{rule[lang]}</li>
        ))}
      </ul>
      <p className="hint">{GUIDE_MODEL_NOTE[lang]}</p>
    </details>
  );
}
