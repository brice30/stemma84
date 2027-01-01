/**
 * L'arbre des captures : une famille entièrement inventée (noms, communes, actes).
 * `gedcom()` en donne la base, importée comme le ferait un utilisateur ; `complete()`
 * y ajoute par l'API ce qu'un GEDCOM ne porte pas : images, transcriptions,
 * recensements, recherches, conclusions, propositions de l'IA, comptes.
 * Tirage fixe : le même arbre à chaque fois.
 */
import { cadastre, census, draw, newspaper, portrait, postcard, register } from "./pictures.mjs";

let seed = 84;
const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const between = (a, b) => a + Math.floor(random() * (b - a + 1));
const pick = (list) => list[Math.floor(random() * list.length)];

const PLACES = {
  "Villeneuve-Exemple": ["84999", "Vaucluse", "Provence-Alpes-Côte d'Azur", 43.905, 5.2],
  "Saint-Fictif": ["84998", "Vaucluse", "Provence-Alpes-Côte d'Azur", 43.985, 5.41],
  Montfictif: ["84997", "Vaucluse", "Provence-Alpes-Côte d'Azur", 44.12, 5.17],
  Roquefeinte: ["84996", "Vaucluse", "Provence-Alpes-Côte d'Azur", 43.77, 5.36],
  "Bourg-Modèle": ["30999", "Gard", "Occitanie", 44.02, 4.42],
  "Port-Exemple": ["13999", "Bouches-du-Rhône", "Provence-Alpes-Côte d'Azur", 43.42, 5.05],
  "Val-Imaginaire": ["26999", "Drôme", "Auvergne-Rhône-Alpes", 44.55, 5.1],
};
const SURNAMES = "MARTIN MOREL FABRE ROUX GARNIER CHABERT VIDAL PONS REYNAUD BLANC AUBERT GIRAUD BONNET LEFÈVRE BARTHÉLEMY CLÉMENT ARNAUD JULLIEN MICHEL IMBERT SAUVAN ESTÈVE TAMISIER GUIGUE RICARD PASCAL BRUN CONSTANT DAUMAS FAUCHER GRANIER HUGUES ISNARD LAUGIER MEFFRE NICOLAS OLIVIER PAYAN QUEYRAS ROLLAND SEGUIN TRON".split(" ");
const MEN = "Joseph,Jean Baptiste,Antoine,François,Pierre,Étienne,Louis,Augustin,Honoré,Claude,Jean Joseph,Barthélemy,Casimir,Victor,Marius,Auguste,Émile,Paul".split(",");
const WOMEN = "Marie,Rose,Madeleine,Thérèse,Élisabeth,Catherine,Marguerite,Jeanne,Anne,Marie Rose,Victoire,Joséphine,Mélanie,Philomène,Louise,Eugénie,Delphine,Claire".split(",");
const JOBS = ["Laboureur", "Cultivateur", "Tisserand", "Maréchal-ferrant", "Berger", "Meunier", "Menuisier", "Tuilier", "Cordonnier", "Vigneron", "Maçon", "Tonnelier"];
const MONTHS = "JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split(" ");
const REPUBLICAN = "VEND BRUM FRIM NIVO PLUV VENT GERM FLOR PRAI MESS THER FRUC".split(" ");

/** Les ancêtres écrits à la main ; le reste est tiré. */
const KNOWN = {
  1: { given: "Claire", sex: "F", born: 1988 },
  2: { given: "Philippe", surname: "DUPONT", born: 1957, job: "Instituteur" },
  3: { given: "Isabelle", surname: "MARTIN", born: 1960, job: "Infirmière" },
  4: { given: "André", surname: "DUPONT", born: 1926, died: 2003, job: "Facteur" },
  5: { given: "Simone", surname: "GARNIER", born: 1930, died: 2011 },
  8: { given: "Marius", surname: "DUPONT", born: 1892, died: 1968, job: "Menuisier" },
  9: { given: "Louise", surname: "MOREL", born: 1897, died: 1979, job: "Couturière" },
  16: { given: "Joseph", surname: "DUPONT", born: 1862, died: 1934, job: "Menuisier" },
  17: { given: "Rose", surname: "FABRE", born: 1867, died: 1941, job: "Lingère" },
  32: { given: "Jean Baptiste", surname: "DUPONT", born: 1829, died: 1898, job: "Charpentier" },
  33: { given: "Madeleine", surname: "CHABERT", born: 1836, died: 1909 },
  64: { given: "Pierre", surname: "DUPONT", born: 1799, died: 1871, job: "Laboureur" },
  65: { given: "Anne", surname: "LEFÈVRE", born: 1804, died: 1866 },
};
/** 11 est la fille d'une sœur du père de 10 : un couple de cousins germains (implexe). */
const SAME_COUPLE = { 46: 40, 47: 41 };

const people = [];
const families = [];
const sources = [];
const bySosa = {};
const couple = {};
export const find = (sosa) => bySosa[sosa];

function person(p) {
  const x = { id: `I${people.length + 1}`, events: [], ...p };
  people.push(x);
  return x;
}
const day = (year) => ({ d: between(1, 28), m: between(0, 11), y: year });
function dateText({ d, m, y }) {
  if (y >= 1794 && y <= 1804) return `@#DFRENCH R@ ${between(1, 30)} ${pick(REPUBLICAN)} ${y - 1792}`;
  return `${d} ${MONTHS[m]} ${y}`;
}
function source(kind) {
  const s = { id: `S${sources.length + 1}`, kind, call: kind === "parish" ? `GG ${between(3, 28)}` : `4 E ${between(12, 96)}/${between(10, 180)}`, view: between(8, 240), number: between(3, 98), municipal: random() < 0.15 };
  sources.push(s);
  return s;
}
function event(owner, type, year, place, more = {}) {
  const odds = { BIRT: 0.8, DEAT: 0.62, MARR: 0.78, BAPM: 0.85 }[type] ?? 0;
  const found = more.source ?? random() < odds;
  const e = { type, date: dateText(day(year)), place, ...more, source: found ? source(type === "BAPM" ? "parish" : "civil") : null };
  owner.events.push(e);
  return e;
}
const generation = (sosa) => Math.floor(Math.log2(sosa));

