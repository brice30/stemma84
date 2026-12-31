/**
 * Les phrases du récit de famille, en français et en anglais.
 *
 * Le récit est au présent. Entre crochets, la forme au masculin, au féminin, et
 * quand le sexe n'est pas connu ; entre accolades, ce qui est rempli par story.ts.
 */
import { longDate, parseGedcomDate } from "@stemma84/core";

export type StoryLanguage = "fr" | "en";
/** Un morceau de texte : du texte, une personne, le numéro d'une source, ou la marque « sans source ». */
export type Run = string | { person: string; text: string; number?: string } | { source: number } | { unsourced: true };

const FR = {
  birth: "{name} naît{when}{where}{parents}",
  baptismOnly: "{name} est [baptisé|baptisée|baptisé(e)]{when}{where}{parents}",
  birthEstimated: "{name} serait [né|née|né(e)]{when}, d'après l'âge de {age} donné par un acte{date}",
  birthParents: "[Il|Elle|Cette personne] est {parents}",
  birthUnknown: "On ne connaît ni la date ni le lieu de naissance de {name}{parents}",
  baptism: "[Il|Elle|Cette personne] est [baptisé|baptisée|baptisée]{when}{where}",
  otherInfo: "Une autre information situe cet événement{when}{where}",
  parentsAges: "À sa naissance, son père a {father} et sa mère {mother}",
  fatherAge: "À sa naissance, son père a {father}",
  motherAge: "À sa naissance, sa mère a {mother}",
  siblings: "[Il|Elle|Cette personne] fait partie d'une fratrie de {n} enfants connus",
  siblingRank: "[Il|Elle|Cette personne] est [le|la|le] {rank} d'une fratrie de {n} enfants connus",
  fatherDies: "[Il|Elle|Cette personne] a {age} quand meurt son père{when}",
  motherDies: "[Il|Elle|Cette personne] a {age} quand meurt sa mère{when}",
  occupations: "[Il|Elle|Cette personne] est {list}",
  homes: "On [le|la|la] trouve {list}",
  named: "L'acte nomme aussi {list}",
  namedText: "L'acte cite encore {list}",
  bornWith: "[Il|Elle|Cette personne] naît en même temps que {list}",
  // Recensements : le foyer.
  census: "Le recensement [le|la|la] montre{when}{where}{self} avec {list}",
  censusTold: "Le recensement [le|la|la] montre{when}{where}, dans le foyer présenté avec {person}",
  censusSelf: " ([dit|dite|dit(e)] « {relation} »)",
  censusHidden: "D'autres personnes de ce foyer ne sont pas présentées ici",
  censusHead: "chef de ménage",
  // Presse.
  press: "La presse [le|la|la] cite{when} : {what}",
  pressPage: "page {page}",
  press_birth: "avis de naissance", press_marriage: "avis de mariage", press_death: "avis de décès", press_obituary: "nécrologie", press_news: "fait divers",
  press_legal: "annonce légale", press_military: "rubrique militaire", press_honour: "distinction", press_other: "article",
  // Actes notariés et successions.
  deed: "[Il|Elle|Cette personne] figure{when} dans {deed}{role}{notary}",
  deedAs: ", comme {list}",
  deedShare: "part : {share}",
  deedNotary: " (notaire : {notary})",
  deedTold: "Cet acte est détaillé avec {person}",
  deedAssets: "Biens et dettes que l'acte énumère : {list}",
  deedMore: "et {n} autres",
  deedDebt: "dette",
  deedTotal: "Total : {total}",
  deedTotalNet: "Total, dettes déduites : {total}",
  deed_marriage_contract: "un contrat de mariage", deed_will: "un testament", deed_donation: "une donation", deed_inventory: "un inventaire après décès", deed_division: "un partage",
  deed_succession: "une déclaration de succession", deed_sale: "une vente", deed_lease: "un bail", deed_loan: "une obligation ou une rente", deed_receipt: "une quittance",
  deed_guardianship: "un acte de tutelle", deed_other: "un acte notarié",
  role_deceased: "[défunt|défunte|défunt(e)]", role_testator: "[testateur|testatrice|auteur du testament]", role_spouse: "[conjoint|conjointe|conjoint(e)]", role_heir: "[héritier|héritière|héritier(e)]",
  role_legatee: "légataire", role_donor: "[donateur|donatrice|auteur de la donation]", role_donee: "donataire", role_seller: "[vendeur|vendeuse|partie qui vend]", role_buyer: "[acheteur|acheteuse|partie qui achète]",
  role_lessor: "[bailleur|bailleresse|partie qui loue]", role_lessee: "[preneur|preneuse|partie qui prend à bail]", role_debtor: "[débiteur|débitrice|partie qui doit]", role_creditor: "[créancier|créancière|partie à qui l'on doit]",
  role_ward: "[mineur|mineure|mineur(e)]", role_guardian: "[tuteur|tutrice|chargé(e) de la tutelle]", role_witness: "témoin",
  asset_house: "maison", asset_land: "terre", asset_furniture: "meubles", asset_livestock: "bétail", asset_tools: "outils", asset_money: "argent", asset_credit: "créance", asset_debt: "dette", asset_other: "autre bien",
  marries: "[Il|Elle|Cette personne] épouse {partner}{parents}{when}{where}",
  partner: "[Il|Elle|Cette personne] forme un couple avec {partner}{parents}",
  marriesHidden: "[Il|Elle|Cette personne] forme un couple avec une personne qui n'est pas présentée ici",
  partnerUnknown: "On connaît [à cet homme|à cette femme|à cette personne] une union dont l'autre conjoint n'est pas identifié",
  told: "Leur union et leurs enfants sont racontés avec {partner}",
  ages: "[Il|Elle|Cette personne] a alors {own}, et {partner} {other}",
  ownAge: "[Il|Elle|Cette personne] a alors {own}",
  spouseLife: "{name} est [né|née|né(e)]{when}{where}",
  spouseDeath: "{name} meurt{when}{where}",
  child: "Un enfant connu naît de cette union :",
  children: "{n} enfants connus naissent de cette union :",
  someChildren: "De cette union naissent notamment :",
  childDied: ", [mort|morte|mort(e)] à {age}",
  widowed: "[Il|Elle|Cette personne] perd {partner}{when}, à {age}",
  death: "{name} meurt{when}{where}{age}",
  burial: "[Il|Elle|Cette personne] est [inhumé|inhumée|inhumée]{when}{where}",
  cremation: "Son corps est incinéré{when}{where}",
  france: "[Il est déclaré mort|Elle est déclarée morte|Cette personne est déclarée morte] pour la France",
  // Autres événements de la vie d'une personne, puis d'un couple.
  EMIG: "[Il|Elle|Cette personne] émigre{when}{where}",
  IMMI: "[Il|Elle|Cette personne] arrive{when}{where}",
  RESI: "Ils demeurent{where}{when}",
  NATU: "[Il|Elle|Cette personne] est [naturalisé|naturalisée|naturalisée]{when}{where}",
  FCOM: "[Il|Elle|Cette personne] fait sa première communion{when}{where}",
  CONF: "[Il|Elle|Cette personne] reçoit la confirmation{when}{where}",
  ORDN: "[Il|Elle|Cette personne] est [ordonné|ordonnée|ordonnée]{when}{where}",
  EDUC: "[Il|Elle|Cette personne] fait des études{when}{where}",
  GRAD: "[Il|Elle|Cette personne] obtient un diplôme{when}{where}",
  RETI: "[Il|Elle|Cette personne] prend sa retraite{when}{where}",
  MILI: "[Il|Elle|Cette personne] est sous les drapeaux{when}{where}",
  WILL: "[Il|Elle|Cette personne] fait son testament{when}{where}",
  PROB: "Sa succession est réglée{when}{where}",
  ADOP: "[Il|Elle|Cette personne] est [adopté|adoptée|adoptée]{when}{where}",
  ENGA: "Ils se fiancent{when}{where}",
  MARB: "Les bans sont publiés{when}{where}",
  MARC: "Un contrat de mariage est passé{when}{where}",
  MARL: "Une licence de mariage est accordée{when}{where}",
  DIV: "Ils divorcent{when}{where}",
  DIVF: "Une demande de divorce est déposée{when}{where}",
  ANUL: "Leur mariage est annulé{when}{where}",
  other: "À noter{when}{where} : {label}",
  otherEvent: "un événement sans description",
  // Titres et textes de présentation.
  link_probable: "filiation probable",
  link_possible: "filiation seulement possible",
  link_open: "filiation non établie",
  question: "Question : ",
  evidenceFor: "Ce qui va dans ce sens : ",
  evidenceAgainst: "Ce qui s'y oppose : ",
  certainty_certain: "Conclusion certaine. ",
  certainty_probable: "Conclusion probable, mais non certaine. ",
  certainty_possible: "Conclusion seulement possible, à confirmer. ",
  certainty_open: "Question non tranchée. ",
  methodCertainty: "Dans les cas discutés, le texte dit si la conclusion est certaine, probable ou seulement possible ; un fait sans cette mention n'a pas fait l'objet d'une telle discussion.",
  titleAncestors: "Les ancêtres de {name}",
  titleDescendants: "Les descendants de {name}",
  titleSiblings: "La famille de {name}",
  titlePerson: "La vie de {name}",
  titleHidden: "Histoire familiale",
  methodSiblings: "Les parents portent les numéros I et II. La fratrie est numérotée de l'aîné au plus jeune, d'après les naissances connues : 2.1 est le premier enfant connu de 2.",
  introOne: "Ce récit présente une personne",
  intro: "Ce récit présente {n} personnes, sur {g} générations{years}",
  introYears: ", de {from} à {to}",
  introNames: "Les noms qu'on y rencontre le plus sont {list}",
  introPlaces: "La famille a surtout vécu {list}",
  introJobs: "Les métiers les plus fréquents sont {list}",
  methodSources: "Chaque chiffre en exposant renvoie à la liste des sources, à la fin.",
  methodUnsourced: "Le signe ° suit une information qui n'a pas encore de source dans l'arbre : elle reste à vérifier.",
  methodSosa: "Les numéros sont ceux de la numérotation Sosa : le père d'une personne porte le double de son numéro, la mère le double plus un.",
  methodAboville: "Les numéros sont ceux de la numérotation d'Aboville : 1.2 est le deuxième enfant connu de 1, et 1.2.1 le premier enfant de 1.2.",
  methodHistory: "Les repères historiques situent chaque vie dans son époque ; ils ne disent pas ce que la personne a vécu elle-même.",
  historyAround: "Dans ces années-là, avec son âge : ",
  methodHidden: "Les personnes tenues pour vivantes, et ce qui est marqué privé, ne sont pas présentés.",
  methodTruncated: "Le récit s'arrête aux {n} premières personnes : choisissez moins de générations pour le raccourcir.",
  same: "Voir n° {number} : cette personne apparaît par plusieurs chemins.",
  chapterSiblings: "La fratrie",
  chapterNephews: "Leurs enfants",
  chapterPerson: "Sa vie",
  chapterStart: "Le point de départ",
  up1: "Les parents",
  up2: "Les grands-parents",
  up3: "Les arrière-grands-parents",
  down1: "Les enfants",
  down2: "Les petits-enfants",
  down3: "Les arrière-petits-enfants",
  generation: "{n}e génération",
  // Questions ouvertes.
  askBirth: "Sa naissance : quand et où ?",
  askBirthAct: "Son acte de naissance ou de baptême est à trouver.",
  askParents: "Qui sont ses parents ?",
  askMarriage: "Son mariage avec {name} : quand et où ?",
  askDeath: "Son décès : quand et où ?",
  askDeathAct: "Son acte de décès est à trouver.",
  askResearch: "Recherche prévue : {what}",
  noteView: "vue {view}",
  and: "et",
  then: "puis",
  source: "source",
  witness: "témoin", godfather: "parrain", godmother: "marraine", declarant: "déclarant", officiant: "officiant",
};
export type PhraseKey = keyof typeof FR;

