/**
 * Nom d'un lien de parenté (en français ou en anglais), d'après le nombre de générations qui
 * séparent chacune des deux personnes de leur ancêtre commun (« up » pour A,
 * « down » pour B) et le sexe de A : « A est le cousin germain de B ».
 * Le degré civil (up + down) est le compte du Code civil.
 */
export type KinshipLanguage = "fr" | "en";
type Sex = "M" | "F" | "U" | string;
type Forms = [string, string, string];

const pick = (sex: Sex, [m, f, u]: Forms) => (sex === "M" ? m : sex === "F" ? f : u);
/** « arrière- » répété, puis « 3 × arrière- » au-delà de deux (plus lisible que quatre « arrière- » de suite). */
const arriere = (n: number) => (n >= 3 ? `${n} × arrière-` : "arrière-".repeat(Math.max(0, n)));

export function kinshipName(up: number, down: number, half: boolean, sex: Sex, lang: KinshipLanguage = "fr"): string {
  if (lang === "en") return englishName(up, down, half, sex);
  const demi = half ? "demi-" : "";
  if (up === 0) {
    if (down === 1) return pick(sex, ["père", "mère", "parent"]);
    return arriere(down - 2) + pick(sex, ["grand-père", "grand-mère", "grand-parent"]);
  }
  if (down === 0) {
    if (up === 1) return pick(sex, ["fils", "fille", "enfant"]);
    return arriere(up - 2) + pick(sex, ["petit-fils", "petite-fille", "petit-enfant"]);
  }
  if (up === 1 && down === 1) return demi + pick(sex, ["frère", "sœur", "frère ou sœur"]);
  if (up === 1) {
    if (down === 2) return demi + pick(sex, ["oncle", "tante", "oncle ou tante"]);
    return arriere(down - 3) + demi + pick(sex, ["grand-oncle", "grand-tante", "grand-oncle ou grand-tante"]);
  }
  if (down === 1) {
    if (up === 2) return demi + pick(sex, ["neveu", "nièce", "neveu ou nièce"]);
    return arriere(up - 3) + demi + pick(sex, ["petit-neveu", "petite-nièce", "petit-neveu ou petite-nièce"]);
  }
  if (up === 2 && down === 2) return demi + pick(sex, ["cousin germain", "cousine germaine", "cousin germain"]);
  if (up === 3 && down === 3) return pick(sex, ["cousin issu de germain", "cousine issue de germain", "cousin issu de germain"]);
  if (up === 2 && down === 3) return pick(sex, ["oncle à la mode de Bretagne", "tante à la mode de Bretagne", "oncle ou tante à la mode de Bretagne"]);
  if (up === 3 && down === 2) return pick(sex, ["neveu à la mode de Bretagne", "nièce à la mode de Bretagne", "neveu ou nièce à la mode de Bretagne"]);
  return pick(sex, ["cousin éloigné", "cousine éloignée", "cousin éloigné"]);
}

/** « great- » répété ; « 3× great- » au-delà de deux. */
const great = (n: number) => (n >= 3 ? `${n}× great-` : "great-".repeat(Math.max(0, n)));
const ORDINALS = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];
const ordinal = (n: number) => ORDINALS[n - 1] ?? `${n}th`;
const REMOVED = ["", " once removed", " twice removed", " three times removed"];

/** Nom anglais : cousins comptés à l'anglaise (« second cousin once removed »). */
function englishName(up: number, down: number, half: boolean, sex: Sex): string {
  const h = half ? "half-" : "";
  if (up === 0) {
    if (down === 1) return pick(sex, ["father", "mother", "parent"]);
    return great(down - 2) + pick(sex, ["grandfather", "grandmother", "grandparent"]);
  }
  if (down === 0) {
    if (up === 1) return pick(sex, ["son", "daughter", "child"]);
    return great(up - 2) + pick(sex, ["grandson", "granddaughter", "grandchild"]);
  }
  if (up === 1 && down === 1) return h + pick(sex, ["brother", "sister", "sibling"]);
  if (up === 1) {
    if (down === 2) return h + pick(sex, ["uncle", "aunt", "uncle or aunt"]);
    return great(down - 2) + h + pick(sex, ["uncle", "aunt", "uncle or aunt"]);
  }
  if (down === 1) {
    if (up === 2) return h + pick(sex, ["nephew", "niece", "nephew or niece"]);
    return great(up - 2) + h + pick(sex, ["nephew", "niece", "nephew or niece"]);
  }
  const degree = Math.min(up, down) - 1;
  const removed = Math.abs(up - down);
  const cousin = (degree === 1 ? h : "") + `${ordinal(degree)} cousin`;
  return cousin + (REMOVED[removed] ?? ` ${removed} times removed`);
}

