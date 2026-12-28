/**
 * Jour de la fête d'un prénom, d'après le calendrier français usuel (celui des
 * almanachs), complété de prénoms anciens et de formes féminines.
 *
 * Un prénom peut avoir plusieurs fêtes selon les régions et les époques : une
 * seule est donnée, la plus courante. Un prénom sans fête connue n'en a pas,
 * plutôt qu'une date devinée. Chaque prénom n'apparaît qu'une fois (vérifié
 * par test/given-names.test.ts).
 */
import { fold } from "@stemma84/core";

/** Un mois par entrée ; dans chacune, « jour prénoms », les jours séparés par des points-virgules. */
const MONTHS = [
  // Janvier
  `2 Basile; 3 Geneviève Ginette; 4 Odilon; 5 Édouard Émilienne; 6 Mélaine Melchior Balthazar Tiphaine; 7 Raymond Raymonde Virginie Cédric;
   8 Lucien Lucienne Peggy; 9 Alix Pauline; 10 Guillaume Guillemette; 11 Paulin Hortense; 12 Tatiana Tania; 13 Yvette Hilaire; 14 Nina;
   15 Rémi Rémy; 16 Marcel; 17 Roseline; 18 Prisca; 19 Marius; 20 Sébastien Sébastienne Bastien Fabien Fabienne; 21 Agnès; 22 Vincent; 23 Barnard;
   26 Paule Paulette Timothée Tite Mélanie; 27 Angèle Angélique; 29 Gildas; 30 Martine; 31 Marcelle`,
  // Février
  `1 Ella; 3 Blaise Oscar Anatole; 4 Véronique; 5 Agathe; 6 Gaston Dorothée Vaast; 7 Eugénie; 8 Jacqueline; 9 Apolline Apollonie Appoline;
   10 Arnaud Scholastique; 11 Héloïse; 12 Félix Eulalie; 13 Béatrice; 14 Valentin; 15 Claude Claudine Claudette Georgette; 16 Julienne;
   17 Alexis; 18 Bernadette; 19 Gabin; 20 Aimée; 22 Isabelle; 23 Lazare Polycarpe; 24 Modeste; 25 Roméo; 26 Nestor; 27 Honorine;
   28 Romain Antoinette; 29 Auguste`,
  // Mars
  `1 Aubin; 3 Guénolé Cunégonde; 4 Casimir; 5 Olive Olivia; 6 Colette; 7 Félicité Perpétue; 9 Françoise Francine France; 10 Vivien; 11 Rosine;
   12 Justine; 13 Rodrigue; 14 Mathilde; 15 Louise; 16 Bénédicte; 17 Patrick Patrice Patricia; 18 Cyrille Cyril;
   19 Joseph Josèphe Joséphine Josette Josiane José; 20 Herbert; 21 Clémence; 22 Léa; 23 Victorien; 25 Humbert; 26 Larissa; 27 Habib;
   28 Gontran; 29 Gladys Gwladys; 30 Amédée; 31 Benjamin`,
  // Avril
  `1 Hugues Hugo Huguette; 2 Sandrine; 3 Richard; 4 Isidore; 5 Irène; 6 Marcellin; 8 Julie; 9 Gautier Gauthier; 10 Fulbert; 11 Stanislas;
   12 Jules; 13 Ida; 14 Maxime; 15 Paterne; 17 Anicet; 18 Parfait; 19 Emma; 20 Odette; 21 Anselme; 22 Alexandre Alexandra; 23 Georges; 24 Fidèle;
   25 Marc; 26 Alida; 27 Zita; 28 Valérie; 30 Robert Roberte`,
  // Mai
  `1 Jérémie Florine Jérémy; 2 Boris Athanase Zoé; 3 Philippe; 4 Sylvain Florian; 5 Judith Ange; 6 Prudence; 7 Gisèle; 8 Désiré Désirée; 9 Pacôme;
   10 Solange; 11 Estelle Mamert; 12 Achille Pancrace Nérée; 13 Rolande Servais Maël; 14 Matthias Aglaé; 15 Denise; 16 Honoré;
   17 Pascal Pascale; 18 Éric Corinne; 19 Yves Yvon Yvonne Célestin; 20 Bernardin; 21 Constantin; 22 Émile Rita; 23 Didier; 24 Donatien Rogatien;
   25 Sophie; 26 Bérenger; 28 Germain; 29 Aymard; 30 Ferdinand Jeanne Jeannine Jeannette; 31 Pétronille Perrine Perrette`,
  // Juin
  `1 Justin; 2 Blandine; 3 Kévin; 4 Clotilde; 5 Igor Boniface; 6 Norbert; 7 Gilbert; 8 Médard; 9 Diane; 10 Landry; 11 Barnabé; 12 Guy;
   13 Antoine; 14 Élisée Valère; 15 Germaine; 16 Régis Cyr Ferréol; 17 Hervé; 18 Léonce; 19 Romuald Gervais Protais; 20 Silvère;
   21 Rodolphe Aloïs Gonzague; 22 Alban; 23 Audrey; 24 Baptiste; 25 Prosper Éléonore Salomon; 26 Anthelme; 27 Fernand Fernande; 28 Irénée;
   29 Pierre Paul Pierrette; 30 Martial Adolphe`,
  // Juillet
  `1 Thierry Esther; 2 Martinien; 3 Thomas Tom; 4 Florent Berthe; 6 Mariette; 7 Raoul; 8 Thibaut Thibault Edgar; 9 Amandine Hermine; 10 Ulrich;
   11 Benoît Olga; 12 Olivier; 13 Henri Henriette Joël Joëlle Enzo Eugène; 14 Camille; 15 Donald Bonaventure Vladimir; 16 Elvire Carmen;
   17 Charlotte Caroline Carole Arlette Marcelline; 18 Frédéric Frédérique Arnould; 19 Arsène; 20 Marina Marine Élie; 21 Victor;
   22 Madeleine Magdeleine Magdelaine Magali; 23 Brigitte; 24 Christine Christiane Christelle; 25 Jacques Valentine; 26 Anne Anna Annette Annick Anaïs Annie Joachim;
   27 Nathalie; 28 Samson; 29 Marthe; 30 Juliette; 31 Ignace`,
  // Août
  `1 Alphonse Alphonsine; 2 Julien Eusèbe; 3 Lydie; 5 Abel; 6 Octavien; 7 Gaétan; 8 Dominique; 9 Amour; 10 Laurent Laurence Philomène Laura;
   11 Claire Clara Suzanne Gilberte; 12 Clarisse; 13 Hippolyte Radegonde; 14 Évrard; 15 Marie Maria Marion Myriam Maryse Mireille Alfred; 16 Armel Armelle Roch;
   17 Hyacinthe; 18 Hélène Laetitia; 19 Eudes; 20 Bernard Philibert Samuel; 21 Christophe Privat; 22 Fabrice Symphorien; 23 Rose Rosa;
   24 Barthélemy; 25 Louis Ludovic; 26 Natacha Césaire Zéphirin Zéphyrin; 27 Monique; 28 Augustin Augustine; 29 Sabine Sabrina;
   30 Fiacre; 31 Aristide`,
  // Septembre
  `1 Gilles Josué; 2 Ingrid; 3 Grégoire Grégory; 4 Rosalie Moïse Marin Iris; 5 Raïssa; 6 Bertrand Ève Eva Évelyne; 7 Reine Régine; 8 Adrien Adrienne; 9 Alain Omer;
   10 Inès Pulchérie; 11 Adelphe; 12 Apollinaire; 13 Aimé; 15 Roland Dolorès Nicomède; 16 Édith Cyprien Corneille Euphémie;
   17 Renaud Lambert Hildegarde; 18 Nadège Ariane Sonia Nadine; 19 Émilie Amélie; 20 Davy Eustache; 21 Matthieu Mathieu Déborah; 22 Maurice; 23 Constant;
   24 Thècle; 25 Hermann; 26 Côme Cosme Damien; 28 Venceslas; 29 Michel Michèle Michelle Mickaël Michaël Gabriel Gabrielle Raphaël; 30 Jérôme`,
  // Octobre
  `1 Thérèse; 2 Léger; 3 Gérard Blanche; 4 François Francis Franck; 5 Fleur Placide; 6 Bruno Foy; 7 Serge Gustave; 8 Pélagie; 9 Denis Sybille Sarah;
   10 Ghislain Ghislaine; 11 Firmin; 12 Wilfried; 13 Géraud; 14 Juste Calixte Céleste; 15 Aurélie; 16 Edwige Hedwige; 17 Baudouin; 18 Luc Lucas;
   19 René Renée; 20 Adeline Aline; 21 Céline Ursule; 22 Élodie Salomé; 24 Florentin; 25 Crépin Crépinien Daria; 26 Dimitri; 27 Émeline;
   28 Simon Simone Simonne Jude; 29 Narcisse; 30 Bienvenue; 31 Quentin Wolfgang`,
  // Novembre
  `3 Hubert; 4 Charles Aymeric; 5 Sylvie Zacharie; 6 Bertille Léonard; 7 Carine Karine Ernest Ernestine; 8 Geoffroy; 9 Théodore; 10 Léon Noé Léo Lionel;
   11 Martin; 12 Christian Émilien; 13 Brice; 14 Sidoine Sidonie; 15 Albert Alberte Albertine Léopold Malo Arthur;
   16 Marguerite Margot Gertrude; 17 Élisabeth Élise Hilda; 18 Aude Philippine; 19 Tanguy; 20 Edmond Edmonde Edmée Octave; 22 Cécile;
   23 Clément Clémentine; 24 Flora; 25 Catherine; 26 Delphine; 27 Séverin Séverine Astrid; 29 Saturnin; 30 André Andrée`,
  // Décembre
  `1 Florence Éloi; 2 Viviane Bibiane; 3 Xavier; 4 Barbara Barbe; 5 Gérald; 6 Nicolas Nicole; 7 Ambroise; 8 Elfried; 9 Léocadie; 10 Romaric;
   11 Daniel Danielle; 12 Corentin Chantal; 13 Lucie Aurore Jocelyne; 14 Odile; 15 Ninon; 16 Alice Adélaïde; 17 Gaël Judicaël; 18 Gatien Briac; 19 Urbain;
   20 Abraham Théophile; 22 Gratien; 23 Armand; 24 Adèle; 25 Noël Noëlle Emmanuel Emmanuelle; 26 Étienne Stéphane Stéphanie; 27 Jean Yann;
   28 Gaspard; 29 David; 30 Roger; 31 Sylvestre Colombe`,
];

/** Tous les couples prénom et jour (« MM-JJ »), dans l'ordre du calendrier. */
export const FEASTS: { name: string; day: string }[] = MONTHS.flatMap((month, m) =>
  month.split(";").flatMap((entry) => {
    const [day = "", ...names] = entry.trim().split(/\s+/);
    return names.map((name) => ({ name, day: `${String(m + 1).padStart(2, "0")}-${day.padStart(2, "0")}` }));
  }),
);
const BY_NAME = new Map(FEASTS.map((f) => [fold(f.name), f.day]));

/** Le jour de la fête (« MM-JJ »), ou null si elle n'est pas connue. */
export const feastDay = (name: string): string | null => BY_NAME.get(fold(name)) ?? null;
