/**
 * Ordre des images d'un acte (recto, verso, vues successives).
 *
 * Un acte a souvent plusieurs images : la page de gauche et celle de droite,
 * un acte à cheval sur deux vues, un recto et son verso. Leur ordre compte, et
 * un import peut les avoir rangées à l'envers. Le seul repère fiable est le nom
 * du fichier d'origine (ou la vue notée à l'ajout) :
 *
 *   AD30_5E1234_0071.jpg, AD30_5E1234_0072.jpg   les vues se suivent
 *   acte_recto.jpg, acte_verso.jpg               recto avant verso
 *   f12r.jpg, f12v.jpg                           folio 12 recto, puis verso
 *   acte.jpg, acte (2).jpg, acte_3.jpg           copies numérotées
 *   IMG_2041.jpg, IMG_2043.jpg                   photos dans l'ordre de la prise de vue
 *
 * On ne compare que des noms de même forme (mêmes lettres, seuls les nombres
 * changent) ; « scan.jpg » et « acte.jpg » ne disent rien de l'ordre. Sans
 * repère pour toutes les images, ou si deux images ont le même, l'ordre est
 * « inconnu » et rien n'est signalé.
 */

export interface OrderableImage {
  id: string;
  /** Nom du fichier tel qu'il a été ajouté. */
  originalName: string | null;
  /** Chemin dans le dossier des médias (si le nom d'origine manque). */
  path?: string | null;
  /** Vue notée à l'ajout (« 71 », « 0071-0072 »). */
  view?: string | null;
}

interface Key {
  shape: string;
  numbers: number[];
}

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** Le repère tiré d'un nom de fichier : sa forme (nombres remplacés par #) et ses nombres, recto/verso compris. */
export function imageNameKey(fileName: string): Key | null {
  let name = fold(fileName.split(/[\\/]/).pop() ?? "").replace(/\.[a-z0-9]{2,4}$/, "").trim();
  if (!name) return null;
  // Copie numérotée en fin de nom : « acte (2) », « acte_2 », « acte-2 », « acte 2 » ; sans numéro, c'est la première.
  let copy = 1;
  const tail = /(?:[ _-]\(?(\d{1,2})\)?|\((\d{1,2})\))$/.exec(name);
  if (tail) {
    copy = Number(tail[1] ?? tail[2]);
    name = name.slice(0, tail.index);
  }
  // Recto (0) et verso (1) : en toutes lettres, ou « r »/« v » collé à un nombre (« f12v », « 0071r »).
  let side = 0;
  name = name.replace(/(^|[^a-z])(recto|verso)(?![a-z])/g, (_m, before: string, word: string) => {
    side = word === "verso" ? 1 : 0;
    return `${before}§`;
  });
  name = name.replace(/(\d)([rv])(?![a-z])/g, (_m, digit: string, letter: string) => {
    side = letter === "v" ? 1 : 0;
    return `${digit}§`;
  });
  const numbers = [...name.matchAll(/\d+/g)].map((m) => Number(m[0]));
  const shape = name.replace(/\d+/g, "#").replace(/[ _-]+/g, "_");
  return { shape, numbers: [...numbers, side, copy] };
}

/** Le premier nombre d'une vue (« 0071-0072 » → 71), ou null. */
function viewNumber(view: string | null | undefined): number | null {
  const m = /\d+/.exec(view ?? "");
  return m ? Number(m[0]) : null;
}

const compareNumbers = (a: number[], b: number[]) => {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? -1) - (b[i] ?? -1);
    if (d !== 0) return d;
  }
  return 0;
};

/**
 * L'ordre que donnent les noms (identifiants, du premier au dernier), ou null
 * quand les noms ne permettent pas de le dire. Les vues notées passent avant
 * les noms quand toutes les images en ont une, toutes différentes.
 */
export function expectedImageOrder(images: OrderableImage[]): string[] | null {
  if (images.length < 2) return null;
  const views = images.map((i) => viewNumber(i.view));
  if (views.every((v) => v !== null) && new Set(views).size === images.length) {
    return images.map((image, i) => ({ id: image.id, v: views[i]! })).sort((a, b) => a.v - b.v).map((x) => x.id);
  }
  const keys = images.map((i) => imageNameKey(i.originalName || i.path || ""));
  if (keys.some((k) => k === null)) return null;
  const shape = keys[0]!.shape;
  if (keys.some((k) => k!.shape !== shape)) return null;
  const sorted = images.map((image, i) => ({ id: image.id, key: keys[i]! })).sort((a, b) => compareNumbers(a.key.numbers, b.key.numbers));
  // Deux images au même repère : rien ne permet de les départager.
  for (let i = 1; i < sorted.length; i++) if (compareNumbers(sorted[i - 1]!.key.numbers, sorted[i]!.key.numbers) === 0) return null;
  return sorted.map((x) => x.id);
}

/**
 * L'ordre attendu quand il diffère de l'ordre actuel (`images` est dans
 * l'ordre où on les montre), sinon null : ordre juste, ou inconnu.
 */
export function imageOrderIssue(images: OrderableImage[]): string[] | null {
  const expected = expectedImageOrder(images);
  if (!expected) return null;
  return expected.some((id, i) => id !== images[i]!.id) ? expected : null;
}

/**
 * Où ranger une image ajoutée à celles d'une source (`existing`, dans l'ordre) :
 * à sa place d'après les noms quand ils le disent, sinon à la fin. Renvoie
 * l'indice d'insertion (0 : en premier ; existing.length : à la fin).
 */
export function insertionIndex(existing: OrderableImage[], added: OrderableImage): number {
  if (existing.length === 0) return 0;
  // On ne range à sa place que si l'ordre actuel suit déjà les noms : sinon, c'est qu'on l'a choisi à la main.
  if (existing.length > 1 && expectedImageOrder(existing)?.some((id, i) => id !== existing[i]!.id) !== false) return existing.length;
  const all = expectedImageOrder([...existing, added]);
  if (!all) return existing.length;
  return all.indexOf(added.id);
}

/** Numéros de vue d'un texte : « 71 », « 0071 », « 70-72 », « 71, 72 » (vide si aucun). */
export function viewNumbers(view: string | null | undefined): Set<number> {
  const out = new Set<number>();
  for (const part of String(view ?? "").split(/[,;/]|\bet\b/)) {
    const range = part.match(/(\d+)\s*[-–à]\s*(\d+)/);
    if (range) {
      const [a, b] = [Number(range[1]), Number(range[2])];
      if (b >= a && b - a <= 50) for (let n = a; n <= b; n++) out.add(n);
      continue;
    }
    const one = part.match(/\d+/);
    if (one) out.add(Number(one[0]));
  }
  return out;
}

/** Images d'un même acte que l'on donne en une fois pendant sa saisie. */
export const MAX_ACT_PAGES = 4;