function build() {
  let next = 0;
  const homes = Object.keys(PLACES);
  // Les ancêtres, sur neuf générations, avec des branches qui s'arrêtent.
  for (let sosa = 1; sosa < 512; sosa++) {
    if (SAME_COUPLE[sosa] || (sosa > 47 && SAME_COUPLE[sosa >> (generation(sosa) - 5)])) continue;
    const child = bySosa[sosa >> 1];
    const g = generation(sosa);
    if (sosa > 1 && !child) continue;
    const line = [64, 65, 128, 129].includes(sosa);
    if (g >= 6 && !line && random() < (g - 5) * 0.2) continue;
    const known = KNOWN[sosa] ?? {};
    const sex = known.sex ?? (sosa % 2 ? "F" : "M");
    const born = known.born ?? child.born - (sex === "M" ? between(26, 36) : between(21, 31));
    const surname = known.surname ?? (sex === "M" && sosa > 1 && child.surname && (child.sosa === 1 || child.surname) ? child.surname : SURNAMES[next++ % SURNAMES.length]);
    bySosa[sosa] = person({ sosa, sex, born, surname, given: known.given ?? pick(sex === "M" ? MEN : WOMEN), died: known.died ?? (born > 1940 ? null : born + between(48, 86)), job: known.job ?? (sex === "M" ? pick(JOBS) : null) });
    // Un enfant porte le nom de son père : la femme tirée ci-dessus donne le sien au sien.
    bySosa[sosa].home = g < 2 ? "Port-Exemple" : sosa % 2 === 0 && child?.home ? (g < 4 ? "Villeneuve-Exemple" : random() < 0.75 ? child.home : pick(homes)) : pick(homes);
  }
  bySosa[1].surname = "DUPONT";
  for (const [s, same] of Object.entries(SAME_COUPLE)) bySosa[s] = bySosa[same];
  bySosa[23].surname = bySosa[20].surname;
  // Les couples et leurs autres enfants.
  for (let sosa = 1; sosa < 256; sosa++) {
    const child = bySosa[sosa];
    if (!child) continue;
    if (SAME_COUPLE[sosa * 2]) {
      couple[sosa * 2] = couple[40];
      couple[40].children.push(child);
      continue;
    }
    const [father, mother] = [bySosa[sosa * 2], bySosa[sosa * 2 + 1]];
    if (!father && !mother) continue;
    const f = { id: `F${families.length + 1}`, father, mother, children: [child], events: [], year: child.born - between(1, 5) };
    families.push(f);
    couple[sosa * 2] = f;
    const g = generation(sosa);
    const extra = g === 0 ? 1 : sosa === 8 ? 4 : g < 6 ? between(1, 4) : between(0, 1);
    for (let i = 1; i <= extra; i++) {
      const born = child.born + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * between(2, 3);
      if (mother && (born - mother.born > 45 || born - mother.born < 18)) continue;
      if (born <= f.year) f.year = born - 1;
      const sex = random() < 0.5 ? "M" : "F";
      const sibling = person({ sex, born, surname: father?.surname ?? child.surname, given: pick(sex === "M" ? MEN : WOMEN), died: born > 1925 ? null : random() < 0.2 ? born + between(1, 6) : born + between(35, 84), home: child.home, job: sex === "M" && random() < 0.6 ? pick(JOBS) : null });
      f.children.push(sibling);
      const adult = !sibling.died || sibling.died - born > 30;
      if (g > 0 && g < 6 && adult && random() < 0.6) {
        const spouse = person({ sex: sex === "M" ? "F" : "M", born: born + between(-4, 4), surname: pick(SURNAMES), given: pick(sex === "M" ? WOMEN : MEN), home: child.home, died: born > 1915 ? null : born + between(45, 80), job: sex === "F" ? pick(JOBS) : null });
        const own = { id: `F${families.length + 1}`, father: sex === "M" ? sibling : spouse, mother: sex === "M" ? spouse : sibling, children: [], events: [], year: born + between(23, 27) };
        families.push(own);
        for (let k = 0, n = between(1, 3); k < n; k++) {
          const s = random() < 0.5 ? "M" : "F";
          const y = own.year + 1 + k * between(2, 3);
          own.children.push(person({ sex: s, born: y, surname: own.father.surname, given: pick(s === "M" ? MEN : WOMEN), died: y > 1930 ? null : y + between(40, 80), home: child.home }));
        }
      }
    }
    f.children.sort((a, b) => a.born - b.born);
  }
  // Des jumeaux chez Joseph et Rose.
  const twinDate = "14 SEP 1899";
  const twins = ["Augustin", "Augustine"].map((given, i) => person({ given, surname: "DUPONT", sex: i ? "F" : "M", born: 1899, died: i ? 1981 : 1918, home: "Villeneuve-Exemple", twin: twinDate }));
  const home = couple[16];
  home.year = 1889;
  home.children = [
    person({ given: "Émilie", surname: "DUPONT", sex: "F", born: 1890, died: 1962, home: "Villeneuve-Exemple" }),
    bySosa[8],
    person({ given: "Paul", surname: "DUPONT", sex: "M", born: 1895, died: 1970, home: "Villeneuve-Exemple", job: "Facteur" }),
    ...twins,
  ];
  for (const p of [bySosa[16], bySosa[8], bySosa[32]]) p.home = "Villeneuve-Exemple";
  bySosa[17].home = bySosa[33].home = "Saint-Fictif";

  for (const p of people) {
    const late = p.sosa && generation(p.sosa) >= 7;
    if (p.sosa === 16) event(p, "BIRT", 1862, p.home, { date: "11 MAR 1862", source: true });
    else if (p.sosa === 8) event(p, "BIRT", 1892, p.home, { date: "6 MAY 1892", source: true });
    else if (p.sosa === 64) event(p, "BIRT", 1799, p.home, { date: "@#DFRENCH R@ 13 FRIM 8", source: true });
    else if (p.twin) event(p, "BIRT", 1899, p.home, { date: p.twin, source: true });
    else if (p.born < 1793) event(p, "BAPM", p.born, p.home);
    else if (!(late && random() < 0.4)) event(p, "BIRT", p.born, p.home, random() < 0.08 ? { date: `ABT ${p.born}`, source: false } : {});
    for (const job of new Set([p.job])) if (job) event(p, "OCCU", p.born + 28, p.home, { label: job, date: `${p.born + 28}` });
    if (p.died) {
      if (p.sosa === 16) event(p, "DEAT", 1934, p.home, { date: "22 NOV 1934", source: true, age: "72 ans" });
      else if (p.twin || random() < 0.84) event(p, "DEAT", p.died, p.home, random() < 0.1 ? { date: `BEF ${p.died}`, source: false } : {});
    }
  }
  for (const f of families)
    if (f.father && f.mother) {
      if (f === couple[16]) event(f, "MARR", 1889, "Saint-Fictif", { date: "12 OCT 1889", source: true });
      else if (f === couple[8]) event(f, "MARR", 1919, "Villeneuve-Exemple", { date: "12 APR 1919", source: true });
      else event(f, "MARR", f.year, f.mother.home ?? f.father.home);
    }
}

