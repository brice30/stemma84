/**
 * Départements français : numéro, nom actuel et anciens noms. Sert à retrouver
 * le numéro quand une fiche ne donne que le nom (dépôt ou lieu importé d'un
 * GEDCOM : « Archives départementales du Gard » → « 30 »).
 */
import { fold } from "./entry-format.ts";

const NAMES: Record<string, string[]> = {
  "01": ["Ain"], "02": ["Aisne"], "03": ["Allier"], "04": ["Alpes-de-Haute-Provence", "Basses-Alpes"], "05": ["Hautes-Alpes"],
  "06": ["Alpes-Maritimes"], "07": ["Ardèche"], "08": ["Ardennes"], "09": ["Ariège"], "10": ["Aube"], "11": ["Aude"], "12": ["Aveyron"],
  "13": ["Bouches-du-Rhône"], "14": ["Calvados"], "15": ["Cantal"], "16": ["Charente"], "17": ["Charente-Maritime", "Charente-Inférieure"],
  "18": ["Cher"], "19": ["Corrèze"], "2A": ["Corse-du-Sud"], "2B": ["Haute-Corse"], "21": ["Côte-d'Or"], "22": ["Côtes-d'Armor", "Côtes-du-Nord"],
  "23": ["Creuse"], "24": ["Dordogne"], "25": ["Doubs"], "26": ["Drôme"], "27": ["Eure"], "28": ["Eure-et-Loir"], "29": ["Finistère"],
  "30": ["Gard"], "31": ["Haute-Garonne"], "32": ["Gers"], "33": ["Gironde"], "34": ["Hérault"], "35": ["Ille-et-Vilaine"], "36": ["Indre"],
  "37": ["Indre-et-Loire"], "38": ["Isère"], "39": ["Jura"], "40": ["Landes"], "41": ["Loir-et-Cher"], "42": ["Loire"], "43": ["Haute-Loire"],
  "44": ["Loire-Atlantique", "Loire-Inférieure"], "45": ["Loiret"], "46": ["Lot"], "47": ["Lot-et-Garonne"], "48": ["Lozère"],
  "49": ["Maine-et-Loire"], "50": ["Manche"], "51": ["Marne"], "52": ["Haute-Marne"], "53": ["Mayenne"], "54": ["Meurthe-et-Moselle", "Meurthe"],
  "55": ["Meuse"], "56": ["Morbihan"], "57": ["Moselle"], "58": ["Nièvre"], "59": ["Nord"], "60": ["Oise"], "61": ["Orne"], "62": ["Pas-de-Calais"],
  "63": ["Puy-de-Dôme"], "64": ["Pyrénées-Atlantiques", "Basses-Pyrénées"], "65": ["Hautes-Pyrénées"], "66": ["Pyrénées-Orientales"],
  "67": ["Bas-Rhin"], "68": ["Haut-Rhin"], "69": ["Rhône"], "70": ["Haute-Saône"], "71": ["Saône-et-Loire"], "72": ["Sarthe"], "73": ["Savoie"],
  "74": ["Haute-Savoie"], "75": ["Paris", "Seine"], "76": ["Seine-Maritime", "Seine-Inférieure"], "77": ["Seine-et-Marne"],
  "78": ["Yvelines", "Seine-et-Oise"], "79": ["Deux-Sèvres"], "80": ["Somme"], "81": ["Tarn"], "82": ["Tarn-et-Garonne"], "83": ["Var"],
  "84": ["Vaucluse"], "85": ["Vendée"], "86": ["Vienne"], "87": ["Haute-Vienne"], "88": ["Vosges"], "89": ["Yonne"],
  "90": ["Territoire de Belfort"], "91": ["Essonne"], "92": ["Hauts-de-Seine"], "93": ["Seine-Saint-Denis"], "94": ["Val-de-Marne"],
  "95": ["Val-d'Oise"], "971": ["Guadeloupe"], "972": ["Martinique"], "973": ["Guyane"], "974": ["La Réunion", "Réunion"], "976": ["Mayotte"],
};

/** Mots seulement : sans accents, tirets ni apostrophes. */
const plain = (text: string) => fold(text).replace(/[^a-z0-9]+/g, " ").trim();

// Les noms les plus longs d'abord : « Seine-et-Marne » avant « Seine ».
const BY_NAME = Object.entries(NAMES)
  .flatMap(([code, names]) => names.map((n) => ({ code, name: plain(n) })))
  .sort((a, b) => b.name.length - a.name.length);

/** « Gard » → « 30 », « Basses-Alpes » → « 04 » ; null si ce n'est pas exactement un nom de département. */
export function departmentCodeOfName(name: string | null | undefined): string | null {
  if (!name) return null;
  const p = plain(name);
  return BY_NAME.find((d) => d.name === p)?.code ?? null;
}

/** Numéro d'un département cité dans un texte : « AD 30 », « Archives du Gard (30) », « Archives départementales du Gard ». */
export function departmentCodeInText(text: string | null | undefined): string | null {
  if (!text) return null;
  const p = plain(text);
  const number = /\b(?:fr)?a[dm] ?0?(\d{2}|2[ab]|97\d)\b/.exec(p)?.[1] ?? /\(\s*(\d{2}|2[AB]|97\d)\s*\)/i.exec(text)?.[1];
  if (number && NAMES[number.toUpperCase()]) return number.toUpperCase();
  return BY_NAME.find((d) => ` ${p} `.includes(` ${d.name} `))?.code ?? null;
}

/** Département d'un code postal français : « 30000 » → « 30 », « 20000 » → « 2A », « 97110 » → « 971 ». */
export function departmentCodeOfPostalCode(code: string | null | undefined): string | null {
  const c = code?.trim() ?? "";
  if (!/^\d{5}$/.test(c)) return null;
  if (c.startsWith("20")) return Number(c) < 20200 ? "2A" : "2B";
  const d = c.startsWith("97") ? c.slice(0, 3) : c.slice(0, 2);
  return NAMES[d] ? d : null;
}
