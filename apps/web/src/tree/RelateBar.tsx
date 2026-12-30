/**
 * Bandeau de « Relier deux personnes », au-dessus de l'affichage complet : la
 * personne 1, la personne 2, ce qu'il faut faire, puis le lien trouvé.
 */
import { IconArrowsExchange, IconX } from "@tabler/icons-react";
import { t } from "../i18n.ts";
import { kinPersonName, kinshipSentence, type Kinship } from "./kinship.ts";

export type Slot = "a" | "b";
export interface Relating {
  a: string | null;
  b: string | null;
  /** Personne que le prochain clic choisit ; null quand les deux le sont. */
  next: Slot | null;
  /** La personne touchée est déjà l'autre des deux. */
  twice?: boolean;
}

/** Choix d'une personne : la même ne peut pas être la 1 et la 2. */
export function pick(relating: Relating, id: string): Relating {
  const slot = relating.next;
  if (!slot) return relating;
  if (relating[slot === "a" ? "b" : "a"] === id) return { ...relating, twice: true };
  const chosen = { ...relating, [slot]: id, twice: false };
  return { ...chosen, next: !chosen.a ? "a" : !chosen.b ? "b" : null };
}

export function RelateBar({
  relating,
  people,
  kinship,
  error,
  onChange,
  onQuit,
}: {
  relating: Relating;
  people: Record<string, { surname: string; given: string }>;
  kinship: Kinship | null;
  error: string;
  onChange: (relating: Relating) => void;
  onQuit: () => void;
}) {
  const { a, b, next, twice } = relating;
  const slot = (key: Slot, n: 1 | 2) => {
    const id = relating[key];
    return (
      <button
        type="button"
        className={`secondary relate-slot${next === key ? " active" : ""}`}
        aria-pressed={next === key}
        title={t("tree.relate.change", { n })}
        onClick={() => onChange({ ...relating, next: key, twice: false })}
      >
        <span className="relate-number">{n}</span> <span className="relate-name">{id ? kinPersonName(people[id]) : t("tree.relate.toChoose")}</span>
      </button>
    );
  };
  let text = "";
  if (error) text = error;
  else if (twice) text = t("tree.relate.twice");
  else if (next) text = t("tree.relate.click", { n: next === "a" ? 1 : 2 });
  else if (!kinship || !a || !b) text = t("common.loading");
  else if (kinship.kind === "alliance") text = t("tree.relate.alliance", { a: kinPersonName(kinship.people[a]), b: kinPersonName(kinship.people[b]) });
  else text = kinshipSentence(kinship, a, b);
  return (
    <div className="relate-bar" role="group" aria-label={t("tree.relate")}>
      {slot("a", 1)}
      <button
        type="button"
        className="icon-button relate-swap"
        disabled={!a && !b}
        onClick={() => onChange({ a: b, b: a, next: next && (!a || !b) ? (next === "a" ? "b" : "a") : next, twice: false })}
        title={t("tree.relate.swap")}
        aria-label={t("tree.relate.swap")}
      >
        <IconArrowsExchange size={18} />
      </button>
      {slot("b", 2)}
      <button type="button" className="icon-button relate-quit" onClick={onQuit} title={t("tree.relate.quit")} aria-label={t("tree.relate.quit")}>
        <IconX size={20} />
      </button>
      <span className={`relate-text${error ? " error" : ""}`} role="status">
        {text}
        {!next && kinship?.kind === "none" && <span className="hint"> {t("tree.relate.tryOther")}</span>}
      </span>
    </div>
  );
}