export function gedcom() {
  build();
  const out = ["0 HEAD", "1 SOUR Heredis PC2026", "2 VERS 2026", "2 NAME Heredis PC", "1 GEDC", "2 VERS 5.5.1", "2 FORM LINEAGE-LINKED", "1 CHAR UTF-8", "1 PLAC", "2 FORM Town, Area code, County, Region, Country, Subdivision", "1 NOTE Arbre entièrement fictif, fabriqué pour les captures de la documentation."];
  const writeEvents = (list, ancestor) => {
    for (const e of list) {
      out.push(e.type === "OCCU" ? `1 OCCU ${e.label}` : `1 ${e.type}`, `2 DATE ${e.date}`);
      if (e.age) out.push(`2 AGE ${e.age}`);
      if (e.type !== "OCCU" && e.place) {
        const [code, dep, region, lat, lon] = PLACES[e.place];
        out.push(`2 PLAC ${e.place}, ${code}, ${dep}, ${region}, France,`, "3 MAP", `4 LATI N${lat}`, `4 LONG E${lon}`);
      }
      // Les actes d'ancêtres encore sans source deviennent des recherches à faire.
      if (!e.source && ancestor && e.type !== "OCCU") out.push("2 _FNA YES");
      if (e.source) out.push(`2 SOUR @${e.source.id}@`, "3 QUAY 3");
    }
  };
  for (const p of people) {
    out.push(`0 @${p.id}@ INDI`, `1 NAME ${p.given}/${p.surname}/`, `2 GIVN ${p.given}`, `2 SURN ${p.surname}`, `1 SEX ${p.sex}`);
    writeEvents(p.events, p.sosa > 1);
    for (const f of families) {
      if (f.father === p || f.mother === p) out.push(`1 FAMS @${f.id}@`);
      if (f.children.includes(p)) out.push(`1 FAMC @${f.id}@`);
    }
  }
  for (const f of families) {
    out.push(`0 @${f.id}@ FAM`);
    if (f.father) out.push(`1 HUSB @${f.father.id}@`);
    if (f.mother) out.push(`1 WIFE @${f.mother.id}@`);
    for (const c of f.children) out.push(`1 CHIL @${c.id}@`);
    writeEvents(f.events, Boolean(f.father?.sosa && f.mother?.sosa));
  }
  for (const s of sources)
    out.push(`0 @${s.id}@ SOUR`, `1 TITL Acte n° ${s.number}`, `1 REPO @${s.municipal ? "R2" : "R1"}@`, `2 CALN ${s.call}`, `1 WWW https://archives.example.org/registre/${encodeURIComponent(s.call.replace(/\W+/g, "-"))}/vue/${s.view}`, "1 _STEMMA", `2 KIND ${s.kind}`, `2 VIEW ${s.view}`, `2 NUMB ${s.number}`);
  out.push("0 @R1@ REPO", "1 NAME Archives départementales (exemple)", "0 @R2@ REPO", "1 NAME Archives municipales de Villeneuve-Exemple", "0 TRLR");
  return out.join("\n");
}

