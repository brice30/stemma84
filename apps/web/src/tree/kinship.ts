/** Réponse de /api/tree/kinship, et la phrase qui dit le lien (vue « Parenté » et affichage complet). */
import { t } from "../i18n.ts";
import { article, kinshipName } from "./kinshipName.ts";
import type { TreePerson } from "./layout.ts";

export interface Kinship {
  kind: "same" | "blood" | "spouse" | "alliance" | "none";
  up: number;
  down: number;
  half: boolean;
  ancestors: string[];
  pathA: string[];
  pathB: string[];
  chain: { id: string; link: "parent" | "child" | "spouse" | null }[];
  people: Record<string, TreePerson>;
}

export const kinPersonName = (p: { surname: string; given: string } | undefined) =>
  p ? [p.surname.toUpperCase(), p.given].filter(Boolean).join(" ") || t("people.unknownName") : "";

export const kinshipUrl = (a: string, b: string) => `/api/tree/kinship?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`;

/** « DUPONT Antoine est l'oncle de DUPONT Marie. » */
export function kinshipSentence(kin: Kinship, aId: string, bId: string): string {
  const person = kin.people[aId];
  if (!person || !kin.people[bId]) return "";
  const names = { a: kinPersonName(person), b: kinPersonName(kin.people[bId]) };
  if (kin.kind === "same") return t("tree.kinSame");
  if (kin.kind === "spouse") return t("tree.kinSpouse", names);
  if (kin.kind === "alliance") return t("tree.kinAlliance", names);
  if (kin.kind === "none") return t("tree.kinNone", names);
  const name = kinshipName(kin.up, kin.down, kin.half, person.sex);
  return t("tree.kinIs", { ...names, rel: `${article(name, person.sex)}${name}` });
}
