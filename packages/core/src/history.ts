/**
 * Contexte historique : les grands faits de l'histoire de France, pour situer
 * une vie dans son époque (Chronologie, Frise de l'arbre, Récit de famille).
 *
 * Règles du catalogue :
 * - chaque fait a une date sûre et une référence (loi, traité ou ouvrage) ;
 * - c'est du CONTEXTE : le texte dit ce qui se passe, jamais ce que la personne
 *   a fait ou subi. « à 20 ans », et non « il est parti à la guerre » ;
 * - un fait qui n'a touché qu'une région porte ses départements actuels : il ne
 *   se montre que si l'arbre (ou la personne) y a un événement ;
 * - `major` : montré avec le réglage « L'essentiel ».
 *
 * Les dates sont au format GEDCOM, comme partout ailleurs (dates.ts).
 */
import { dateSortKey } from "./dates.ts";

export const HISTORY_CATEGORIES = ["regime", "war", "crisis", "law", "society", "invention", "local"] as const;
export type HistoryCategory = (typeof HISTORY_CATEGORIES)[number];

export interface HistoryText {
  title: string;
  text: string;
}

/** Un fait, du catalogue ou ajouté par l'utilisateur (`local`), prêt à être montré. */
export interface HistoryFact {
  id: string;
  category: HistoryCategory;
  /** Début, et fin pour une période (GEDCOM), avec leur clé de tri. */
  date: string;
  end: string | null;
  sort: string;
  endSort: string | null;
  major: boolean;
  fr: HistoryText;
  en: HistoryText;
  /** Loi, traité, ouvrage : d'où vient le fait. */
  source: string | null;
  url: string | null;
  /** Commune ou région d'un fait local. */
  place: string | null;
  /** Départements concernés ; vide : toute la France. */
  departments: string[];
  /** A aussi touché le monde entier : montré même sans événement en France. */
  world: boolean;
}

type Options = { major?: true; in?: string[]; world?: true };
const fact = (id: string, category: HistoryCategory, date: string, end: string | null, fr: [string, string], en: [string, string], source: string, o: Options = {}): HistoryFact => ({
  id,
  category,
  date,
  end,
  sort: dateSortKey(date)!,
  endSort: end ? dateSortKey(end) : null,
  major: o.major ?? false,
  fr: { title: fr[0], text: fr[1] },
  en: { title: en[0], text: en[1] },
  source,
  url: null,
  place: null,
  departments: o.in ?? [],
  world: o.world ?? false,
});
const major = { major: true } as const;
const ALSACE_MOSELLE = ["57", "67", "68"];