const BIRTH_TEXT = `L'an mil huit cent soixante-deux et le onze mars à neuf heures du matin, par devant nous maire et officier de l'état civil de la commune de Villeneuve-Exemple, est comparu Jean Baptiste Dupont, âgé de trente-deux ans, charpentier, domicilié en cette commune, lequel nous a présenté un enfant du sexe masculin, né ce jour à quatre heures du matin, de lui déclarant et de Madeleine Chabert son épouse, âgée de vingt-cinq ans, et auquel il a déclaré vouloir donner le prénom de Joseph. En présence de Pierre Dupont, laboureur, âgé de soixante-deux ans, et de Honoré Pons, tisserand. Et ont signé avec nous après lecture faite.`;
const MARRIAGE_TEXT = `L'an mil huit cent quatre-vingt-neuf et le douze octobre à dix heures du matin, par devant nous maire de la commune de Saint-Fictif, ont comparu Joseph Dupont, menuisier, âgé de vingt-sept ans, né à Villeneuve-Exemple, fils majeur de Jean Baptiste Dupont, charpentier, et de Madeleine Chabert ; et Rose Fabre, lingère, âgée de vingt-deux ans, née en cette commune. En présence de Honoré Pons, tisserand, âgé de cinquante-huit ans, ami de l'époux. Lesquels nous ont requis de procéder à la célébration du mariage projeté entre eux, dont les publications ont été faites sans opposition.`;
const OTHER_TEXT = `L'an mil huit cent soixante-deux et le treize mars à onze heures du matin, par devant nous maire et officier de l'état civil, est comparu Étienne Roux, âgé de trente ans, berger, lequel nous a présenté un enfant du sexe féminin, né la veille à dix heures du soir, de lui déclarant et de Rose Blanc son épouse, et auquel il a déclaré vouloir donner les prénoms de Marie Rose. Et a le déclarant signé avec nous après lecture faite.`;

