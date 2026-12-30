/**
 * Cote et vue lues dans le lien (permalien) d'un acte en ligne.
 *
 * Les visionneuses des archives mettent souvent dans l'adresse le nom de
 * l'image affichée, qui contient la cote et la vue :
 *
 *   …/viewer/medias/collections/E/5E1234/FRAD030_5E1234_0071.jpg
 *   …/visualiseur?s=FRAD030_5E1234_0001.jpg&e=FRAD030_5E1234_0071.jpg   (e : l'image montrée)
 *   …/viewer?s=…_0214.jpg&e=…_0314.jpg&img=…_0275.jpg   (Gard : s et e bornent le registre,
 *                                                         img est la vue de l'acte)
 *
 * ou des paramètres nommés : « cote=5 E 1234 », « vue=71 », « page=71 »,
 * « #vue/71 ». Un lien « ark: » seul ne dit rien : on ne renvoie alors rien.
 * La cote est rendue lisible (« 5E1234 » → « 5 E 1234 ») ; ce n'est qu'une
 * proposition, que l'utilisateur reprend ou non (formulaire de la source).
 */

export interface ArchiveLinkClues {
  callNumber: string | null;
  view: string | null;
  /** Département du dépôt (« 30 »), lu dans « FRAD030 ». */
  departmentCode: string | null;
}

const DEPARTMENT = /^(?:FR)?A[DM]0?(\d{2}|2[AB]|97\d)$/i;
/** Nom d'une image dans l'adresse : jetons séparés par « _ », le dernier étant le numéro de vue. */
const IMAGE = /([A-Za-z0-9-]+(?:_[A-Za-z0-9-]+)+)_(\d{2,5})\.(?:jpe?g|png|tiff?|jp2|webp)\b/gi;
const CALL_PARAMS = ["cote", "cotes", "callnumber", "call_number", "unitid"];
const VIEW_PARAMS = ["vue", "view", "page", "img", "image", "numvue", "num_vue", "folio"];

const decode = (s: string) => {
  try {
    return decodeURIComponent(s.replace(/\+/g, " "));
  } catch {
    return s;
  }
};