export const HISTORY: readonly HistoryFact[] = [
  // --- Régimes -------------------------------------------------------------
  fact("louis-13", "regime", "14 MAY 1610", "14 MAY 1643", ["Louis XIII", "Règne de Louis XIII."], ["Louis XIII", "Reign of Louis XIII."], "Assassinat d'Henri IV, 14 mai 1610", major),
  fact("louis-14", "regime", "14 MAY 1643", "1 SEP 1715", ["Louis XIV", "Règne de Louis XIV ; il gouverne lui-même à partir de 1661."], ["Louis XIV", "Reign of Louis XIV, who rules in person from 1661."], "François Bluche, Louis XIV, Fayard, 1986", major),
  fact("louis-15", "regime", "1 SEP 1715", "10 MAY 1774", ["Louis XV", "Règne de Louis XV, d'abord sous la régence de Philippe d'Orléans (1715-1723)."], ["Louis XV", "Reign of Louis XV, first under the regency of Philippe d'Orléans (1715-1723)."], "Michel Antoine, Louis XV, Fayard, 1989", major),
  fact("louis-16", "regime", "10 MAY 1774", "21 SEP 1792", ["Louis XVI", "Règne de Louis XVI, dernier roi de l'Ancien Régime, puis roi des Français."], ["Louis XVI", "Reign of Louis XVI, last king of the Ancien Régime, then King of the French."], "Décret d'abolition de la royauté, 21 septembre 1792", major),
  fact("republic-1", "regime", "22 SEP 1792", "18 MAY 1804", ["Première République", "Convention, Directoire, puis Consulat."], ["First Republic", "National Convention, Directory, then Consulate."], "Convention nationale, 21 et 22 septembre 1792", major),
  fact("empire-1", "regime", "18 MAY 1804", "6 APR 1814", ["Premier Empire", "Napoléon Ier est empereur des Français."], ["First Empire", "Napoleon I is Emperor of the French."], "Sénatus-consulte du 28 floréal an XII (18 mai 1804)", major),
  fact("restoration", "regime", "6 APR 1814", "2 AUG 1830", ["Restauration", "Règnes de Louis XVIII puis de Charles X, interrompus par les Cent-Jours (mars à juillet 1815)."], ["Bourbon Restoration", "Reigns of Louis XVIII then Charles X, interrupted by the Hundred Days (March to July 1815)."], "Charte constitutionnelle du 4 juin 1814", major),
  fact("july-monarchy", "regime", "9 AUG 1830", "24 FEB 1848", ["Monarchie de Juillet", "Règne de Louis-Philippe, roi des Français."], ["July Monarchy", "Reign of Louis-Philippe, King of the French."], "Charte constitutionnelle du 14 août 1830", major),
  fact("republic-2", "regime", "24 FEB 1848", "2 DEC 1852", ["Deuxième République", "Louis-Napoléon Bonaparte en est élu président en décembre 1848."], ["Second Republic", "Louis-Napoléon Bonaparte is elected its president in December 1848."], "Constitution du 4 novembre 1848", major),
  fact("empire-2", "regime", "2 DEC 1852", "4 SEP 1870", ["Second Empire", "Napoléon III est empereur des Français."], ["Second Empire", "Napoleon III is Emperor of the French."], "Sénatus-consulte du 7 novembre 1852", major),
  fact("republic-3", "regime", "4 SEP 1870", "10 JUL 1940", ["Troisième République", "Proclamée à Paris après la défaite de Sedan."], ["Third Republic", "Proclaimed in Paris after the defeat at Sedan."], "Lois constitutionnelles de 1875", major),
  fact("vichy", "regime", "10 JUL 1940", "9 AUG 1944", ["État français", "Régime de Vichy, dirigé par le maréchal Pétain."], ["French State (Vichy)", "Vichy regime, led by Marshal Pétain."], "Loi constitutionnelle du 10 juillet 1940 ; ordonnance du 9 août 1944", major),
  fact("gprf", "regime", "9 AUG 1944", "27 OCT 1946", ["Gouvernement provisoire", "Gouvernement provisoire de la République française, dirigé d'abord par le général de Gaulle."], ["Provisional Government", "Provisional Government of the French Republic, first led by General de Gaulle."], "Ordonnance du 9 août 1944", major),
  fact("republic-4", "regime", "27 OCT 1946", "4 OCT 1958", ["Quatrième République", "Régime parlementaire de l'après-guerre."], ["Fourth Republic", "Post-war parliamentary regime."], "Constitution du 27 octobre 1946", major),
  fact("republic-5", "regime", "4 OCT 1958", null, ["Cinquième République", "Régime actuel de la France."], ["Fifth Republic", "The present regime of France."], "Constitution du 4 octobre 1958", major),

  // --- Guerres -------------------------------------------------------------
  fact("thirty-years", "war", "19 MAY 1635", "24 OCT 1648", ["Guerre de Trente Ans", "La France entre en guerre contre l'Espagne ; la paix de Westphalie y met fin avec l'Empire."], ["Thirty Years' War", "France goes to war with Spain; the Peace of Westphalia ends the war with the Empire."], "Traités de Westphalie, 24 octobre 1648", major),
  fact("fronde", "war", "1648", "1653", ["Fronde", "Révoltes contre le pouvoir royal pendant la minorité de Louis XIV."], ["The Fronde", "Revolts against royal power while Louis XIV is a minor."], "Michel Pernot, La Fronde, Éditions de Fallois, 1994"),
  fact("league-augsburg", "war", "1688", "1697", ["Guerre de la Ligue d'Augsbourg", "La France affronte une grande partie de l'Europe."], ["War of the League of Augsburg", "France fights much of Europe."], "Traités de Ryswick, 1697"),
  fact("spanish-succession", "war", "1701", "1714", ["Guerre de Succession d'Espagne", "Longue guerre de la fin du règne de Louis XIV ; la milice royale est levée dans les paroisses."], ["War of the Spanish Succession", "Long war at the end of Louis XIV's reign; the royal militia is raised in the parishes."], "Traités d'Utrecht (1713) et de Rastatt (1714)"),
  fact("camisards", "war", "JUL 1702", "1704", ["Guerre des Camisards", "Soulèvement des protestants des Cévennes et du bas Languedoc."], ["Camisard War", "Uprising of the Protestants of the Cévennes and lower Languedoc."], "Philippe Joutard, La Légende des Camisards, Gallimard, 1977", { major: true, in: ["07", "30", "34", "48"] }),
  fact("austrian-succession", "war", "1740", "1748", ["Guerre de Succession d'Autriche", "La France combat l'Autriche et la Grande-Bretagne."], ["War of the Austrian Succession", "France fights Austria and Great Britain."], "Traité d'Aix-la-Chapelle, 1748"),
  fact("seven-years", "war", "1756", "1763", ["Guerre de Sept Ans", "La France y perd le Canada et l'essentiel de ses possessions en Inde."], ["Seven Years' War", "France loses Canada and most of its possessions in India."], "Traité de Paris, 10 février 1763"),
  fact("american-war", "war", "1778", "1783", ["Guerre d'Indépendance américaine", "La France combat aux côtés des Américains."], ["American War of Independence", "France fights alongside the Americans."], "Traités de Versailles, 3 septembre 1783"),
  fact("revolution-wars", "war", "20 APR 1792", "25 MAR 1802", ["Guerres de la Révolution", "La France est en guerre contre les monarchies d'Europe ; levée en masse en août 1793."], ["French Revolutionary Wars", "France is at war with the monarchies of Europe; mass conscription in August 1793."], "Décret du 23 août 1793 ; traité d'Amiens, 25 mars 1802", major),
  fact("vendee", "war", "MAR 1793", "1796", ["Guerre de Vendée", "Guerre civile entre insurgés royalistes et catholiques et armées de la République."], ["War in the Vendée", "Civil war between royalist and Catholic insurgents and the armies of the Republic."], "Jean-Clément Martin, La Vendée et la France, Seuil, 1987", { major: true, in: ["44", "49", "79", "85"] }),
  fact("napoleonic-wars", "war", "MAY 1803", "20 NOV 1815", ["Guerres napoléoniennes", "Les conscrits sont appelés chaque année ; campagne de Russie en 1812, Waterloo en 1815."], ["Napoleonic Wars", "Conscripts are called up every year; Russian campaign in 1812, Waterloo in 1815."], "Second traité de Paris, 20 novembre 1815", major),
  fact("algiers", "war", "5 JUL 1830", null, ["Prise d'Alger", "Début de la conquête et de la colonisation de l'Algérie."], ["Capture of Algiers", "Start of the conquest and settlement of Algeria."], "Convention du 5 juillet 1830"),
  fact("crimea", "war", "27 MAR 1854", "30 MAR 1856", ["Guerre de Crimée", "La France et le Royaume-Uni combattent la Russie ; siège de Sébastopol."], ["Crimean War", "France and the United Kingdom fight Russia; siege of Sevastopol."], "Traité de Paris, 30 mars 1856"),
  fact("italy-1859", "war", "MAY 1859", "JUL 1859", ["Campagne d'Italie", "Batailles de Magenta et de Solférino contre l'Autriche."], ["Italian campaign", "Battles of Magenta and Solferino against Austria."], "Armistice de Villafranca, juillet 1859"),
  fact("war-1870", "war", "19 JUL 1870", "10 MAY 1871", ["Guerre franco-prussienne", "Défaite française, siège de Paris et occupation d'une partie du pays."], ["Franco-Prussian War", "French defeat, siege of Paris and occupation of part of the country."], "Traité de Francfort, 10 mai 1871", major),
  fact("commune", "war", "18 MAR 1871", "28 MAY 1871", ["Commune de Paris", "Insurrection parisienne ; l'état civil de Paris antérieur à 1860 brûle en mai 1871."], ["Paris Commune", "Parisian uprising; the civil records of Paris before 1860 burn in May 1871."], "Archives de Paris, reconstitution de l'état civil parisien", { major: true, in: ["75"] }),
  fact("ww1", "war", "2 AUG 1914", "11 NOV 1918", ["Première Guerre mondiale", "Mobilisation générale le 2 août 1914 ; environ 1,4 million de soldats français morts."], ["First World War", "General mobilisation on 2 August 1914; about 1.4 million French soldiers die."], "Ordre de mobilisation générale, 2 août 1914 ; armistice du 11 novembre 1918", { major: true, world: true }),
  fact("ww2", "war", "3 SEP 1939", "8 MAY 1945", ["Seconde Guerre mondiale", "Défaite et exode de 1940, Occupation, puis Libération à partir de juin 1944."], ["Second World War", "Defeat and exodus of 1940, Occupation, then Liberation from June 1944."], "Déclaration de guerre du 3 septembre 1939 ; capitulation allemande du 8 mai 1945", { major: true, world: true }),
  fact("annexation-1940", "war", "1940", "1945", ["Annexion de fait de l'Alsace et de la Moselle", "L'Allemagne nazie administre la région ; incorporation de force dans la Wehrmacht à partir d'août 1942."], ["De facto annexation of Alsace and Moselle", "Nazi Germany administers the region; men are forced into the Wehrmacht from August 1942."], "Pierre Rigoulot, L'Alsace-Lorraine pendant la guerre 1939-1945, PUF, 1997", { major: true, in: ALSACE_MOSELLE }),
  fact("sto", "war", "16 FEB 1943", null, ["Service du travail obligatoire", "De jeunes Français sont requis pour travailler en Allemagne."], ["Compulsory labour service (STO)", "Young Frenchmen are requisitioned to work in Germany."], "Loi du 16 février 1943"),
  fact("provence-landing", "war", "15 AUG 1944", null, ["Débarquement de Provence", "Les armées alliées débarquent sur la côte varoise."], ["Landings in Provence", "The Allied armies land on the coast of the Var."], "Service historique de la Défense, opération Dragoon", { in: ["06", "13", "83", "84"] }),
  fact("normandy-landing", "war", "6 JUN 1944", null, ["Débarquement de Normandie", "Début de la bataille de Normandie."], ["Normandy landings", "Start of the Battle of Normandy."], "Service historique de la Défense, opération Overlord", { in: ["14", "50", "61", "76", "27"] }),
  fact("indochina", "war", "19 DEC 1946", "21 JUL 1954", ["Guerre d'Indochine", "Menée par l'armée de métier, sans les appelés du contingent."], ["First Indochina War", "Fought by the professional army, without conscripts."], "Accords de Genève, juillet 1954"),
  fact("algeria", "war", "1 NOV 1954", "19 MAR 1962", ["Guerre d'Algérie", "Les appelés du contingent y sont envoyés à partir de 1956."], ["Algerian War", "Conscripts are sent there from 1956."], "Accords d'Évian, 18 mars 1962", major),

  // --- Épidémies, disettes, climat -----------------------------------------
  fact("crisis-1661", "crisis", "1661", "1662", ["Crise de l'Avènement", "Mauvaises récoltes, cherté du blé et forte mortalité dans le nord du royaume."], ["Famine of 1661-1662", "Poor harvests, dear wheat and high mortality in the north of the kingdom."], "Marcel Lachiver, Les Années de misère, Fayard, 1991"),
  fact("famine-1693", "crisis", "1693", "1694", ["Grande famine", "L'une des pires crises de l'Ancien Régime : plus d'un million de morts supplémentaires dans le royaume."], ["Great Famine", "One of the worst crises of the Ancien Régime: more than a million extra deaths in the kingdom."], "Marcel Lachiver, Les Années de misère, Fayard, 1991", major),
  fact("winter-1709", "crisis", "JAN 1709", "1710", ["Grand Hiver", "Un froid extrême détruit les semences ; disette et surmortalité en 1709 et 1710."], ["Great Frost", "Extreme cold destroys the seed; dearth and high mortality in 1709 and 1710."], "Marcel Lachiver, Les Années de misère, Fayard, 1991", major),
  fact("plague-1720", "crisis", "JUN 1720", "1722", ["Peste de Provence", "Partie de Marseille, la peste gagne la Provence, le Comtat et le Gévaudan."], ["Plague of Provence", "From Marseille, the plague spreads to Provence, the Comtat and Gévaudan."], "Jean-Noël Biraben, Les Hommes et la peste, Mouton, 1975", { major: true, in: ["13", "30", "48", "83", "84"] }),
  fact("harvest-1788", "crisis", "13 JUL 1788", "1789", ["Grêle de 1788 et hiver rigoureux", "Un orage de grêle ravage les récoltes ; le prix du pain monte jusqu'à l'été 1789."], ["Hailstorm of 1788 and harsh winter", "A hailstorm ruins the crops; the price of bread rises until the summer of 1789."], "Emmanuel Le Roy Ladurie, Histoire humaine et comparée du climat, t. 2, Fayard, 2006"),
  fact("dearth-1795", "crisis", "1794", "1796", ["Disette de l'an III", "Hiver glacial, monnaie dévaluée et manque de pain."], ["Dearth of Year III", "Freezing winter, collapsing currency and shortage of bread."], "Emmanuel Le Roy Ladurie, Histoire humaine et comparée du climat, t. 2, Fayard, 2006"),
  fact("no-summer", "crisis", "1816", "1817", ["L'année sans été", "Après l'éruption du Tambora, un été froid et pluvieux ruine les récoltes ; cherté en 1817."], ["The year without a summer", "After the eruption of Tambora, a cold wet summer ruins the crops; high prices in 1817."], "Emmanuel Le Roy Ladurie, Histoire humaine et comparée du climat, t. 2, Fayard, 2006", major),
  fact("cholera-1832", "crisis", "MAR 1832", "SEP 1832", ["Choléra de 1832", "Première épidémie de choléra en France : environ 100 000 morts."], ["Cholera of 1832", "First cholera epidemic in France: about 100,000 deaths."], "Patrice Bourdelais et Jean-Yves Raulot, Une peur bleue, Payot, 1987", major),
  fact("crisis-1846", "crisis", "1846", "1847", ["Crise agricole de 1846-1847", "Maladie de la pomme de terre et mauvaise moisson ; troubles des grains."], ["Farming crisis of 1846-1847", "Potato blight and a poor harvest; grain riots."], "Emmanuel Le Roy Ladurie, Histoire humaine et comparée du climat, t. 2, Fayard, 2006"),
  fact("cholera-1854", "crisis", "1853", "1854", ["Choléra de 1853-1854", "La plus meurtrière des épidémies de choléra en France : plus de 140 000 morts."], ["Cholera of 1853-1854", "The deadliest cholera epidemic in France: more than 140,000 deaths."], "Patrice Bourdelais et Jean-Yves Raulot, Une peur bleue, Payot, 1987", major),
  fact("phylloxera", "crisis", "1863", "1890", ["Phylloxéra", "Un insecte détruit les vignes, d'abord dans le Gard et le Vaucluse, puis dans tout le vignoble."], ["Phylloxera", "An insect destroys the vines, first in the Gard and the Vaucluse, then throughout the vineyards."], "Gilbert Garrier, Le Phylloxéra, Albin Michel, 1989", { major: true, in: ["07", "11", "13", "16", "17", "21", "26", "30", "33", "34", "66", "69", "71", "83", "84"] }),
  fact("smallpox-1870", "crisis", "1870", "1871", ["Variole de 1870-1871", "Une grave épidémie accompagne la guerre."], ["Smallpox of 1870-1871", "A severe epidemic accompanies the war."], "Pierre Darmon, La Longue Traque de la variole, Perrin, 1986"),
  fact("flood-1910", "crisis", "JAN 1910", null, ["Crue de la Seine", "Paris et sa région sont inondés."], ["Great Flood of Paris", "Paris and its region are flooded."], "Commission des inondations, rapports, 1910", { in: ["75", "77", "78", "91", "92", "93", "94", "95"] }),
  fact("flu-1918", "crisis", "1918", "1919", ["Grippe espagnole", "Pandémie mondiale : plus de 200 000 morts en France."], ["Spanish flu", "Worldwide pandemic: more than 200,000 deaths in France."], "Freddy Vinet, La Grande Grippe, Vendémiaire, 2018", { major: true, world: true }),

  // --- Lois qui touchent la vie des familles, et leurs actes ---------------
  fact("ordinance-1667", "law", "APR 1667", null, ["Registres paroissiaux en double", "L'ordonnance de Saint-Germain-en-Laye demande deux exemplaires, dont un pour le greffe."], ["Parish registers in duplicate", "The ordinance of Saint-Germain-en-Laye requires two copies, one for the court registry."], "Ordonnance civile d'avril 1667, titre XX"),
  fact("nantes", "law", "OCT 1685", null, ["Révocation de l'édit de Nantes", "Le culte protestant est interdit ; beaucoup de protestants abjurent ou s'exilent."], ["Revocation of the Edict of Nantes", "Protestant worship is banned; many Protestants recant or go into exile."], "Édit de Fontainebleau, octobre 1685", major),
  fact("declaration-1736", "law", "9 APR 1736", null, ["Réforme des registres paroissiaux", "Deux registres originaux, signés tous les deux ; les actes deviennent plus complets."], ["Reform of parish registers", "Two original registers, both signed; the records become fuller."], "Déclaration royale du 9 avril 1736"),
  fact("tolerance", "law", "NOV 1787", null, ["Édit de Tolérance", "Les protestants peuvent faire enregistrer naissances, mariages et décès sans passer par l'Église catholique."], ["Edict of Tolerance", "Protestants can register births, marriages and deaths without the Catholic Church."], "Édit de Versailles, novembre 1787"),
  fact("departments", "law", "4 MAR 1790", null, ["Création des départements", "Les anciennes provinces laissent place à 83 départements."], ["Creation of the départements", "The old provinces give way to 83 départements."], "Lettres patentes du 4 mars 1790"),
  fact("civil-status", "law", "20 SEP 1792", null, ["Naissance de l'état civil et du divorce", "Les mairies tiennent les registres à la place des curés ; le divorce est autorisé."], ["Civil registration and divorce", "Town halls keep the registers instead of priests; divorce is allowed."], "Lois du 20 septembre 1792", major),
  fact("republican-calendar", "law", "24 NOV 1793", "31 DEC 1805", ["Calendrier républicain", "Les actes sont datés en frimaire, nivôse, pluviôse…"], ["Republican calendar", "Records are dated in Frimaire, Nivôse, Pluviôse…"], "Décret du 4 frimaire an II (24 novembre 1793)", major),
  fact("conscription", "law", "5 SEP 1798", null, ["Conscription", "Les hommes de 20 à 25 ans peuvent être appelés à l'armée."], ["Conscription", "Men aged 20 to 25 can be called up."], "Loi Jourdan-Delbrel, 19 fructidor an VI (5 septembre 1798)", major),
  fact("civil-code", "law", "21 MAR 1804", null, ["Code civil", "Un même droit de la famille et des successions pour toute la France."], ["Civil Code", "One family and inheritance law for the whole of France."], "Loi du 30 ventôse an XII (21 mars 1804)"),
  fact("divorce-abolished", "law", "8 MAY 1816", null, ["Abolition du divorce", "Seule reste la séparation de corps, jusqu'en 1884."], ["Divorce abolished", "Only legal separation remains, until 1884."], "Loi du 8 mai 1816 (loi Bonald)"),
  fact("guizot", "law", "28 JUN 1833", null, ["Loi Guizot sur l'école", "Chaque commune, seule ou avec ses voisines, doit entretenir une école primaire."], ["Guizot schools law", "Every town, alone or with its neighbours, must maintain a primary school."], "Loi du 28 juin 1833"),
  fact("metric", "law", "1 JAN 1840", null, ["Système métrique obligatoire", "Les anciennes mesures, toises et arpents, sont interdites dans les actes."], ["Metric system compulsory", "The old measures, toises and arpents, are banned from records."], "Loi du 4 juillet 1837"),
  fact("child-labour", "law", "22 MAR 1841", null, ["Travail des enfants limité", "Interdit avant 8 ans dans les manufactures de plus de vingt ouvriers."], ["Child labour restricted", "Banned under the age of 8 in factories with more than twenty workers."], "Loi du 22 mars 1841"),
  fact("male-vote", "law", "5 MAR 1848", null, ["Suffrage universel masculin", "Tous les hommes de 21 ans et plus peuvent voter."], ["Universal male suffrage", "All men aged 21 and over can vote."], "Décret du 5 mars 1848", major),
  fact("slavery", "law", "27 APR 1848", null, ["Abolition de l'esclavage", "Dans les colonies françaises, les personnes libérées reçoivent un nom de famille et un état civil."], ["Abolition of slavery", "In the French colonies, freed people receive a surname and civil status."], "Décret du 27 avril 1848", { major: true, in: ["971", "972", "973", "974"] }),
  fact("service-1872", "law", "27 JUL 1872", null, ["Service militaire pour tous", "Le remplacement est supprimé ; le tirage au sort fixe encore la durée."], ["Military service for all", "Paid replacement ends; drawing lots still sets the length of service."], "Loi du 27 juillet 1872"),
  fact("ferry", "law", "28 MAR 1882", null, ["École obligatoire", "L'école primaire, gratuite depuis 1881, devient laïque et obligatoire de 6 à 13 ans."], ["Compulsory schooling", "Primary school, free since 1881, becomes secular and compulsory from 6 to 13."], "Lois Ferry du 16 juin 1881 et du 28 mars 1882", major),
  fact("naquet", "law", "27 JUL 1884", null, ["Rétablissement du divorce", "Le divorce pour faute redevient possible."], ["Divorce restored", "Divorce on grounds of fault becomes possible again."], "Loi Naquet du 27 juillet 1884", major),
  fact("nationality", "law", "26 JUN 1889", null, ["Loi sur la nationalité", "Les enfants nés en France d'un parent étranger lui-même né en France sont français."], ["Nationality law", "Children born in France to a foreign parent also born there are French."], "Loi du 26 juin 1889"),
  fact("vaccination", "law", "15 FEB 1902", null, ["Vaccination obligatoire contre la variole", "Première grande loi de santé publique."], ["Compulsory smallpox vaccination", "First major public health law."], "Loi du 15 février 1902"),
  fact("service-1905", "law", "21 MAR 1905", null, ["Fin du tirage au sort", "Service militaire de deux ans, égal pour tous."], ["End of the draft lottery", "Two years of military service, equal for all."], "Loi du 21 mars 1905"),
  fact("secularism", "law", "9 DEC 1905", null, ["Séparation des Églises et de l'État", "La République ne reconnaît ni ne finance plus aucun culte."], ["Separation of Church and State", "The Republic no longer recognises or funds any religion."], "Loi du 9 décembre 1905", major),
  fact("paid-leave", "law", "20 JUN 1936", null, ["Congés payés", "Deux semaines de congés payés, puis la semaine de 40 heures."], ["Paid holidays", "Two weeks of paid holiday, then the 40-hour week."], "Loi du 20 juin 1936", major),
  fact("women-vote", "law", "21 APR 1944", null, ["Droit de vote des femmes", "Elles votent pour la première fois le 29 avril 1945."], ["Votes for women", "They vote for the first time on 29 April 1945."], "Ordonnance du 21 avril 1944", major),
  fact("social-security", "law", "4 OCT 1945", null, ["Sécurité sociale", "Création de la Sécurité sociale."], ["Social Security", "Creation of the French social security system."], "Ordonnance du 4 octobre 1945", major),
  fact("majority", "law", "5 JUL 1974", null, ["Majorité à 18 ans", "Elle était à 21 ans."], ["Majority at 18", "It had been 21."], "Loi du 5 juillet 1974"),
  fact("divorce-1975", "law", "11 JUL 1975", null, ["Divorce par consentement mutuel", "Les époux peuvent divorcer d'un commun accord."], ["Divorce by mutual consent", "Spouses can divorce by agreement."], "Loi du 11 juillet 1975"),

  // --- Société, territoire -------------------------------------------------
  fact("bastille", "society", "14 JUL 1789", null, ["Prise de la Bastille", "Début de la Révolution ; les privilèges sont abolis dans la nuit du 4 août."], ["Storming of the Bastille", "Start of the Revolution; privileges are abolished on the night of 4 August."], "Décrets des 4, 6, 7, 8 et 11 août 1789", major),
  fact("terror", "society", "SEP 1793", "27 JUL 1794", ["Terreur", "Loi des suspects et tribunaux révolutionnaires, jusqu'à la chute de Robespierre."], ["The Terror", "Law of Suspects and revolutionary courts, until the fall of Robespierre."], "Loi des suspects, 17 septembre 1793", major),
  fact("lorraine", "society", "23 FEB 1766", null, ["La Lorraine devient française", "À la mort du duc Stanislas, la Lorraine et le Barrois sont réunis au royaume."], ["Lorraine becomes French", "On the death of Duke Stanislas, Lorraine and Barrois join the kingdom."], "Traité de Vienne de 1738", { major: true, in: ["54", "55", "57", "88"] }),
  fact("corsica", "society", "15 MAY 1768", null, ["La Corse passe à la France", "Gênes cède ses droits sur l'île."], ["Corsica passes to France", "Genoa gives up its rights over the island."], "Traité de Versailles, 15 mai 1768", { major: true, in: ["20", "2A", "2B"] }),
  fact("comtat", "society", "14 SEP 1791", null, ["Avignon et le Comtat Venaissin deviennent français", "Terres du pape jusque-là, réunies à la France."], ["Avignon and the Comtat Venaissin become French", "Papal lands until then, joined to France."], "Décret du 14 septembre 1791", { major: true, in: ["84"] }),
  fact("savoy", "society", "24 MAR 1860", null, ["La Savoie et Nice deviennent françaises", "Cédées par le royaume de Sardaigne, après un plébiscite en avril."], ["Savoy and Nice become French", "Ceded by the Kingdom of Sardinia, after a plebiscite in April."], "Traité de Turin, 24 mars 1860", { major: true, in: ["06", "73", "74"] }),
  fact("alsace-german", "society", "10 MAY 1871", "11 NOV 1918", ["Alsace-Moselle allemande", "La région est annexée à l'Empire allemand ; les habitants peuvent opter pour la France jusqu'en octobre 1872."], ["Alsace-Moselle under Germany", "The region is annexed by the German Empire; inhabitants may opt for France until October 1872."], "Traité de Francfort, 10 mai 1871", { major: true, in: ALSACE_MOSELLE }),
  fact("railways", "society", "11 JUN 1842", null, ["Grandes lignes de chemin de fer", "L'État trace le réseau en étoile autour de Paris."], ["Main railway lines", "The State plans the network radiating from Paris."], "Loi du 11 juin 1842"),
  fact("winegrowers", "society", "MAR 1907", "SEP 1907", ["Révolte des vignerons du Midi", "La mévente du vin soulève le Languedoc et le Roussillon."], ["Winegrowers' revolt", "The collapse of wine sales stirs up Languedoc and Roussillon."], "Loi du 29 juin 1907 contre le mouillage des vins", { major: true, in: ["11", "30", "34", "66"] }),
  fact("eiffel", "society", "MAY 1889", "OCT 1889", ["Exposition universelle et tour Eiffel", "Paris célèbre le centenaire de la Révolution."], ["World's Fair and Eiffel Tower", "Paris celebrates the centenary of the Revolution."], "Exposition universelle de 1889, rapport général d'Alfred Picard"),
  fact("may-68", "society", "MAY 1968", "JUN 1968", ["Mai 68", "Révolte étudiante et grève générale."], ["May 1968", "Student revolt and general strike."], "Protocole de Grenelle, 27 mai 1968"),
  fact("new-franc", "society", "1 JAN 1960", null, ["Nouveau franc", "Un nouveau franc vaut cent anciens francs."], ["New franc", "One new franc is worth one hundred old francs."], "Ordonnance du 27 décembre 1958"),
  fact("euro", "society", "1 JAN 2002", null, ["Pièces et billets en euros", "L'euro remplace le franc dans les porte-monnaie."], ["Euro coins and notes", "The euro replaces the franc in people's wallets."], "Règlement (CE) n° 974/98 du 3 mai 1998"),

  // --- Inventions et découvertes ---------------------------------------------
  // Datées par un brevet, une publication ou une première publique : l'usage courant vient souvent bien plus tard.
  fact("steam-engine", "invention", "5 JAN 1769", null, ["Machine à vapeur de Watt","James Watt brevette une machine à vapeur bien plus économe ; elle fera tourner les usines du siècle suivant."], ["Watt's steam engine","James Watt patents a far more economical steam engine; it will drive the factories of the next century."], "Brevet britannique n° 913, 5 janvier 1769", { major: true, world: true }),
  fact("balloon", "invention", "21 NOV 1783", null, ["Premier vol humain","Pilâtre de Rozier et le marquis d'Arlandes survolent Paris en montgolfière."], ["First human flight","Pilâtre de Rozier and the marquis d'Arlandes fly over Paris in a hot-air balloon."], "Procès-verbal du vol du 21 novembre 1783, château de la Muette", { world: true }),
  fact("smallpox-vaccine", "invention", "14 MAY 1796", null, ["Vaccin contre la variole","Edward Jenner réalise la première vaccination ; elle gagne la France à partir de 1800."], ["Smallpox vaccine","Edward Jenner carries out the first vaccination; it reaches France from 1800."], "Edward Jenner, An Inquiry into the Causes and Effects of the Variolae Vaccinae, 1798", { major: true, world: true }),
  fact("battery", "invention", "20 MAR 1800", null, ["Pile électrique","Alessandro Volta décrit la première source de courant continu."], ["Electric battery","Alessandro Volta describes the first source of steady electric current."], "Lettre de Volta à la Royal Society, 20 mars 1800", { world: true }),
  fact("canning", "invention", "1810", null, ["Conserves alimentaires","Nicolas Appert publie son procédé pour garder les aliments en bocaux chauffés."], ["Preserved food","Nicolas Appert publishes his method of keeping food in heated jars."], "Nicolas Appert, L'Art de conserver, pendant plusieurs années, toutes les substances animales et végétales, 1810", { world: true }),
  fact("sewing-machine", "invention", "1830", null, ["Machine à coudre","Le tailleur Barthélemy Thimonnier fait breveter sa machine."], ["Sewing machine","The tailor Barthélemy Thimonnier patents his machine."], "Brevet français de Barthélemy Thimonnier, 1830", { world: true }),
  fact("passenger-train", "invention", "24 AUG 1837", null, ["Train de voyageurs Paris-Saint-Germain","La première ligne de voyageurs au départ de Paris est inaugurée."], ["Paris to Saint-Germain passenger train","The first passenger line out of Paris is opened."], "Inauguration du chemin de fer de Paris à Saint-Germain, 24 août 1837", major),
  fact("photography", "invention", "19 AUG 1839", null, ["Photographie","Le procédé de Daguerre est rendu public ; les portraits de famille suivront."], ["Photography","Daguerre's process is made public; family portraits will follow."], "Comptes rendus de l'Académie des sciences, 19 août 1839", { major: true, world: true }),
  fact("anaesthesia", "invention", "16 OCT 1846", null, ["Anesthésie à l'éther","Première opération publique sous anesthésie, à Boston."], ["Ether anaesthesia","First public operation under anaesthesia, in Boston."], "Démonstration de William Morton, Massachusetts General Hospital, 16 octobre 1846", { world: true }),
  fact("stamp", "invention", "1 JAN 1849", null, ["Premier timbre-poste français","Une lettre se paie désormais au départ, à un tarif unique selon son poids."], ["First French postage stamp","Letters are now paid for when sent, at a single rate according to weight."], "Décret du 24 août 1848"),
  fact("telegraph", "invention", "1851", null, ["Télégraphe électrique ouvert au public","Les particuliers peuvent envoyer des dépêches."], ["Electric telegraph opened to the public","Private individuals can send telegrams."], "Loi du 29 novembre 1850", major),
  fact("pasteurisation", "invention", "1865", null, ["Pasteurisation","Louis Pasteur fait breveter la conservation du vin par chauffage."], ["Pasteurisation","Louis Pasteur patents the preservation of wine by heating."], "Brevet de Louis Pasteur, 11 avril 1865", { world: true }),
  fact("telephone", "invention", "7 MAR 1876", null, ["Téléphone","Alexander Graham Bell obtient son brevet ; les foyers français n'en seront largement équipés qu'un siècle plus tard."], ["Telephone","Alexander Graham Bell is granted his patent; most French homes will only have one a century later."], "Brevet américain n° 174 465, 7 mars 1876", { major: true, world: true }),
  fact("phonograph", "invention", "19 FEB 1878", null, ["Phonographe","Thomas Edison brevette la première machine qui enregistre et rejoue la voix."], ["Phonograph","Thomas Edison patents the first machine to record and play back the voice."], "Brevet américain n° 200 521, 19 février 1878", { world: true }),
  fact("light-bulb", "invention", "27 JAN 1880", null, ["Ampoule électrique","Thomas Edison brevette sa lampe à incandescence ; l'éclairage électrique gagne peu à peu les villes."], ["Electric light bulb","Thomas Edison patents his incandescent lamp; electric lighting gradually reaches the towns."], "Brevet américain n° 223 898, 27 janvier 1880", { major: true, world: true }),
  fact("bicycle", "invention", "1885", null, ["Bicyclette moderne","La « Rover » de John Kemp Starley a deux roues de taille proche et une chaîne."], ["Modern bicycle","John Kemp Starley's “Rover” has two wheels of similar size and a chain."], "Rover Safety Bicycle, 1885, Science Museum, Londres", { world: true }),
  fact("rabies-vaccine", "invention", "6 JUL 1885", null, ["Vaccin contre la rage","Louis Pasteur fait vacciner le jeune Joseph Meister."], ["Rabies vaccine","Louis Pasteur has young Joseph Meister vaccinated."], "Comptes rendus de l'Académie des sciences, 26 octobre 1885", { world: true }),
  fact("car", "invention", "29 JAN 1886", null, ["Automobile","Carl Benz brevette sa voiture à moteur à essence ; elle reste rare dans les campagnes jusqu'aux années 1920."], ["Motor car","Carl Benz patents his petrol-engined car; it stays rare in the countryside until the 1920s."], "Brevet allemand n° 37435, 29 janvier 1886", { major: true, world: true }),
  fact("x-rays", "invention", "8 NOV 1895", null, ["Rayons X","Wilhelm Röntgen les découvre ; la radiographie naît aussitôt."], ["X-rays","Wilhelm Röntgen discovers them; radiography follows at once."], "Wilhelm Röntgen, Über eine neue Art von Strahlen, décembre 1895", { world: true }),
  fact("cinema", "invention", "28 DEC 1895", null, ["Cinéma","Première séance publique payante des frères Lumière, à Paris."], ["Cinema","First paying public show by the Lumière brothers, in Paris."], "Séance du Salon indien du Grand Café, 28 décembre 1895", { major: true, world: true }),
  fact("aspirin", "invention", "6 MAR 1899", null, ["Aspirine","La société Bayer dépose la marque."], ["Aspirin","The Bayer company registers the trade mark."], "Marque déposée par Bayer à Berlin, 6 mars 1899", { world: true }),
  fact("aeroplane", "invention", "17 DEC 1903", null, ["Avion","Premier vol motorisé et contrôlé des frères Wright."], ["Aeroplane","First powered, controlled flight by the Wright brothers."], "Télégramme d'Orville Wright, 17 décembre 1903", { major: true, world: true }),
  fact("bleriot", "invention", "25 JUL 1909", null, ["Traversée de la Manche en avion","Louis Blériot relie Calais à Douvres."], ["Channel crossed by aeroplane","Louis Blériot flies from Calais to Dover."], "Prix du Daily Mail, 25 juillet 1909", { world: true }),
  fact("radio", "invention", "24 DEC 1921", null, ["Radio","La tour Eiffel diffuse les premières émissions françaises pour le public."], ["Radio","The Eiffel Tower broadcasts the first French programmes for the public."], "Première émission de Radio Tour Eiffel, 24 décembre 1921", major),
  fact("rural-electricity", "invention", "2 AUG 1923", null, ["Électricité dans les campagnes","L'État aide les communes rurales à s'équiper ; la plupart le sont à la veille de la guerre."], ["Electricity in the countryside","The State helps rural communities to be connected; most are by the eve of the war."], "Loi du 2 août 1923", major),
  fact("penicillin", "invention", "SEP 1928", null, ["Pénicilline","Alexander Fleming la découvre ; ce premier antibiotique soigne les malades à partir des années 1940."], ["Penicillin","Alexander Fleming discovers it; this first antibiotic treats patients from the 1940s."], "Alexander Fleming, British Journal of Experimental Pathology, 1929", { major: true, world: true }),
  fact("television", "invention", "26 APR 1935", null, ["Télévision","Première émission officielle française ; elle n'entre dans la plupart des foyers que dans les années 1960."], ["Television","First official French broadcast; it only reaches most homes in the 1960s."], "Émission de Radio-PTT Vision, 26 avril 1935", major),
  fact("transistor", "invention", "DEC 1947", null, ["Transistor","Mis au point aux laboratoires Bell, il rendra possibles la radio de poche et l'ordinateur."], ["Transistor","Developed at Bell Laboratories, it will make the pocket radio and the computer possible."], "Laboratoires Bell, démonstration de décembre 1947", { world: true }),
  fact("sputnik", "invention", "4 OCT 1957", null, ["Premier satellite artificiel","L'Union soviétique lance Spoutnik 1."], ["First artificial satellite","The Soviet Union launches Sputnik 1."], "Communiqué de l'agence Tass, 5 octobre 1957", { world: true }),
  fact("moon", "invention", "21 JUL 1969", null, ["Premiers pas sur la Lune","Neil Armstrong et Buzz Aldrin, de la mission Apollo 11, sont suivis en direct à la télévision."], ["First steps on the Moon","Neil Armstrong and Buzz Aldrin, of the Apollo 11 mission, are watched live on television."], "NASA, Apollo 11 Mission Report, 1969", { major: true, world: true }),
  fact("microcomputer", "invention", "1973", null, ["Micro-ordinateur","Le Micral N, conçu en France, est l'un des tout premiers."], ["Microcomputer","The Micral N, designed in France, is one of the very first."], "Micral N, société R2E, 1973", { world: true }),
  fact("smart-card", "invention", "25 MAR 1974", null, ["Carte à puce","Roland Moreno dépose son premier brevet."], ["Smart card","Roland Moreno files his first patent."], "Brevet français de Roland Moreno, 25 mars 1974", { world: true }),
  fact("tgv", "invention", "27 SEP 1981", null, ["TGV","Le train à grande vitesse relie Paris à Lyon."], ["TGV high-speed train","The high-speed train links Paris and Lyon."], "Mise en service commercial de la ligne Paris-Lyon, 27 septembre 1981"),
  fact("web", "invention", "30 APR 1993", null, ["Le Web pour tous","Le CERN met le World Wide Web à la libre disposition du public."], ["The Web for everyone","CERN makes the World Wide Web freely available to the public."], "Déclaration du CERN, 30 avril 1993", { major: true, world: true }),
];