const EN: Record<PhraseKey, string> = {
  birth: "{name} is born{when}{where}{parents}",
  baptismOnly: "{name} is baptised{when}{where}{parents}",
  birthEstimated: "{name} would have been born{when}, going by the age of {age} given in a record{date}",
  birthParents: "[He|She|This person] is the {parents}",
  birthUnknown: "Neither the date nor the place of birth of {name} is known{parents}",
  baptism: "[He|She|This person] is baptised{when}{where}",
  otherInfo: "Another piece of information places this event{when}{where}",
  parentsAges: "At this birth, the father is {father} old and the mother {mother}",
  fatherAge: "At this birth, the father is {father} old",
  motherAge: "At this birth, the mother is {mother} old",
  siblings: "[He|She|This person] is one of {n} known children",
  siblingRank: "[He|She|This person] is the {rank} of {n} known children",
  fatherDies: "[He|She|This person] is {age} old when the father dies{when}",
  motherDies: "[He|She|This person] is {age} old when the mother dies{when}",
  occupations: "[His|Her|This person's] occupations: {list}",
  homes: "[He|She|This person] is found {list}",
  named: "The record also names {list}",
  namedText: "The record further mentions {list}",
  bornWith: "[He|She|This person] is born together with {list}",
  census: "The census shows [him|her|this person]{when}{where}{self} with {list}",
  censusTold: "The census shows [him|her|this person]{when}{where}, in the household presented with {person}",
  censusSelf: " (described as “{relation}”)",
  censusHidden: "Other people of this household are not presented here",
  censusHead: "head of household",
  press: "The press mentions [him|her|this person]{when}: {what}",
  pressPage: "page {page}",
  press_birth: "birth notice", press_marriage: "marriage notice", press_death: "death notice", press_obituary: "obituary", press_news: "news item",
  press_legal: "legal notice", press_military: "military news", press_honour: "honour", press_other: "article",
  deed: "[He|She|This person] appears{when} in {deed}{role}{notary}",
  deedAs: ", as {list}",
  deedShare: "share: {share}",
  deedNotary: " (notary: {notary})",
  deedTold: "This deed is detailed with {person}",
  deedAssets: "Property and debts listed in the deed: {list}",
  deedMore: "and {n} more",
  deedDebt: "debt",
  deedTotal: "Total: {total}",
  deedTotalNet: "Total, less debts: {total}",
  deed_marriage_contract: "a marriage contract", deed_will: "a will", deed_donation: "a deed of gift", deed_inventory: "a probate inventory", deed_division: "a division of estate",
  deed_succession: "an estate declaration", deed_sale: "a sale", deed_lease: "a lease", deed_loan: "a loan or annuity", deed_receipt: "a receipt",
  deed_guardianship: "a guardianship deed", deed_other: "a notarial deed",
  role_deceased: "the deceased", role_testator: "testator", role_spouse: "spouse", role_heir: "heir", role_legatee: "legatee", role_donor: "donor", role_donee: "donee", role_seller: "seller", role_buyer: "buyer",
  role_lessor: "lessor", role_lessee: "lessee", role_debtor: "debtor", role_creditor: "creditor", role_ward: "ward", role_guardian: "guardian", role_witness: "witness",
  asset_house: "house", asset_land: "land", asset_furniture: "furniture", asset_livestock: "livestock", asset_tools: "tools", asset_money: "money", asset_credit: "money owed to them", asset_debt: "debt", asset_other: "other property",
  marries: "[He|She|This person] marries {partner}{parents}{when}{where}",
  partner: "[He|She|This person] forms a couple with {partner}{parents}",
  marriesHidden: "[He|She|This person] forms a couple with someone who is not presented here",
  partnerUnknown: "[He|She|This person] has a known union in which the other partner is not identified",
  told: "Their union and their children are told with {partner}",
  ages: "[He|She|This person] is then {own} old, and {partner} {other}",
  ownAge: "[He|She|This person] is then {own} old",
  spouseLife: "{name} was born{when}{where}",
  spouseDeath: "{name} dies{when}{where}",
  child: "One known child is born of this union:",
  children: "{n} known children are born of this union:",
  someChildren: "Among the children of this union:",
  childDied: ", died aged {age}",
  widowed: "[He|She|This person] loses {partner}{when}, aged {age}",
  death: "{name} dies{when}{where}{age}",
  burial: "[He|She|This person] is buried{when}{where}",
  cremation: "The body is cremated{when}{where}",
  france: "[He|She|This person] is officially recorded as having died for France",
  EMIG: "[He|She|This person] emigrates{when}{where}",
  IMMI: "[He|She|This person] arrives{when}{where}",
  RESI: "They live{where}{when}",
  NATU: "[He|She|This person] is naturalised{when}{where}",
  FCOM: "[He|She|This person] makes a first communion{when}{where}",
  CONF: "[He|She|This person] is confirmed{when}{where}",
  ORDN: "[He|She|This person] is ordained{when}{where}",
  EDUC: "[He|She|This person] studies{when}{where}",
  GRAD: "[He|She|This person] graduates{when}{where}",
  RETI: "[He|She|This person] retires{when}{where}",
  MILI: "[He|She|This person] serves in the armed forces{when}{where}",
  WILL: "[He|She|This person] makes a will{when}{where}",
  PROB: "The estate is settled{when}{where}",
  ADOP: "[He|She|This person] is adopted{when}{where}",
  ENGA: "They become engaged{when}{where}",
  MARB: "The banns are published{when}{where}",
  MARC: "A marriage contract is signed{when}{where}",
  MARL: "A marriage licence is granted{when}{where}",
  DIV: "They divorce{when}{where}",
  DIVF: "A petition for divorce is filed{when}{where}",
  ANUL: "Their marriage is annulled{when}{where}",
  other: "Also noted{when}{where}: {label}",
  otherEvent: "an event without a description",
  link_probable: "probable parentage",
  link_possible: "parentage only possible",
  link_open: "parentage not established",
  question: "Question: ",
  evidenceFor: "In favour: ",
  evidenceAgainst: "Against: ",
  certainty_certain: "Certain conclusion. ",
  certainty_probable: "Probable conclusion, not certain. ",
  certainty_possible: "Only a possible conclusion, to be confirmed. ",
  certainty_open: "Unresolved question. ",
  methodCertainty: "Where a case is discussed, the text says whether the conclusion is certain, probable or only possible; a fact without such a mention has not been discussed in that way.",
  titleAncestors: "The ancestors of {name}",
  titleDescendants: "The descendants of {name}",
  titleSiblings: "The family of {name}",
  titlePerson: "The life of {name}",
  titleHidden: "Family history",
  methodSiblings: "The parents are numbered I and II. The siblings are numbered from eldest to youngest, from the known births: 2.1 is the first known child of 2.",
  introOne: "This story presents one person",
  intro: "This story presents {n} people, over {g} generations{years}",
  introYears: ", from {from} to {to}",
  introNames: "The names met most often are {list}",
  introPlaces: "The family mostly lived {list}",
  introJobs: "The most frequent occupations are {list}",
  methodSources: "Each raised number refers to the list of sources, at the end.",
  methodUnsourced: "The ° sign follows a piece of information that has no source in the tree yet: it remains to be checked.",
  methodSosa: "The numbers are ahnentafel (Sosa) numbers: a person's father has twice their number, the mother twice plus one.",
  methodAboville: "The numbers follow the d'Aboville system: 1.2 is the second known child of 1, and 1.2.1 the first child of 1.2.",
  methodHistory: "The historical landmarks set each life in its time; they do not say what the person went through.",
  historyAround: "In those years, with their age: ",
  methodHidden: "People deemed living, and what is marked private, are not presented.",
  methodTruncated: "The story stops at the first {n} people: choose fewer generations to shorten it.",
  same: "See no. {number}: this person is reached by several paths.",
  chapterSiblings: "The siblings",
  chapterNephews: "Their children",
  chapterPerson: "Life",
  chapterStart: "The starting point",
  up1: "The parents",
  up2: "The grandparents",
  up3: "The great-grandparents",
  down1: "The children",
  down2: "The grandchildren",
  down3: "The great-grandchildren",
  generation: "Generation {n}",
  askBirth: "The birth: when and where?",
  askBirthAct: "The birth or baptism record is still to be found.",
  askParents: "Who were the parents?",
  askMarriage: "The marriage with {name}: when and where?",
  askDeath: "The death: when and where?",
  askDeathAct: "The death record is still to be found.",
  askResearch: "Planned research: {what}",
  noteView: "view {view}",
  and: "and",
  then: "then",
  source: "source",
  witness: "witness", godfather: "godfather", godmother: "godmother", declarant: "informant", officiant: "officiant",
};
const PHRASES = { fr: FR, en: EN };

