# Interface

> **Style retenu (décembre 2026) : « clair et moderne »** — cartes blanches sur fond gris clair, une seule couleur d'accent (vert d'eau), icônes au trait (Tabler, licence MIT), cartes avec Leaflet et ses greffons markercluster et heat (licences BSD et MIT), mode automatique, clair ou sombre. Les couleurs sont toutes des variables en tête de [apps/web/src/styles.css](../apps/web/src/styles.css). Les trois autres styles proposés étaient « registre ancien », « tableau de bord sombre » et « arbre vivant ».

Décisions sur l'interface, validées sur maquettes en décembre 2026. Ce document sert de référence pour coder les écrans. Il dit ce qui a été décidé au départ : certains éléments n'ont pas été réalisés, ou l'ont été autrement (signalés plus bas). Pour les écrans tels qu'ils sont, voir [saisie.md](saisie.md).

## Le menu

À gauche, sur tous les écrans : Accueil, Individus, Arbre, Chronologie, Sources, Recensements, Médias, Lieux, puis les menus **Suivi** (Recherches, Entourage, Feuille de route, Dépouillements, Corrections, Propositions de l'IA, Messages de la famille, Historique des modifications) et **Outils** (Contrôle des données, Ménage, Import / export GEDCOM, Récit de famille, Prénoms, Calendrier républicain), et enfin Réglages. Il remplace les onglets prévus au-dessus de la liste des individus. Il se réduit à ses icônes.

## Écran principal (option A, inspirée de Heredis)

- **À gauche : la liste des individus**, avec une recherche qui filtre au fil de la frappe. Chaque ligne porte :
  - un repère de sexe ;
  - le nom, les prénoms et les années ;
  - une **jauge de trois barres** : naissance ou baptême (violet), mariage (jaune), décès (gris foncé). La **hauteur** de chaque barre donne l'état : quasi nulle si rien n'est saisi, à mi-hauteur si l'événement est saisi, pleine s'il est complet (date exacte, lieu, source, recherches terminées ; voir [preferences.md](preferences.md)) ;
  - une **coche** à la place de la jauge quand l'utilisateur a coché **Fiche terminée** (uniquement à la main, jamais automatiquement).
  - La liste se met à jour **immédiatement** quand une fiche change (défaut de Heredis à ne pas reproduire).
- **Au centre : la fiche** de la personne sélectionnée (voir ci-dessous).
- **À droite : la palette de navigation** (voir ci-dessous).
- **Passage à l'arbre** en un clic (bouton **Arbre complet**) ou une touche (A) : l'affichage complet s'ouvre, centré sur la personne.
- **En bas : une barre d'état** avec les totaux et la personne de référence. Pas réalisée : ces chiffres sont sur l'accueil.

## La fiche (inspirée de la saisie Heredis)

Ce qui suit est le projet de départ. La fiche réalisée se lit sur deux colonnes : événements, sources et notes à gauche, famille à droite. Chaque événement se déplie sur place ; les onglets et les deux volets n'ont pas été repris.

De haut en bas :

1. **Identité** : photo, NOM, prénoms, sexe, surnom (« dit… »), profession, titre ou qualité, signature (sait signer : oui, non, inconnu), case **Fiche terminée**.
2. **Onglets de la personne** : Parents (avec la filiation : naturelle, adoptée, légitimée…), Unions, Autres noms, Notes, Sources individuelles, Personnes liées.
3. **Événements**, en deux volets côte à côte :
   - à gauche, la **liste des événements** (type, date, âge à cette date) ;
   - à droite, le **détail de l'événement choisi**, en onglets :
     - **Détails** : date (avec le jour de la semaine), heure, lieu, précision du lieu (hameau, rue), description ou cause, événement privé, notes ;
     - **Sources** : les actes qui le prouvent, avec cote, vue et permalien ;
     - **Médias** : les images de l'acte ;
     - **Transcription** : l'image et le texte côte à côte ;
     - **Témoins** : témoins, parrain, marraine, déclarant, officiant, avec leur signature ;
     - **Recherches** : les recherches à faire liées à cet événement ;
     - **Carte**.

Ce qu'on améliore par rapport à Heredis : une police plus lisible, moins de cases vides affichées, et la fiche qui reste utilisable sur iPad (les deux volets d'événements passent l'un sous l'autre sur un écran étroit).

## La palette de navigation (à droite)

Pas réalisée sous cette forme. À la place : les proches cliquables sur la fiche, l'encart **Famille proche** (le mini-arbre ci-dessous), et les boutons Précédent et Suivant en haut de l'écran.