/** Où une personne, ou l'arbre, a vécu : départements et communes (sans accents ni majuscules). */
export interface HistoryArea {
  departments: ReadonlySet<string>;
  communes: ReadonlySet<string>;
  /** Tous les lieux connus sont hors de France : l'histoire de France ne concerne pas. */
  abroad: boolean;
}

/** Le fait s'est-il passé là où l'on regarde ? */
export function factConcerns(f: HistoryFact, area: HistoryArea, commune: string | null = null): boolean {
  if (commune) return area.communes.has(commune) && (f.departments.length === 0 || f.departments.some((d) => area.departments.has(d)));
  if (f.departments.length) return f.departments.some((d) => area.departments.has(d));
  return !area.abroad || f.world || f.category === "local";
}

/** « 1914-08-02 » ou « 1709-00-00 » : la fin d'une date incomplète est celle de son mois ou de son année. */
const lastDay = (sort: string) => sort.replace("-00-00", "-12-31").replace(/-00$/, "-31");

/** Le fait touche-t-il la période (clés de tri, bornes comprises) ? Une période sans fin court toujours. */
export function factDuring(f: HistoryFact, from: string, to: string): boolean {
  const end = f.endSort ?? (f.category === "regime" ? "9999" : f.sort);
  return f.sort <= lastDay(to) && lastDay(end) >= from;
}