export const isPhrase = (key: string): key is PhraseKey => key in FR;
export const word = (lang: StoryLanguage, key: PhraseKey) => PHRASES[lang][key];

/** Une phrase remplie : la forme du sexe choisie, les accolades remplacées par du texte ou des personnes. */
export function phrase(lang: StoryLanguage, key: PhraseKey, sex = "U", values: Record<string, string | Run[]> = {}): Run[] {
  const text = PHRASES[lang][key].replace(/\[([^\]|]*)\|([^\]|]*)\|([^\]|]*)\]/g, (_, m: string, f: string, u: string) => (sex === "M" ? m : sex === "F" ? f : u));
  const runs = text.split(/(\{\w+\})/).flatMap((part): Run[] => {
    const name = /^\{(\w+)\}$/.exec(part)?.[1];
    if (!name) return part ? [part] : [];
    const value = values[name] ?? "";
    return typeof value === "string" ? (value ? [value] : []) : value;
  });
  // « de Anne » s'écrit « d'Anne », et « que Anne » « qu'Anne ».
  if (lang === "fr")
    runs.forEach((run, i) => {
      const next = runs[i + 1];
      const name = typeof next === "string" ? next : next && "text" in next ? next.text : "";
      if (typeof run === "string" && / (de|que) $/.test(run) && ofName(name) === "d'") runs[i] = run.replace(/e $/, "'");
    });
  return runs;
}