/** `call(méthode, chemin, corps)` : l'API, connecté en propriétaire ; `propose` : la même avec un jeton d'IA. */
export async function complete(call, chrome, base) {
  const list = await call("GET", "/api/persons");
  const idOf = (given, surname, born) => list.find((p) => p.given === given && p.surname === surname && (!born || Number(String(p.birthYear).match(/\d{4}/)?.[0]) === born))?.id;
  const id = (sosa) => {
    const p = bySosa[sosa];
    const found = idOf(p.given, p.surname, p.events.some((e) => e.type === "BIRT" || e.type === "BAPM") ? p.born : 0);
    if (!found) throw new Error(`sosa ${sosa} introuvable`);
    return found;
  };
  const prefs = await call("GET", "/api/preferences");
  prefs.general.rootPersonId = id(1);
  await call("PUT", "/api/preferences", prefs);
  const [joseph, rose, marius, louise, jean, madeleine, pierre] = [16, 17, 8, 9, 32, 33, 64].map(id);
  const [emilie, paul, augustin, augustine] = [["Émilie", 1890], ["Paul", 1895], ["Augustin", 1899], ["Augustine", 1899]].map(([g, y]) => idOf(g, "DUPONT", y));
  const repositories = await call("GET", "/api/repositories");
  const [ad, am] = ["départementales", "municipales"].map((w) => repositories.find((r) => r.name.includes(w)));
  await call("PATCH", `/api/repositories/${ad.id}`, { kind: "AD", departmentCode: "84", website: "https://archives.example.org" });
  await call("PATCH", `/api/repositories/${am.id}`, { kind: "AM", departmentCode: "84" });

  // Les images : actes, recensements, article, portraits.
  const birth = { page: "71", number: 18, margin: "Naissance<br>Dupont<br>Joseph", text: BIRTH_TEXT, signed: ["Dupont", "Pons", "Roux maire"] };
  const faces = [
    [joseph, { sex: "M", hair: "#4a3626", skin: "#d9b594", coat: "#3a332e", beard: "full", hat: true }],
    [rose, { sex: "F", hair: "#3b2a1f", skin: "#e2c0a2", coat: "#2f3440", bun: true }],
    [marius, { sex: "M", hair: "#5a4028", skin: "#dcb896", coat: "#5b7190", beard: "short", kepi: true }],
    [louise, { sex: "F", hair: "#6a4a30", skin: "#e6c7aa", coat: "#6a5148" }],
    [jean, { sex: "M", hair: "#a39a8e", skin: "#d3ae8d", coat: "#2c2a2a", beard: "full" }],
    [madeleine, { sex: "F", hair: "#8d8479", skin: "#dcb99b", coat: "#26262b", bun: true }],
    [id(4), { sex: "M", hair: "#33261d", skin: "#e0bd9d", coat: "#4a5560" }],
    [id(5), { sex: "F", hair: "#4c3323", skin: "#e8cbb0", coat: "#5d7a72" }],
    [emilie, { sex: "F", hair: "#54392a", skin: "#e4c3a6", coat: "#55444f", bun: true }],
    [paul, { sex: "M", hair: "#3f2d20", skin: "#dab593", coat: "#33302f", beard: "short" }],
  ];
  const censusRows = (rows) => rows.map((r, i) => [i ? "" : "42", i ? "" : "57", ...r]);
  const rows1906 = [
    ["Dupont", "Joseph", 1862, "chef", "Menuisier"],
    ["Fabre", "Rose", 1867, "épouse", "Lingère"],
    ["Dupont", "Marius", 1892, "fils", "Apprenti menuisier"],
    ["Dupont", "Paul", 1895, "fils", ""],
    ["Dupont", "Augustin", 1899, "fils", ""],
    ["Dupont", "Augustine", 1899, "fille", ""],
    ["Chabert", "Madeleine", 1836, "mère", ""],
    ["Pons", "Victor", 1884, "ouvrier", "Menuisier"],
  ];
  const neighbours = [["43", "58", "Roux", "Étienne", 1832, "chef", "berger"], ["", "", "Blanc", "Rose", 1836, "épouse", ""], ["", "", "Roux", "Marie Rose", 1862, "fille", "couturière"], ["44", "59", "Vidal", "Casimir", 1858, "chef", "maréchal-ferrant"], ["", "", "Tron", "Philomène", 1863, "épouse", ""], ["", "", "Vidal", "Honoré", 1889, "fils", "maréchal-ferrant"], ["", "", "Vidal", "Delphine", 1893, "fille", ""]];
  const article = ["Samedi dernier, au milieu d'une nombreuse assistance, a été célébré à Villeneuve-Exemple le mariage de M. Marius Dupont, menuisier, ancien combattant, fils de M. Joseph Dupont, menuisier en notre ville, avec Mlle Louise Morel, couturière.", "Les témoins étaient, pour le marié, M. Paul Dupont, facteur, son frère, et pour la mariée M. Honoré Vidal, maréchal-ferrant.", "Après la cérémonie, un vin d'honneur a réuni les familles et les amis dans la grande salle du café de la Place, où la fanfare a donné ses meilleurs morceaux.", "Nous adressons aux jeunes époux nos meilleurs vœux de bonheur."];
  const drawn = await draw(chrome, [
    register([birth, { page: "", number: 19, margin: "Naissance<br>Roux<br>Marie Rose", text: OTHER_TEXT, signed: ["Roux", "Roux maire"] }]),
    register([{ page: "104", number: 9, margin: "Mariage<br>Dupont<br>et Fabre", text: MARRIAGE_TEXT, signed: ["Dupont", "Rose Fabre", "Pons"] }, { page: "", number: 10, margin: "Mariage<br>Vidal<br>et Tron", text: MARRIAGE_TEXT.replaceAll("Joseph Dupont, menuisier", "Casimir Vidal, maréchal-ferrant").replaceAll("Rose Fabre, lingère", "Philomène Tron").replace("Jean Baptiste Dupont, charpentier, et de Madeleine Chabert", "Claude Vidal et de Marie Roux"), signed: ["Vidal", "Ph. Tron"] }]),
    census("Villeneuve-Exemple", 1906, [...censusRows(rows1906), ...neighbours]),
    newspaper("Le Petit Exemple", "Mercredi 16 avril 1919", "VILLENEUVE-EXEMPLE<br>Mariage", [...article, "SAINT-FICTIF — <b>Foire.</b> La foire de printemps se tiendra le premier lundi de mai sur la place de la Mairie. Les marchands sont priés de se faire inscrire.", "<b>Objets trouvés.</b> Une montre d'homme, déposée à la mairie.", "MONTFICTIF — <b>Récoltes.</b> Les pluies de la semaine ont fait le plus grand bien aux jeunes blés, et les vignerons se montrent confiants.", ...article.slice(2), "ROQUEFEINTE — <b>Société de musique.</b> Répétition générale jeudi soir à huit heures précises, salle de l'école.", "<b>État civil.</b> Naissances : deux garçons, une fille. Publications de mariage : trois. Décès : néant."]),
    ...faces.map(([, f]) => portrait({ sex: "M", ...f })),
  ]);
  const [birthImage, marriageImage, censusImage, articleImage] = drawn.map((b) => b.toString("base64"));
  for (const [i, [who]] of faces.entries()) await call("PUT", `/api/persons/${who}/portrait`, { data: drawn[i + 4].toString("base64"), fileName: "portrait.jpg" });

  // Les actes de Joseph : transcription, image, témoins.
  const cited = async (person, type) => {
    const r = await call("GET", `/api/persons/${person}`);
    const e = [...r.events, ...r.unions.flatMap((u) => u.events)].find((x) => x.type === type);
    return { event: e.id, source: e.citations[0]?.sourceId };
  };
  const [born, wed] = [await cited(joseph, "BIRT"), await cited(joseph, "MARR")];
  await call("PATCH", `/api/sources/${born.source}`, { transcription: BIRTH_TEXT, callNumber: "4 E 72/118", view: "71", recordNumber: "18", url: "https://archives.example.org/registre/4E72-118/vue/71" });
  await call("PATCH", `/api/sources/${wed.source}`, { transcription: MARRIAGE_TEXT, callNumber: "4 E 51/86", view: "104", recordNumber: "9" });
  await call("POST", `/api/sources/${born.source}/images`, { data: birthImage, fileName: "naissance.jpg", view: "71" });
  await call("POST", `/api/sources/${wed.source}/images`, { data: marriageImage, fileName: "mariage.jpg", view: "104" });
  const honore = (await call("POST", "/api/persons", { given: "Honoré", surname: "Pons", sex: "M" })).id;
  await call("POST", "/api/events", { personId: honore, type: "BIRT", date: "vers 1831", placeName: "Villeneuve-Exemple" });
  await call("POST", "/api/events", { personId: honore, type: "OCCU", label: "Tisserand" });
  await call("POST", "/api/participants", { eventId: born.event, personId: pierre, role: "witness", note: "Grand-père de l'enfant" });
  await call("POST", "/api/participants", { eventId: born.event, personId: jean, role: "declarant" });
  await call("POST", "/api/participants", { eventId: born.event, personId: honore, role: "witness" });
  await call("POST", "/api/participants", { eventId: wed.event, personId: honore, role: "witness", note: "Ami de l'époux" });
  for (const child of [marius, paul, augustin]) await call("POST", "/api/participants", { eventId: (await cited(child, "BIRT")).event, personId: honore, role: "witness" });
  // D'autres actes de naissance ont aussi leur page, chacune la sienne.
  const pages = [];
  for (const sosa of [8, 9, 17, 18, 19, 20, 22, 32, 33, 34, 36, 38, 40, 44]) {
    const p = bySosa[sosa];
    const act = await cited(id(sosa), "BIRT").catch(() => null);
    if (!act?.source) continue;
    const text = `L'an mil huit cent ${p.born - 1800} et le ${between(2, 28)} du présent mois, par devant nous maire et officier de l'état civil de la commune de ${p.home}, est comparu ${bySosa[sosa * 2]?.given ?? "le père"} ${p.surname}, âgé de ${between(25, 40)} ans, ${pick(JOBS).toLowerCase()}, lequel nous a présenté un enfant du sexe ${p.sex === "M" ? "masculin" : "féminin"}, né la veille, et auquel il a déclaré vouloir donner le prénom de ${p.given}. En présence de ${pick(MEN)} ${pick(SURNAMES)} et de ${pick(MEN)} ${pick(SURNAMES)}, qui ont signé avec nous après lecture faite.`;
    const number = between(4, 60);
    pages.push({ source: act.source, drawing: register([{ page: String(between(10, 180)), number, margin: `Naissance<br>${p.surname}<br>${p.given}`, text, signed: [p.surname, pick(SURNAMES)] }, { page: "", number: number + 1, margin: "Naissance", text: OTHER_TEXT.replace("Étienne Roux", `${pick(MEN)} ${pick(SURNAMES)}`), signed: [pick(SURNAMES)] }]) });
  }
  const scans = await draw(chrome, pages.map((p) => p.drawing));
  for (const [i, p] of pages.entries()) await call("POST", `/api/sources/${p.source}/images`, { data: scans[i].toString("base64"), fileName: "acte.jpg", view: String(between(10, 180)) });

  // Notes, service militaire, presse, jumeaux, conclusion.
  await call("POST", "/api/notes", { personId: joseph, title: "Vie de Joseph", text: "Joseph reprend l'atelier de son père **rue de la Fontaine** vers 1890.\n\n- Il fait les portes de l'école en 1897.\n- Il forme son fils Marius, puis Victor Pons.\n\nD'après les souvenirs de sa petite-fille : « il sifflait toute la journée »." });
  await call("POST", "/api/notes", { personId: marius, title: "Service militaire", text: "**Classe** : 1912\n**Numéro matricule** : 1184\n**Bureau de recrutement** : Avignon\n**Degré d'instruction** : 3\n**Détail des services** :\nIncorporé au 000e régiment d'infanterie le 10 octobre 1913.\nCaporal le 3 juin 1915. Démobilisé le 28 mars 1919.\n**Campagnes** :\nContre l'Allemagne du 2 août 1914 au 27 mars 1919.\n**Blessures** :\nBlessé au bras gauche le 12 mai 1916.\n**Décorations** :\nCroix de guerre, étoile de bronze." });
  await call("POST", "/api/notes", { personId: marius, title: "Description physique", text: "**Cheveux** : châtains\n**Yeux** : marron clair\n**Nez** : rectiligne\n**Visage** : ovale\n**Taille** : 1 m 68" });
  const press = await call("POST", "/api/citations", { personId: marius, newSource: { title: "Mariage Dupont - Morel", kind: "press", document: "Le Petit Exemple", documentDate: "16/04/1919", page: "2", pressColumn: "1", articleGenre: "marriage", transcription: article.join("\n\n"), url: "https://presse.example.org/petit-exemple/1919-04-16/2" } });
  await call("POST", `/api/sources/${press.sourceId}/images`, { data: articleImage, fileName: "article.jpg" });
  if (augustin && augustine) await call("POST", "/api/related/births", { members: [augustin, augustine], status: "confirmed" });
  await call("POST", "/api/conclusions", {
    personId: pierre,
    question: "Qui est le père de Pierre Dupont ?",
    topic: "father",
    certainty: "probable",
    evidence: [
      { side: "for", text: "L'acte de naissance du 13 frimaire an VIII nomme le père, laboureur au quartier des Aires.", sourceId: (await cited(pierre, "BIRT")).source },
      { side: "for", text: "Le même homme est témoin au mariage de sa fille en 1826, et Pierre signe à ses côtés." },
      { side: "against", text: "Un homonyme, tisserand, vit au même moment dans la commune voisine." },
    ],
    conclusion: "Le métier et le quartier concordent dans trois actes sur quatre. L'homonyme est écarté : il meurt célibataire en 1803.",
  });

  // Le contrat de mariage de Joseph et Rose, détaillé.
  const deed = (await call("POST", "/api/citations", { familyId: (await call("GET", `/api/persons/${joseph}`)).unions[0].familyId, newSource: { title: "Contrat de mariage Dupont - Fabre", kind: "notarial", repositoryId: ad.id, callNumber: "3 E 45/218", view: "112", documentDate: "2 octobre 1889" } })).sourceId;
  await call("POST", `/api/deeds/${deed}`, {
    type: "marriage_contract",
    notary: "Me Modèle",
    notaryPlace: "Villeneuve-Exemple",
    registered: "Villeneuve-Exemple, 9 octobre 1889",
    notes: "Les époux choisissent la communauté réduite aux acquêts.",
    people: [
      { name: "Joseph Dupont", personId: joseph, role: "spouse", relation: "menuisier" },
      { name: "Rose Fabre", personId: rose, role: "spouse", relation: "lingère" },
      { name: "Marguerite Roux", role: "donor", relation: "tante de la future épouse" },
      { name: "Honoré Pons", personId: honore, role: "witness", relation: "voisin" },
    ],
    assets: [
      { kind: "tools", description: "Établi et outils de menuisier", amount: "450 francs", party: "le futur époux" },
      { kind: "furniture", description: "Trousseau, une armoire en noyer", amount: "320 francs", party: "la future épouse" },
      { kind: "money", description: "Donation de sa tante", amount: "600 francs", party: "la future épouse" },
    ],
  });

  // Les recensements : 1901 déjà saisi, puis 1906 par la page de saisie.
  const enter = async (body) => {
    const preview = await call("POST", "/api/census/preview", body);
    return call("POST", "/api/census", { ...body, fingerprint: preview.fingerprint });
  };
  const member = (personId, given, surname, sex, birthYear, relation, occupation) => ({ personId, given, surname, sex, birthYear, relation, occupation });
  const place = { placeName: "Villeneuve-Exemple", placeDetail: "rue de la Fontaine" };
  await enter({ date: "1901", place, source: { new: { repositoryId: ad.id, callNumber: "6 M 412", view: "23", kind: "census", title: "Recensement 1901" } }, members: [member(joseph, "Joseph", "Dupont", "M", 1862, "chef", "Menuisier"), member(rose, "Rose", "Fabre", "F", 1867, "épouse", "Lingère"), member(emilie, "Émilie", "Dupont", "F", 1890, "fille", ""), member(marius, "Marius", "Dupont", "M", 1892, "fils", ""), member(paul, "Paul", "Dupont", "M", 1895, "fils", ""), member(augustin, "Augustin", "Dupont", "M", 1899, "fils", ""), member(augustine, "Augustine", "Dupont", "F", 1899, "fille", ""), member(null, "Jules", "Meffre", "M", 1880, "domestique", "Ouvrier menuisier")] });
  const second = await call("POST", "/api/sources", { title: "Recensement 1906", kind: "census", repositoryId: ad.id, callNumber: "6 M 418", view: "31", documentDate: "1906" });
  await call("POST", `/api/sources/${second.id}/images`, { data: censusImage, fileName: "recensement.jpg", view: "31" });

  // Le suivi : recherches, corrections, journal.
  await call("POST", "/api/research/generate", {});
  const tasks = await call("GET", "/api/research");
  const states = ["in_progress", "todo", "todo", "in_progress", "found", "todo", "not_found", "todo", "found"];
  for (const [i, t] of tasks.entries()) {
    await call("PATCH", `/api/research/${t.id}`, { status: states[i % states.length], priority: 1 + (i % 5), repositoryId: i % 6 ? ad.id : am.id, register: `4 E ${12 + (i % 60)}/${40 + (i % 90)}`, estimatedView: String(15 + ((i * 7) % 160)), ...(i % 4 === 0 ? { notes: i % 8 ? "Voir aussi les tables décennales." : "Commencer par le mariage des parents." } : {}) });
  }
  for (const [personId, problem, proposedFix, status] of [
    [id(18), "Âge au mariage incompatible avec la naissance trouvée.", "Vérifier s'il s'agit d'un frère aîné du même prénom.", "todo"],
    [madeleine, "Nom écrit CHABERT ou CHABAUD selon les actes.", "Relire la signature de 1862.", "in_progress"],
    [id(20), "Décès noté à Montfictif, sans acte.", "Chercher dans les successions.", "todo"],
    [louise, "Lieu de naissance à confirmer.", "Acte de mariage de 1919.", "found"],
    [louise, "Heure de naissance : 18:00 au lieu de 06:00.", "Corriger d'après l'acte.", "todo"],
    [id(18), "Lieu de baptême : Montfictif ou Roquefeinte ?", "Relire la mention marginale.", "todo"],
  ]) await call("POST", "/api/corrections", { personId, problem, proposedFix, status, reference: "4 E 51/86" });
  for (const [commune, acts, yearFrom, yearTo, result, searchedFor, reg, searchedOn] of [
    ["Villeneuve-Exemple", ["birth"], 1823, 1832, "found", "Naissance de Jean Baptiste Dupont", "4 E 72/98", "2026-12-12"],
    ["Villeneuve-Exemple", ["tables"], 1793, 1842, "found", "Tous les Dupont", "4 E 72/3", "2026-12-12"],
    ["Saint-Fictif", ["marriage", "death"], 1860, 1872, "partial", "Famille Fabre", "4 E 51/60", "2026-12-14"],
    ["Montfictif", ["birth"], 1790, 1802, "nothing", "Homonyme de Pierre Dupont", "4 E 38/12", "2026-12-19"],
    ["Roquefeinte", ["notary"], 1812, 1820, "nothing", "Contrat de mariage Morel", "3 E 22/140", "2026-12-20"],
  ]) await call("POST", "/api/search-log", { commune, acts, yearFrom, yearTo, result, searchedFor, register: reg, searchedOn, departmentCode: "84" });

  // Claude, branché avec un jeton : des propositions qui attendent.
  const { token } = await call("POST", "/api/tokens", { name: "Claude", scope: "propose" });
  // Deux corrections qu'il a closes lui-même.
  const fixes = await call("GET", "/api/corrections");
  const closing = [["Heure de naissance", "found", "Fiche à 06:00, conforme à l'acte 4 E 51/86."], ["Lieu de baptême", "not_found", "La mention marginale dit bien Montfictif, la fiche était juste."]];
  const closed = await fetch(`${base}/api/corrections/close`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ corrections: closing.map(([start, status, note]) => ({ id: fixes.find((c) => c.problem.startsWith(start)).id, status, note })) }) });
  if (!closed.ok) throw new Error(`corrections closes : ${await closed.text()}`);
  // Le journal de ses recherches ; la première n'est plus à jour, l'arbre a changé depuis.
  const logged = async (body) => {
    const r = await fetch(`${base}/api/ai-searches`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(`recherche : ${r.status} ${await r.text()}`);
  };
  await logged({ personId: pierre, lookedFor: "Baptême de Pierre Dupont", searchedIn: "Montfictif, baptêmes 1755 à 1765", terms: "DUPONT, DUPOND, DUPON", result: "nothing", summary: "Les années 1758 et 1759 manquent." });
  await call("POST", "/api/events", { personId: pierre, type: "RESI", date: "1788", placeName: "Roquefeinte" });
  await logged({ personId: pierre, lookedFor: "Baptême de Pierre Dupont", searchedIn: "Roquefeinte, baptêmes 1750 à 1770", terms: "DUPONT, DUPOND", result: "partial", summary: "Lu jusqu'en 1761 ; à reprendre vue 84.", whyAgain: "Il habitait Roquefeinte en 1788." });
  await logged({ personId: honore, lookedFor: "Naissance d'Honoré Pons, vers 1831", searchedIn: "Villeneuve-Exemple, tables décennales 1823 à 1842", terms: "PONS, PONT", result: "found", summary: "PONS Honoré, 14 mai 1831, acte n° 22." });
  const propose = async (body) => {
    const r = await fetch(`${base}/api/proposals`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(`proposition : ${r.status} ${await r.text()}`);
    return r.json();
  };
  await propose({ operation: "create_event", method: "POST", path: "/api/events", sourceId: wed.source, body: { personId: honore, type: "RESI", date: "12/10/1889", placeName: "Villeneuve-Exemple" }, summary: "Honoré Pons habite Villeneuve-Exemple en 1889", reason: "L'acte de mariage de Joseph Dupont le dit tisserand, âgé de cinquante-huit ans." });
  await propose({ operation: "update_event", method: "PATCH", path: `/api/events/${born.event}`, sourceId: born.source, body: { time: "04:00" }, summary: "Heure de naissance de Joseph Dupont : 4 h du matin", reason: "Lu dans l'acte : « né ce jour à quatre heures du matin »." });
  await propose({ operation: "create_research", method: "POST", path: "/api/research", body: { personId: honore, eventType: "BIRT", expectedDate: "vers 1831", whereToSearch: "Villeneuve-Exemple", priority: 2 }, summary: "Chercher la naissance de Honoré Pons, vers 1831", reason: "Témoin dans cinq actes de la famille : un parent ou un voisin proche.", doubt: "L'âge n'est donné que dans un seul acte." });
  const household = await propose({ operation: "enter_census", method: "POST", path: "/api/census", sourceId: second.id, body: { date: "1906", placeId: (await call("GET", "/api/places")).find((p) => p.name === "Villeneuve-Exemple").id, placeDetail: "rue de la Fontaine", sourceId: second.id, members: rows1906.map(([surname, given, birthYear, relation, occupation], i) => ({ surname, given, birthYear, relation, occupation, sex: [1, 5, 6].includes(i) ? "F" : "M", personId: [joseph, rose, marius, paul, augustin, augustine, madeleine][i] ?? null, ...(given === "Augustin" ? { doubt: "Augustin ou Augustine ? Deux prénoms proches." } : {}) })) }, summary: "Le foyer de Joseph Dupont en 1906, rue de la Fontaine", reason: "Ménage n° 57 de la page : huit personnes, dont la mère de Joseph.", doubt: "Le prénom de l'ouvrier est peu lisible." });

  // Ce que l'on garde d'un lieu : son cadastre et une carte postale.
  const [plan, card] = (await draw(chrome, [cadastre("Villeneuve-Exemple", 1832), postcard("VILLENEUVE-EXEMPLE — La Place et l'Église")])).map((b) => b.toString("base64"));
  const village = (await call("GET", "/api/places")).find((p) => p.name === "Villeneuve-Exemple").id;
  await call("POST", `/api/places/${village}/images`, { data: plan, fileName: "cadastre_1832_section_B.jpg", kind: "Cadastre", title: "Section B, dite du Village", date: "1832", provenance: "Archives départementales, 3 P 1207", placeDetail: "rue de la Fontaine" });
  await call("POST", `/api/places/${village}/images`, { data: card, fileName: "carte-postale_place.jpg", kind: "Carte postale", title: "La Place et l'Église", date: "vers 1908", provenance: "Collection familiale" });

  // La famille et le partage ; un second arbre.
  await call("POST", "/api/accounts", { username: "tante.isabelle", displayName: "Tante Isabelle", role: "editor", branch: { personId: id(3), kind: "ancestors" } }).catch(() => call("POST", "/api/accounts", { username: "tante.isabelle", displayName: "Tante Isabelle", role: "editor" }));
  await call("POST", "/api/accounts", { username: "cousin.paul", displayName: "Cousin Paul", role: "reader" });
  const shared = await call("POST", "/api/accounts/links", { label: "Cousinade 2027", days: 90, contributes: true });
  // Deux cousins écrivent depuis le lien.
  const headers = { "content-type": "application/json" };
  const visit = await fetch(`${base}/api/auth/link`, { method: "POST", headers, body: JSON.stringify({ token: shared.token }) });
  const visitor = { ...headers, cookie: visit.headers.getSetCookie()[0].split(";")[0], "x-csrf-token": (await visit.json()).csrfToken };
  for (const m of [
    { personId: joseph, topic: "add", message: "Ma grand-mère disait que Joseph avait fait la porte de la chapelle Saint-Fictif.\nSon nom serait gravé derrière.", sender: "Hélène Modèle", contact: "helene@example.org" },
    { personId: marius, topic: "document", message: "J'ai une photo de Marius devant l'atelier, vers 1930.", sender: "Paul Exemple" },
  ]) {
    const sent = await fetch(`${base}/api/contributions`, { method: "POST", headers: visitor, body: JSON.stringify(m) });
    if (!sent.ok) throw new Error(`message : ${await sent.text()}`);
  }
  await call("POST", "/api/trees", { name: "Famille Martin (exemple)" });
  await call("POST", "/api/backups", {});
  return { joseph, rose, marius, pierre, jean, root: id(1), eight: id(8), birthSource: born.source, marriageSource: wed.source, censusSource: second.id, pressSource: press.sourceId, deedSource: deed, household: household.id };
}