/** Les années du fait : « 1709-1710 », « 1792 », « depuis 1958 ». */
export function factYears(f: HistoryFact, lang: "fr" | "en" = "fr"): string {
  const [from, to] = [f.sort.slice(0, 4), f.endSort?.slice(0, 4)];
  if (!to && f.category === "regime") return `${lang === "fr" ? "depuis" : "since"} ${from}`;
  return to && to !== from ? `${from}-${to}` : from;
}

/**
 * Les faits à dire d'une vie, sans en faire un cours d'histoire : les plus proches
 * d'abord (faits locaux, puis régionaux), puis guerres et crises, puis le reste.
 * Les régimes n'en sont pas, ni les inventions (notableInventions). Rendus dans l'ordre des dates.
 */
export function notableFacts(facts: readonly HistoryFact[], most: number): HistoryFact[] {
  const rank = (f: HistoryFact) => (f.category === "local" ? 0 : f.departments.length ? 1 : f.category === "war" || f.category === "crisis" ? 2 : 3);
  return facts
    .filter((f) => f.major && f.category !== "regime" && f.category !== "invention")
    .sort((a, b) => rank(a) - rank(b) || a.sort.localeCompare(b.sort))
    .slice(0, most)
    .sort((a, b) => a.sort.localeCompare(b.sort));
}

/** Quelques grandes inventions d'une vie, réparties du début à la fin, dans l'ordre des dates. */
export function notableInventions(facts: readonly HistoryFact[], most: number): HistoryFact[] {
  const all = facts.filter((f) => f.major && f.category === "invention").sort((a, b) => a.sort.localeCompare(b.sort));
  if (all.length <= most) return all;
  return Array.from({ length: most }, (_, i) => all[Math.floor(((i + 0.5) * all.length) / most)]!);
}