/** « A, B et C » ; « A, puis B, puis C » avec `then`. */
export function enumerate(lang: StoryLanguage, items: Run[][], link: "and" | "then" = "and"): Run[] {
  return items.flatMap((item, i) => (i === 0 ? item : [link === "then" ? `, ${word(lang, "then")} ` : i === items.length - 1 ? ` ${word(lang, "and")} ` : ", ", ...item]));
}

/** « de Jean », « d'Anne ». */
export const ofName = (name: string) => (/^[aeiouyhàâäéèêëîïôöùûü]/i.test(name) ? `d'` : "de ");

/** « à Lyon », « au Mans », « aux Andelys » ; « at » en anglais dirait un point précis : « in ». */
export function inPlace(lang: StoryLanguage, place: string): string {
  if (lang === "en") return `in ${place}`;
  if (/^Le /.test(place)) return `au ${place.slice(3)}`;
  if (/^Les /.test(place)) return `aux ${place.slice(4)}`;
  return `à ${place}`;
}

/** Une date dans une phrase : « le 12 mars 1825 », « en 1825 », « vers 1825 », « avant le 3 mai 1850 ». */
export function whenText(lang: StoryLanguage, gedcom: string | null): string {
  const text = longDate(gedcom, true, lang);
  if (!text) return "";
  const parsed = parseGedcomDate(gedcom);
  if (!parsed) return `(${text})`;
  if (parsed.qualifier === "exact") {
    if (lang === "en") return `${parsed.precision === "day" ? "on" : "in"} ${text}`;
    if (parsed.precision === "day") return `le ${text}`;
    return /^an /.test(text) ? `en l'${text}` : `en ${text}`;
  }
  if (lang === "en") return text.replace(/^(estimated|calculated)\b/, "about");
  return text
    .replace(/^(estimé|calculé)/, "vers")
    .replace(/(^|\s)(\d{1,2}(?:er)?) (?=[a-zéûôî]+ (?:\d|an ))/g, "$1le $2 ")
    .replace(/^de le /, "du ")
    .replace(/ à le /, " au ")
    .replace(/^jusqu'à le /, "jusqu'au ");
}

/** « à 4 h 30 », « à midi » ; en anglais, « at 16:30 ». */
export function timeText(lang: StoryLanguage, time: string | null): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(time ?? "");
  if (!m) return "";
  const [hour, minute] = [Number(m[1]), m[2]!];
  if (lang === "en") return minute === "00" && hour % 12 === 0 ? (hour ? "at noon" : "at midnight") : `at ${hour}:${minute}`;
  if (minute === "00" && hour % 12 === 0) return hour ? "à midi" : "à minuit";
  return `à ${hour} h${minute === "00" ? "" : ` ${minute}`}`;
}

/** « deux », « trois » : en lettres jusqu'à dix, en chiffres ensuite. */
export function numberText(lang: StoryLanguage, n: number): string {
  const words = lang === "fr" ? ["deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix"] : ["two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
  return words[n - 2] ?? String(n);
}

/** « troisième » ; en chiffres au-delà de dix. */
export function rankText(lang: StoryLanguage, n: number, last: boolean, sex: string): string {
  if (lang === "fr") {
    if (n === 1) return sex === "F" ? "première" : "premier";
    if (last) return sex === "F" ? "dernière" : "dernier";
    return ["deuxième", "troisième", "quatrième", "cinquième", "sixième", "septième", "huitième", "neuvième", "dixième"][n - 2] ?? `${n}e`;
  }
  if (n === 1) return "first";
  if (last) return "last";
  return ["second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"][n - 2] ?? `${n}${n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th"}`;
}
