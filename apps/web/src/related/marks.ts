/**
 * Repères de parenté : couples apparentés, croisements entre branches et
 * naissances multiples (GET /api/related/marks), lus une fois par écran et relus
 * après chaque modification. On peut les masquer dans Réglages → Affichage
 * (choix retenu sur cet appareil) : ni badge ni trait particulier alors.
 */
import { useEffect, useMemo, useState } from "react";
import { api } from "../api.ts";

interface MarksData {
  rootId: string | null;
  /** Union apparentée -> degré civil. */
  couples: Record<string, number>;
  crossings: string[];
  relatedSpouses: string[];
  fromRelated: string[];
  births: { members: string[]; status: "detected" | "confirmed"; sexes: string[] }[];
  /** Ancêtre de l'individu principal -> nombre de places dans son ascendance (2 ou plus). */
  repeats: Record<string, number>;
}
export interface Marks extends Omit<MarksData, "crossings" | "relatedSpouses" | "fromRelated"> {
  crossings: Set<string>;
  relatedSpouses: Set<string>;
  fromRelated: Set<string>;
  birthOf: Map<string, MarksData["births"][number]>;
  /** Enfant d'une naissance multiple -> clé de cette naissance (pour relier les traits). */
  twins: Map<string, string>;
}

const KEY = "stemma84.related.badges";
export const showsMarks = () => localStorage.getItem(KEY) !== "0";
export const saveShowsMarks = (on: boolean) => localStorage.setItem(KEY, on ? "1" : "0");

const build = (d: MarksData): Marks => ({
  ...d,
  crossings: new Set(d.crossings),
  relatedSpouses: new Set(d.relatedSpouses),
  fromRelated: new Set(d.fromRelated),
  birthOf: new Map(d.births.flatMap((b) => b.members.map((id) => [id, b] as const))),
  twins: new Map(d.births.flatMap((b, i) => b.members.map((id) => [id, String(i)] as const))),
});
export const NO_MARKS: Marks = build({ rootId: null, couples: {}, crossings: [], relatedSpouses: [], fromRelated: [], births: [], repeats: {} });

/** Tous les repères, même masqués (pour les filtres). `version` : change après une modification. */
export function useAllMarks(version: unknown = 0): Marks {
  const [data, setData] = useState<Marks>(NO_MARKS);
  useEffect(() => {
    let current = true;
    api<MarksData>("GET", "/api/related/marks")
      .then((d) => current && setData(build(d)))
      // Sans eux, l'écran reste utilisable : il n'a simplement pas de repères.
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [version]);
  return data;
}
/** Les repères à montrer : aucun s'ils sont masqués dans les réglages. */
export function useMarks(version: unknown = 0): Marks {
  const all = useAllMarks(version);
  return useMemo(() => (showsMarks() ? all : NO_MARKS), [all]);
}
