/**
 * Les pages d'un acte pendant sa saisie : un foyer de recensement commence souvent en
 * bas d'une page et finit en haut de la suivante. Une page est déjà à l'acte (own), dans
 * l'arbre avec un autre acte (tree), un nouveau fichier (new), ou pas encore là (missing).
 */
import { MAX_ACT_PAGES, viewNumbers } from "@stemma84/core";

export interface ActPage {
  key: string;
  kind: "own" | "tree" | "new" | "missing";
  /** Rangée avec l'acte à l'enregistrement. */
  kept: boolean;
  view: string | null;
  id?: string;
  title?: string | null;
  fileName: string;
  mimeType: string;
  url: string;
  file?: File;
  /** Fichier du dossier d'import : le serveur l'y prendra lui-même. */
  importPath?: string;
  /** Adresse directe de l'image, donnée par l'IA. */
  online?: string | null;
  /** Page annoncée par l'IA : sa place reste, même sans image. */
  declared?: boolean;
}
let made = 0;
export const emptyPage = (more: Partial<ActPage> = {}): ActPage => ({ key: `p${++made}`, kind: "missing", kept: true, view: null, fileName: "", mimeType: "", url: "", ...more });
export const canAddPage = (pages: ActPage[]): boolean => pages.length < MAX_ACT_PAGES && pages.every((p) => p.kind !== "missing");

/** « 12 » et deux pages : « 12-13 ». Une vue écrite autrement n'est pas touchée. */
export function spanOf(view: string, from: number, to: number): string {
  const first = [...viewNumbers(view)][0];
  if (first === undefined) return view;
  const written = (n: number) => (n > 1 ? `${first}-${first + n - 1}` : String(first));
  return view.replace(/\s/g, "").replace(/^0+(?=\d)/, "") === written(from) ? written(to) : view;
}
/** La vue de la page de rang `index` : la sienne, sinon d'après celle de l'acte. */
export function pageView(pages: ActPage[], index: number, actView: string | null | undefined): string | null {
  const own = pages[index]?.view;
  if (own) return own;
  // Après une page dont la vue est connue, on compte à partir d'elle.
  for (let i = index - 1; i >= 0; i--) {
    const last = [...viewNumbers(pages[i]?.view)].at(-1);
    if (last !== undefined) return String(last + index - i);
  }
  const numbers = [...viewNumbers(actView)];
  if (!numbers.length) return null;
  return String(numbers[index] ?? numbers.at(-1)! + index - numbers.length + 1);
}
/** Les vues des pages annoncées par l'IA, écrites pour la source : « 12-13 », ou « 12, 40 ». */
export function viewOfPages(views: (string | null)[]): string | null {
  const numbers = [...new Set(views.flatMap((v) => [...viewNumbers(v)]))].sort((a, b) => a - b);
  if (!numbers.length || views.some((v) => !v)) return null;
  const follow = numbers.every((n, i) => i === 0 || n === numbers[i - 1]! + 1);
  return numbers.length > 1 && follow ? `${numbers[0]}-${numbers.at(-1)}` : numbers.join(", ");
}
/** Les pages à ranger ; null quand il n'y a rien à changer. */
export function pagesToSend(pages: ActPage[], ownIds: string[]): ActPage[] | null {
  const kept = pages.filter((p) => p.kept && p.kind !== "missing");
  const same = kept.length === ownIds.length && kept.every((p, i) => p.kind === "own" && p.id === ownIds[i]);
  return kept.length === 0 || same ? null : kept;
}
