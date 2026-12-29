/**
 * La liste des changements en phrases, personne par personne : ce que l'on relit
 * avant d'enregistrer un acte. Chaque changement y figure, dans une ligne ou dans
 * la liste des faits cités ; le détail champ par champ reste dans ChangeList.
 */
import { t, type TextKey } from "../i18n.ts";
import { columnLabel, refText, tableLabel, valueText, type FieldChange, type RowChange } from "../research/ChangeList.tsx";

export interface SummaryGroup {
  title: string;
  /** Fiche à créer. */
  isNew: boolean;
  lines: string[];
}

const field = (c: RowChange, column: string): FieldChange | undefined => c.fields.find((f) => f.column === column);
const after = (c: RowChange, column: string): string => {
  const f = field(c, column);
  return f && f.after !== null && f.after !== "" ? valueText(c.table, column, f.after, f.afterRef) : "";
};

/** Date, lieu, heure, âge et note d'un événement ajouté. */
function eventLine(c: RowChange): string {
  const name = refText({ ...c.subject, name: "" }).replace(/ — $/, "");
  const detail = after(c, "place_detail");
  const place = [after(c, "place_id"), detail && `(${detail})`].filter(Boolean).join(" ");
  const ages = ["age", "husband_age", "wife_age"].map((column) => after(c, column) && `${columnLabel("events", column).toLowerCase()} : ${after(c, column)}`);
  const values = [after(c, "date_gedcom"), after(c, "time"), place, ...ages, after(c, "notes").replaceAll("\n", " ; ")].filter(Boolean);
  return `${name} : ${values.length ? values.join(", ") : t("actEntry.line.empty")}`;
}
const updateLines = (c: RowChange, label: string): string[] =>
  c.fields.map((f) =>
    t(f.before === null || f.before === "" ? "actEntry.line.completed" : "actEntry.line.changed", {
      what: `${label}, ${columnLabel(c.table, f.column).toLowerCase()}`,
      before: valueText(c.table, f.column, f.before, f.beforeRef),
      after: valueText(c.table, f.column, f.after, f.afterRef),
    }),
  );

export function summarize(changes: RowChange[]): SummaryGroup[] {
  const groups = new Map<string, SummaryGroup>();
  // Deux homonymes restent deux fiches : la personne d'abord, son nom à défaut.
  const group = (id: string, title: string): SummaryGroup => {
    if (!groups.has(id)) groups.set(id, { title, isNew: false, lines: [] });
    return groups.get(id)!;
  };
  const owner = (c: RowChange, column: string): SummaryGroup => {
    const id = field(c, column)?.after;
    return group(id ? String(id) : `name:${c.subject.name}`, c.subject.name);
  };
  // La liste du recensement, telle qu'elle est écrite : une ligne par personne, les noms sans fiche compris.
  const lines = changes.filter((c) => c.table === "census_lines" && c.kind === "create");
  const people = changes.filter((c) => c.table === "persons");
  for (const c of people) {
    const g = group(c.id, c.subject.name);
    if (c.kind === "create") {
      g.isNew = true;
      if (after(c, "sex") && field(c, "sex")!.after !== "U") g.lines.push(after(c, "sex"));
    } else g.lines.push(...updateLines(c, tableLabel(c.table)));
  }
  const cited: string[] = [];
  let sourceTitle = "";
  const source = () => group("source", t("actEntry.group.source"));
  for (const c of changes) {
    if (c.table === "persons" || lines.includes(c)) continue;
    if (c.table === "census_households" && c.kind === "create") {
      group("household", t("census.group", { date: [after(c, "date_gedcom"), after(c, "place_detail"), after(c, "place_id")].filter(Boolean).join(", ") })).lines.push(
        ...lines.map((l) => {
          const said = [after(l, "relation"), after(l, "age"), after(l, "birth_year") && t("census.bornIn", { year: after(l, "birth_year") }), after(l, "occupation")].filter(Boolean);
          return `${[l.subject.name, ...said].join(", ")}${field(l, "person_id")?.after ? "" : ` — ${t("census.nameOnlyShort")}`}`;
        }),
        ...(after(c, "notes") ? [after(c, "notes")] : []),
      );
      continue;
    }
    if (c.table === "citations" && c.kind === "create") {
      const event = c.fields.find((f) => ["event_id", "person_id", "family_id"].includes(f.column) && f.afterRef)?.afterRef;
      sourceTitle ||= after(c, "source_id");
      cited.push(event ? refText(event) : refText(c.subject));
    } else if (c.table === "person_names" && c.kind === "create" && groups.get(String(field(c, "person_id")?.after))?.isNew) continue;
    else if (c.table === "events" && c.kind === "create") owner(c, field(c, "person_id")?.after ? "person_id" : "family_id").lines.push(eventLine(c));
    else if (c.table === "event_participants" && c.kind === "create") owner(c, "person_id").lines.push(t("actEntry.line.participant", { role: after(c, "role"), event: after(c, "event_id") }));
    else if (c.table === "family_children" && c.kind === "create") group(String(field(c, "child_id")?.after), after(c, "child_id")).lines.push(t("actEntry.line.child", { parents: after(c, "family_id") }));
    else if (c.table === "families" && c.kind === "create") group(c.id, c.subject.name).lines.unshift([t("actEntry.line.union"), field(c, "kind")?.after === "unknown" ? "" : after(c, "kind").toLowerCase()].filter(Boolean).join(", "));
    else if (c.table === "sources" && c.kind === "create") source().lines.push(t("actEntry.line.source", { title: c.subject.name }));
    else if (c.kind === "update") {
      const g = c.table === "sources" || c.table === "citations" ? source() : group(c.table === "families" ? c.id : (c.subject.ownerId ?? `name:${c.subject.name}`), c.subject.name);
      g.lines.push(...updateLines(c, c.subject.eventType ? refText({ ...c.subject, name: "" }).replace(/ — $/, "") : tableLabel(c.table)));
    } else group("rest", t("actEntry.group.rest")).lines.push(`${t(`preview.${c.kind}` as TextKey)} — ${tableLabel(c.table)} : ${refText(c.subject)}`);
  }
  if (cited.length) source().lines.push(t("actEntry.line.cited", { title: sourceTitle, facts: [...new Set(cited)].join(" ; ") }));
  const last = groups.get("source");
  return [...[...groups.values()].filter((g) => g !== last), ...(last ? [last] : [])].filter((g) => g.isNew || g.lines.length > 0);
}