/** « 5E1234 » → « 5 E 1234 », « 2E1-9 » → « 2 E 1-9 » : un espace entre lettres et chiffres. */
export function readableCallNumber(compact: string): string {
  return compact
    .replace(/([0-9])([A-Za-z])/g, "$1 $2")
    .replace(/([A-Za-z])([0-9])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}

const viewOf = (digits: string) => {
  const n = Number(digits);
  return Number.isFinite(n) && n > 0 ? String(n) : null;
};

/** Ce que le nom d'une image dit : « FRAD030_5E1234_0071 » → département 30, cote 5 E 1234, vue 71. */
function fromImageName(stem: string, number: string): ArchiveLinkClues {
  const tokens = stem.split("_").filter(Boolean);
  let departmentCode: string | null = null;
  const m = tokens[0] ? DEPARTMENT.exec(tokens[0]) : null;
  if (m) {
    departmentCode = m[1]!.toUpperCase();
    tokens.shift();
  }
  // La cote : les jetons restants qui contiennent un chiffre (« 5E1234 », « 3E », « 12 ») ; un mot seul (« EC ») est écarté.
  const call = tokens.filter((t) => /\d/.test(t) || /^[A-Z]{1,3}$/.test(t));
  const callNumber = call.length && call.some((t) => /\d/.test(t)) ? readableCallNumber(call.join(" ")) : null;
  return { callNumber, view: viewOf(number), departmentCode };
}

/** Paramètres de l'adresse (« ? » et « # »), décodés. */
function paramsOf(url: URL): Map<string, string> {
  const params = new Map<string, string>();
  for (const query of [url.search, url.hash]) {
    for (const part of query.replace(/^[?#]/, "").split(/[&;]/)) {
      const at = part.indexOf("=");
      if (at > 0) params.set(decode(part.slice(0, at)).toLowerCase(), decode(part.slice(at + 1)));
    }
  }
  return params;
}
/**
 * L'image montrée : paramètre « img » ou « image » (la vue affichée, quand la plage s–e donne le début
 * et la fin du registre), puis « e » (fin de la plage affichée), sinon le dernier nom de l'adresse.
 */
function shownImage(raw: string, params: Map<string, string>): RegExpMatchArray | undefined {
  const named = (key: string) => (params.get(key) ? [...params.get(key)!.matchAll(IMAGE)].at(-1) : undefined);
  return named("img") ?? named("image") ?? named("e") ?? [...decode(raw).matchAll(IMAGE)].at(-1);
}
/** Nom, sans extension, de l'image que montre un lien (« FRAD030_5E1234_0071 »), ou null. */
export function archiveImageName(url: string | null | undefined): string | null {
  const raw = (url ?? "").trim();
  if (!/^https?:\/\//i.test(raw) || !URL.canParse(raw)) return null;
  const image = shownImage(raw, paramsOf(new URL(raw)));
  return image ? `${image[1]}_${image[2]}` : null;
}

/** Cote et vue lues dans un lien, ou null quand il n'en dit rien. */
export function readArchiveLink(url: string | null | undefined): ArchiveLinkClues | null {
  const raw = (url ?? "").trim();
  if (!/^https?:\/\//i.test(raw)) return null;
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }
  const params = paramsOf(parsed);

  let found: ArchiveLinkClues = { callNumber: null, view: null, departmentCode: null };
  // 1. Le nom de l'image montrée.
  const image = shownImage(raw, params);
  if (image) found = fromImageName(image[1]!, image[2]!);

  // 2. Les paramètres nommés complètent (ou remplacent, s'ils sont plus sûrs).
  for (const key of CALL_PARAMS) {
    const v = params.get(key)?.trim();
    if (v && /\d/.test(v) && v.length <= 60) {
      found.callNumber = /\s/.test(v) ? v.replace(/\s+/g, " ") : readableCallNumber(v);
      break;
    }
  }
  for (const key of VIEW_PARAMS) {
    const v = params.get(key)?.trim();
    if (v && /^\d{1,5}$/.test(v)) {
      found.view = viewOf(v) ?? found.view;
      break;
    }
  }
  // 3. « #vue/71 », « #page71 ».
  if (!found.view) {
    const hash = /(?:vue|view|page)[/=_-]?(\d{1,5})\b/i.exec(decode(parsed.hash));
    if (hash) found.view = viewOf(hash[1]!);
  }
  return found.callNumber || found.view ? found : null;
}

/** Cote ramenée à ses lettres et chiffres, pour comparer « 5 E 1234 » et « 5E1234 ». */
export const compactCallNumber = (s: string | null | undefined) => (s ?? "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();

/**
 * Ce que le lien d'une source propose de changer : la cote et la vue lues dans
 * le lien quand elles manquent ou diffèrent de celles saisies (rien d'autre).
 * Null quand le lien est d'accord ou ne dit rien.
 */
export function linkSuggestion(source: { url: string | null | undefined; callNumber: string | null | undefined; view: string | null | undefined }): { callNumber?: string; view?: string; departmentCode: string | null } | null {
  const link = readArchiveLink(source.url);
  if (!link) return null;
  const out: { callNumber?: string; view?: string; departmentCode: string | null } = { departmentCode: link.departmentCode };
  if (link.callNumber && compactCallNumber(link.callNumber) !== compactCallNumber(source.callNumber)) out.callNumber = link.callNumber;
  const view = (source.view ?? "").trim();
  // Une plage saisie (« 13-14 ») qui contient la vue du lien est d'accord avec lui.
  const range = /^(\d+)\s*-\s*(\d+)$/.exec(view);
  const agrees = range ? Number(link.view) >= Number(range[1]) && Number(link.view) <= Number(range[2]) : /^\d+$/.test(view) && Number(view) === Number(link.view);
  if (link.view && !agrees) out.view = link.view;
  return out.callNumber || out.view ? out : null;
}

/**
 * Indices lus dans le lien d'un article de presse numérisé, sans rien
 * télécharger (Gallica refuse les demandes automatiques) :
 *   - Gallica : « …/ark:/12148/bpt6k1234567x/f3.item » donne la page 3 (la vue
 *     du numéro) ; « …/ark:/12148/cb32836500g/date19340714 » donne la date du numéro ;
 *   - RetroNews : « …/journal/le-petit-exemple/14-juillet-1934/… » donne le
 *     journal et la date ;
 *   - ailleurs : un paramètre « page= » ou « folio= ».
 * `date` est au format AAAA-MM-JJ. Rien de tout cela n'est sûr : l'écran le
 * propose, l'utilisateur l'applique.
 */
export interface PressLinkClues {
  site: "gallica" | "retronews" | "other";
  newspaper: string | null;
  date: string | null;
  page: string | null;
}

const MONTHS: Record<string, number> = {
  janvier: 1, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, aout: 8, septembre: 9, octobre: 10, novembre: 11, decembre: 12,
};
const LOWER_WORDS = new Set(["de", "du", "des", "la", "le", "les", "et", "l", "d", "en", "sur", "aux", "au"]);

/** « le-petit-exemple » → « Le Petit Exemple ». */
function titleFromSlug(slug: string): string {
  return slug
    .split("-")
    .filter(Boolean)
    .map((w, i) => (i > 0 && LOWER_WORDS.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}

const iso = (y: number, m: number, d: number) =>
  y > 1600 && y < 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` : null;

export function readPressLink(url: string | null | undefined): PressLinkClues | null {
  if (!url) return null;
  let u: URL;
  try {
    u = new URL(url.trim());
  } catch {
    return null;
  }
  const path = decode(u.pathname);
  const host = u.hostname.toLowerCase();
  if (host.endsWith("gallica.bnf.fr")) {
    const page = /\/ark:\/\d+\/[a-z0-9]+\/f(\d+)(?:[./]|$)/i.exec(path)?.[1] ?? null;
    const d = /\/date(\d{4})(\d{2})(\d{2})\b/.exec(path);
    const date = d ? iso(Number(d[1]), Number(d[2]), Number(d[3])) : null;
    return page || date ? { site: "gallica", newspaper: null, date, page } : null;
  }
  if (host.endsWith("retronews.fr")) {
    const m = /\/journal\/([a-z0-9-]+)\/(\d{1,2})-([a-zéèêûôà]+)-(\d{4})(?:\/|$)/i.exec(path);
    if (!m) return null;
    const month = MONTHS[m[3]!.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()];
    return { site: "retronews", newspaper: titleFromSlug(m[1]!.toLowerCase()), date: month ? iso(Number(m[4]), month, Number(m[2])) : null, page: null };
  }
  const page = u.searchParams.get("page") ?? u.searchParams.get("folio");
  return page && /^\d{1,4}$/.test(page) ? { site: "other", newspaper: null, date: null, page } : null;
}