/** « le » ou « la » devant le nom du lien (« l' » devant une voyelle) ; « the » en anglais. */
export function article(name: string, sex: Sex, lang: KinshipLanguage = "fr"): string {
  if (lang === "en") return "the ";
  if (/^[aeéiouy]/i.test(name)) return "l'";
  return sex === "F" ? "la " : "le ";
}

/** « de » contracté devant l'article : « du père », « de la mère », « de l'oncle ». */
export function ofThe(name: string, sex: Sex, lang: KinshipLanguage = "fr"): string {
  if (lang === "en") return `of the ${name}`;
  const a = article(name, sex, lang);
  return a === "le " ? `du ${name}` : `de ${a}${name}`;
}

/**
 * Le lien de sang entre deux conjoints, pour le couple : « cousins issus de
 * germains », « oncle et nièce ». `senior` : le sexe de celui qui est le plus
 * près de l'ancêtre commun (il ne sert que si les branches sont inégales).
 */
export function coupleKinshipName(up: number, down: number, half: boolean, senior: Sex, lang: KinshipLanguage = "fr"): string {
  const near = Math.min(up, down);
  const far = Math.max(up, down);
  const junior: Sex = senior === "M" ? "F" : senior === "F" ? "M" : "U";
  if (near !== far && (near <= 1 || (lang === "fr" && near === 2 && far === 3))) {
    const pair = [kinshipName(near, far, half, senior, lang), kinshipName(far, near, half, junior, lang)] as const;
    // « oncle à la mode de Bretagne et nièce à la mode de Bretagne » : une seule fois.
    const manner = " à la mode de Bretagne";
    const [a, b] = pair[0].endsWith(manner) ? [pair[0].slice(0, -manner.length), pair[1]] : pair;
    return `${a} ${lang === "en" ? "and" : "et"} ${b}`;
  }
  if (lang === "en") {
    if (near === 1) return half ? "half-siblings" : "siblings";
    return kinshipName(up, down, half, "U", "en").replace("cousin", "cousins");
  }
  const demi = half ? "demi-" : "";
  if (near === 1) return `${demi}frère et ${demi}sœur`;
  if (near === 2 && far === 2) return `${demi}cousins germains`;
  if (near === 3 && far === 3) return "cousins issus de germains";
  if (near === far) return "cousins éloignés";
  return `cousins éloignés, à ${far - near} génération${far - near > 1 ? "s" : ""} d'écart`;
}

/**
 * Lien d'une personne avec l'individu principal, dit par rapport à un ancêtre de
 * celui-ci quand c'est plus parlant : « cousine germaine de la grand-mère » plutôt
 * que « cousine éloignée ». `up` : générations de l'individu principal à l'ancêtre
 * commun ; `down` : de la personne à cet ancêtre ; `peerSex` : le sexe de l'ancêtre
 * de l'individu principal qui est de la même génération que la personne.
 */
export function rootKinshipName(up: number, down: number, half: boolean, sex: Sex, peerSex: Sex | null, lang: KinshipLanguage = "fr"): string {
  if (peerSex === null || up <= down || down < 2 || down > 3) return kinshipName(down, up, half, sex, lang);
  return `${kinshipName(down, down, half, sex, lang)} ${ofThe(kinshipName(0, up - down, false, peerSex, lang), peerSex, lang)}`;
}

const MULTIPLES: Record<KinshipLanguage, string[]> = {
  fr: ["jumeaux", "triplés", "quadruplés", "quintuplés", "sextuplés"],
  en: ["twins", "triplets", "quadruplets", "quintuplets", "sextuplets"],
};
/** « jumeaux », « jumelles », « triplés »… d'après le nombre d'enfants et leur sexe. */
export function multipleBirthName(sexes: Sex[], lang: KinshipLanguage = "fr"): string {
  const name = MULTIPLES[lang][sexes.length - 2] ?? (lang === "en" ? `${sexes.length} children of one birth` : `${sexes.length} enfants d'une même naissance`);
  if (lang === "en" || sexes.length > 6 || sexes.some((s) => s !== "F")) return name;
  return sexes.length === 2 ? "jumelles" : name.replace(/és$/, "ées");
}

/** Fraction d'un coefficient de consanguinité (toujours une somme de puissances de 1/2) : 0,015625 -> « 1/64 ». */
export function dyadicFraction(value: number): string {
  if (value === 0) return "0";
  let n = value;
  let d = 1;
  for (let i = 0; i < 60 && !Number.isInteger(n); i++) {
    n *= 2;
    d *= 2;
  }
  return d === 1 ? String(n) : `${n}/${d}`;
}
