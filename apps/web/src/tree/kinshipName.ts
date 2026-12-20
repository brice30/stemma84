/**
 * Nom d'un lien de parenté (en français ou en anglais selon la langue choisie), d'après le nombre de générations qui
 * séparent chacune des deux personnes de leur ancêtre commun (« up » pour A,
 * « down » pour B) et le sexe de A : « A est le cousin germain de B ».
 * Le degré civil (up + down) est le compte du Code civil.
 */
import { getLocale } from "../i18n.ts";

type Sex = "M" | "F" | "U" | string;
type Forms = [string, string, string];

const pick = (sex: Sex, [m, f, u]: Forms) => (sex === "M" ? m : sex === "F" ? f : u);
/** « arrière- » répété, puis « 3 × arrière- » au-delà de deux (plus lisible que quatre « arrière- » de suite). */
const arriere = (n: number) => (n >= 3 ? `${n} × arrière-` : "arrière-".repeat(Math.max(0, n)));

export function kinshipName(up: number, down: number, half: boolean, sex: Sex): string {
  if (getLocale() === "en") return englishName(up, down, half, sex);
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
export function article(name: string, sex: Sex): string {
  if (getLocale() === "en") return "the ";
  if (/^[aeéiouy]/i.test(name)) return "l'";
  return sex === "F" ? "la " : "le ";
}

/** « de » contracté devant l'article : « du père », « de la mère », « de l'oncle ». */
export function ofThe(name: string, sex: Sex): string {
  if (getLocale() === "en") return `of the ${name}`;
  const a = article(name, sex);
  return a === "le " ? `du ${name}` : `de ${a}${name}`;
}