- **Boutons de déplacement** : père, mère, conjoint, enfant, et remonter ou descendre la lignée Sosa.
- **Onglets** : Favoris, Historique (personnes consultées récemment), Relations (grands-parents, parents, beaux-parents, conjoints, oncles et tantes, frères et sœurs, neveux et nièces, cousins, petits-enfants, autres liens), Dates.
- **Résumé** de la personne : numéro Sosa et génération, profession, naissance et décès.
- **Mini-arbre** : parents avec la date de leur mariage, la personne, ses conjoints et ses enfants. Un clic sur une case y va.

## Ajouts depuis la fiche et depuis l'arbre

Sur la personne affichée : ajouter un **père**, une **mère**, un **conjoint**, un **enfant**, un **frère ou une sœur**.

Un frère ou une sœur est rattaché aux mêmes parents que la personne, **même si ces parents ne sont pas encore connus** : une famille aux parents inconnus est créée, et les parents trouvés plus tard s'appliquent à toute la fratrie. (Heredis oblige à remonter au parent.)

## Saisie : règles et dictionnaires

Les noms, prénoms, professions et lieux sont mis en forme automatiquement et proposés pendant la frappe, à partir des dictionnaires de l'arbre et des catalogues livrés à l'installation. Détail dans [catalogues.md](catalogues.md).

## Étiquettes de la personne (comme Heredis)

À côté de **Fiche terminée**, des étiquettes à cocher : **Père introuvable**, **Mère introuvable**, **Sans descendance**, **Sans union**, **Personne secondaire**, **Marquée** (sélection temporaire), **Mort pour la France**. « Sans union » indique aussi à la jauge qu'aucun mariage n'est attendu. Le **suffixe** (Senior, Junior) et le **numéro personnel** prévus ne se saisissent pas encore sur la fiche.

## Notes

Une personne peut avoir **plusieurs notes**, listées à gauche de l'onglet Notes, le texte de la note choisie à droite :

- la **note individuelle** ;
- des **notes de recherche** (pistes, liens vers Gallica, arbres en ligne…) ;
- les **notes du couple**, une par union (« Note avec MARTIN Marie ») : la même note apparaît sur la fiche des deux conjoints.

Les liens dans les notes sont cliquables. Une note peut être privée.

## Fiche d'une source (inspirée de Heredis)

- Le **titre de la fenêtre** se compose tout seul : « Acte de décès - DUPONT Jean - AD30, 5 E 1234 ».
- **Champs** : type de source (état civil, paroissial, militaire, notarial, recensement, presse, autre), titre (prérempli « Acte de décès - NOM Prénom » d'après l'événement et la personne, modifiable), dépôt, cote, vue, numéro d'acte, document, date, nature (original, copie, relevé, transcription), auteur, lien permanent (avec un bouton pour l'ouvrir), classement personnel, **certitude** de 0 à 3, source privée.
- **Onglets** :
  - **Médias** : la visionneuse d'images (zoom, plusieurs pages « 1/3 », image privée) ;
  - **Transcription** : l'image et le texte côte à côte, l'image restant zoomable pendant la frappe ;
  - **Note** ;
  - **Utilisations** : ce que la source prouve (voir ci-dessous).
- **Aide au déchiffrage** : à faire avec l'IA par le MCP (proposition de lecture que l'utilisateur corrige).

## Catalogue des sources (inspiré du dictionnaire des sources de Heredis)

- Une **recherche** qui filtre au fil de la frappe, et des filtres : sources non utilisées, sources privées, par dépôt, par type, **sans cote**, **sans média**, **sans transcription**.
- Un **tableau triable** : titre, type, dépôt, cote, vue, nature, et des petites colonnes-indicateurs : note (N), transcription (T), média (M), privée (P).
- À droite, l'**aperçu** de la source choisie : ses champs et la miniature de son image.
- En bas, ses **utilisations** : « Utilisée 2 fois », avec pour chacune le type (événement, personne, union), le propriétaire, la date, le lieu, le commentaire et la **preuve** (directe : l'acte dit le fait ; indirecte : le fait est déduit, comme une naissance tirée d'un âge au décès).
- Actions : créer, modifier, supprimer (après confirmation). Dupliquer une source et fusionner deux sources étaient prévus et ne sont pas faits.

## Écran Corrections

- Statuts : **À corriger**, **En cours**, **Corrigée**, **Sans suite**. Les deux derniers ne comptent plus dans les corrections à faire.
- Quand l'IA a donné le statut, la ligne le dit : « Corrigée par … le … » ou « Sans suite, par … le … », avec la note qui l'explique et un bouton **Annuler**.

## Tableau de bord et statistiques (inspiré de Heredis)

