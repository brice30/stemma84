/** Lecture des conclusions d'une personne, avec le titre des actes cités. */
import type { DatabaseSync } from "node:sqlite";

export interface Conclusion {
  id: string;
  question: string;
  topic: "father" | "mother" | "other";
  conclusion: string | null;
  certainty: "certain" | "probable" | "possible" | "open";
  isPrivate: boolean;
  evidence: { side: "for" | "against"; text: string; sourceId: string | null; sourceTitle: string | null }[];
}

type Evidence = { side: "for" | "against"; text: string; sourceId: string | null };

/** Chaque preuve avec le titre de son acte. Une source supprimée depuis : la preuve reste, sans son acte. */
export function withTitles(db: DatabaseSync, evidence: Evidence[]): Conclusion["evidence"] {
  const title = db.prepare("SELECT title FROM sources WHERE id = ? AND deleted_at IS NULL");
  return evidence.map((e) => {
    const found = e.sourceId ? (title.get(e.sourceId) as { title: string } | undefined) : undefined;
    return { side: e.side, text: e.text, sourceId: found ? e.sourceId : null, sourceTitle: found?.title ?? null };
  });
}

export function conclusionsOf(db: DatabaseSync, personId: string): Conclusion[] {
  const rows = db.prepare("SELECT * FROM conclusions WHERE person_id = ? AND deleted_at IS NULL ORDER BY created_at, rowid").all(personId) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    question: String(r.question),
    topic: r.topic as Conclusion["topic"],
    conclusion: r.conclusion === null ? null : String(r.conclusion),
    certainty: r.certainty as Conclusion["certainty"],
    isPrivate: Boolean(r.is_private),
    evidence: withTitles(db, JSON.parse(String(r.evidence)) as Evidence[]),
  }));
}
