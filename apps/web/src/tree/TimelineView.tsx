/**
 * Vue « Frise » de l'arbre : la vie de la personne au centre, dans l'ordre,
 * avec son âge à chaque événement ; s'y ajoutent, pendant sa vie, les
 * naissances de ses frères et sœurs et de ses enfants, le décès de ses parents,
 * de son conjoint et de ses enfants, et les événements de ses unions.
 * Le contexte historique (history.tsx) s'y glisse à sa date, en retrait, et se masque.
 */
import { useEffect, useState } from "react";
import { api } from "../api.ts";
import { dateText, errorText, hasText, t } from "../i18n.ts";
import { FACT_COLORS, factText, HistorySelect, shownFacts, useHistoryMode, yearsOf, type Fact } from "./history.tsx";
import type { TreePerson } from "./layout.ts";

interface Item {
  id: string;
  type: string;
  label: string | null;
  dateText: string | null;
  /** Date GEDCOM, pour l'écrire dans la langue choisie. */
  date?: string | null;
  sort: string | null;
  place: string | null;
  personId: string;
  relation: "self" | "father" | "mother" | "spouse" | "child" | "sibling" | "couple";
}

const typeName = (type: string, label: string | null) => {
  const key = `event.${type}`;
  const name = hasText(key) ? t(key) : type;
  return label && (type === "EVEN" || type === "OCCU" || type === "FACT") ? `${name} : ${label}` : name;
};
const nameOf = (p: TreePerson | undefined) => (p ? [p.given, p.surname.toUpperCase()].filter(Boolean).join(" ") : "");

/** Âge en années révolues entre deux clés de tri « AAAA-MM-JJ » (mois ou jour 00 : inconnus). */
function age(from: string | null, to: string | null): number | null {
  if (!from || !to) return null;
  const [y1, m1, d1] = from.split("-").map(Number) as [number, number, number];
  const [y2, m2, d2] = to.split("-").map(Number) as [number, number, number];
  let years = y2 - y1;
  if (m1 && m2 && (m2 < m1 || (m2 === m1 && d1 && d2 && d2 < d1))) years--;
  return years >= 0 ? years : null;
}

/** Glisse les faits à leur date parmi les événements ; ceux sans date gardent leur place. */
export function mergeFacts<I extends { sort: string | null }, F extends { sort: string }>(items: I[], facts: F[]): ({ item: I } | { fact: F })[] {
  const waiting = [...facts].sort((a, b) => a.sort.localeCompare(b.sort));
  const out: ({ item: I } | { fact: F })[] = [];
  for (const item of items) {
    while (item.sort && waiting.length && waiting[0]!.sort < item.sort) out.push({ fact: waiting.shift()! });
    out.push({ item });
  }
  // Ceux qui restent : après le dernier événement daté, avant ceux sans date.
  const last = out.findLastIndex((x) => "fact" in x || x.item.sort !== null);
  out.splice(last + 1, 0, ...waiting.map((fact) => ({ fact })));
  return out;
}

export function TimelineView({ personId, onOpen }: { personId: string; onOpen: (id: string) => void }) {
  const [data, setData] = useState<{ person: TreePerson; items: Item[]; people: Record<string, TreePerson>; history: Fact[] } | null>(null);
  const [historyMode] = useHistoryMode();
  const [error, setError] = useState("");
  useEffect(() => {
    setData(null);
    api<{ person: TreePerson; items: Item[]; people: Record<string, TreePerson>; history: Fact[] }>("GET", `/api/tree/timeline?history=1&id=${encodeURIComponent(personId)}`)
      .then(setData)
      .catch((e) => setError(errorText(e)));
  }, [personId]);

  if (error) return <p className="error">{error}</p>;
  if (!data) return <p className="hint">{t("common.loading")}</p>;
  const birth = data.items.find((i) => i.relation === "self" && ["BIRT", "BAPM", "CHR"].includes(i.type) && i.sort)?.sort ?? null;
  if (data.items.length === 0) return <p className="hint">{t("tree.timelineEmpty")}</p>;

  const who = (item: Item) => {
    const p = data.people[item.personId];
    if (item.relation === "self") return "";
    const sex = p?.sex === "M" ? "M" : p?.sex === "F" ? "F" : "U";
    if (item.relation === "couple") return t("tree.timelineWith", { name: nameOf(p) });
    return `${t(`tree.timelineRel.${item.relation}.${sex}`)} ${nameOf(p)}`;
  };

  return (
    <>
    <HistorySelect />
    <ol className="timeline">
      {mergeFacts(data.items, shownFacts(data.history, historyMode)).map((entry) => {
        if ("fact" in entry) {
          const f = entry.fact;
          const { title, text } = factText(f);
          const years = birth && f.sort > birth ? age(birth, f.sort) : null;
          return (
            <li key={f.id} className="timeline-item rel-history">
              <span className="timeline-date">{yearsOf(f)}</span>
              <span className="timeline-age">{years !== null ? t("tree.timelineAge", { n: years }) : ""}</span>
              <span className="timeline-dot" style={{ background: FACT_COLORS[f.category] }} aria-hidden="true" />
              <span className="timeline-text" title={f.source ? `${t("context.source")} ${f.source}` : undefined}>
                <em>{title}</em>
                {(text || f.place) && <span className="hint"> · {[f.place, text].filter(Boolean).join(" · ")}</span>}
              </span>
            </li>
          );
        }
        const { item } = entry;
        const years = item.sort ? age(birth, item.sort) : null;
        return (
          <li key={item.id} className={`timeline-item rel-${item.relation}`}>
            <span className="timeline-date">{(item.date ? dateText(item.date, false) : item.dateText) ?? t("tree.timelineNoDate")}</span>
            <span className="timeline-age">{years !== null && item.sort !== birth ? t("tree.timelineAge", { n: years }) : ""}</span>
            <span className="timeline-dot" aria-hidden="true" />
            <span className="timeline-text">
              <strong>{typeName(item.type, item.label)}</strong>
              {item.relation !== "self" && (
                <>
                  {" "}
                  <button type="button" className="link" onClick={() => onOpen(item.personId)}>
                    {who(item)}
                  </button>
                </>
              )}
              {item.place && <span className="hint"> · {item.place}</span>}
            </span>
          </li>
        );
      })}
    </ol>
    </>
  );
}