Un écran d'accueil fait de **tuiles** que l'on ajoute, retire et range à son goût (bouton « + »), chacune avec un bouton « Détail » qui ouvre la liste correspondante. Une période (« entre 1601 et 2026 ») filtre l'ensemble.

**Tuiles de synthèse** : progression (commencé il y a…, dernière modification, nombre d'ancêtres il y a un mois et aujourd'hui) ; individus (total, ajoutés récemment, répartition par sexe) ; événements (naissances, baptêmes, décès, inhumations, unions) ; lieux (total, nuage des communes les plus citées, part des lieux placés sur la carte) ; sources (total, ajoutées récemment, sources sans média ni note) ; noms, prénoms, professions (total et nuage de mots, avec accès au dictionnaire) ; prénoms les plus originaux ; médias (utilisés et non utilisés) ; anniversaires à venir des personnes vivantes ; éphéméride.

**Graphiques** : naissances et décès par période ; origine des ancêtres par région ; âge moyen à la première union, hommes et femmes, par période ; **dénombrement des ascendants** par génération (trouvés et distincts, ce qui montre les implexes) ; noms les plus courants ; différence d'âge entre conjoints par période.

**Tuiles propres à Stemma84**, tirées du suivi des recherches : recherches à faire par département et par dépôt, événements non sourcés par génération, corrections en attente, état de la dernière sauvegarde.

Les anniversaires et toute tuile qui touche aux personnes vivantes ne sont montrés qu'au propriétaire, aux éditeurs, et aux lecteurs à qui l'on montre les personnes vivantes.

## Vue arbre

Navigation : **un clic** ouvre la fiche à côté sans déplacer l'arbre (bouton **Centrage auto** pour qu'il centre aussi), **un double-clic ouvre** sa fiche. Zoom et déplacement libres, à la souris comme au doigt (iPad). **Personne précédente** revient à celle qui était au centre avant, sans quitter l'arbre.

Huit vues, au choix : **Ascendants**, **Sablier**, **Descendants**, **Compact**, **Éventail**, **Parenté**, **Frise** et **Affichage complet** (voir [saisie.md](saisie.md#les-vues-de-larbre)). Deux d'entre elles ont été dessinées dès le départ :

### Ascendants, en cartes (inspiré de Heredis)

- Une carte par personne : photo, ou silhouette selon le sexe ; NOM puis prénoms ; dates de naissance (N) et de décès (D).
- La **date du mariage** dans un bandeau sous le couple.
- Les parents inconnus apparaissent en **cases en pointillés « + »** : un clic pour les créer.
- La personne centrale est agrandie ; son conjoint est à côté d'elle, ses frères et sœurs sur la même ligne, ses enfants en dessous.
- Sous la personne centrale : le nombre de conjoints (passer de l'un à l'autre) et un bouton pour ajouter un enfant.
- Conjoints apparentés : trait double ; croisement entre deux branches : tirets ; personne présente plusieurs fois : « ×2 » ; jumeaux : un même départ de trait. Toujours un texte ou une forme avec la couleur ; masquables dans les réglages. Une légende repliable, en haut à gauche du dessin, n'explique que ce que la vue contient (`TreeLegend.tsx`).

### Compact (inspiré de MyFamilyTree)

- Tout l'arbre visible d'un coup : une petite icône par personne, colorée selon le sexe.
- Sous le nom : naissance et décès avec **l'âge au décès**, et le lieu abrégé (« Commune (30) » plutôt que la chaîne complète du GEDCOM).
- Le **lien de parenté avec la personne de référence** (« 4 × arrière-grand-père », « oncle », « épouse du père ») ; la personne de référence est marquée d'une étoile.
- La date et le lieu du mariage sur le trait qui relie le couple.

Toutes les vues suivent le mode clair ou sombre.

## Plusieurs arbres

Réglages → **Arbres** : liste, ajout, nom, suppression (confirmée en tapant le nom, et réversible). La liste de choix dans la barre du haut n'apparaît qu'à partir de deux arbres, pour ne rien ajouter à qui n'en a qu'un. Le nom de l'arbre est aussi dans le titre de l'onglet du navigateur.

## L'aide intégrée

Chaque écran a, à côté de son titre, un petit bouton **?** qui ouvre l'aide de la page : à quoi elle sert et, étape par étape, comment faire. Dans les réglages, l'aide suit l'onglet ouvert. La fiche d'une personne et celle d'une source ont la leur. Les textes sont dans `apps/web/src/help/help-fr.ts` (et `help-en.ts` pour l'anglais : la vérification des types échoue s'il y manque un texte).
