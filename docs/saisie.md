# Saisie des fiches

Les propriétaires et les éditeurs modifient l'arbre ; les lecteurs consultent seulement.

## Créer une personne

Écran **Individus** → **+ Nouvelle personne** (au-dessus de la liste). Prénoms, nom, sexe, puis **Créer la fiche** : la fiche s'ouvre, prête à être complétée.

Les noms sont mis en forme automatiquement : nom en majuscules, prénoms avec une majuscule initiale (« jean pierre dupont » devient « Jean Pierre DUPONT »). Les mots à garder tels quels (particules, noms composés…) se règlent dans les préférences, rubrique **Exceptions** (voir [preferences.md](preferences.md)).

## Lire une fiche

La fiche s'ouvre **en lecture**, sur deux colonnes (une seule sur un écran étroit) :

- **à gauche**, la vie de la personne : ses événements, une ligne chacun (type, date, lieu, et à droite le nombre de sources 📖), puis ses sources, ses notes et ses recherches ;
- **à droite**, sa famille : parents, frères et sœurs, puis chaque union avec le conjoint, les événements du couple et les enfants (→).

Un clic sur un événement le déplie : date complète (avec l'équivalent républicain ou grégorien), lieu complet, détails, sources citées. Un second clic le replie. Le survol de la date ou du lieu donne aussi la version complète. Un petit point indique l'état de l'événement : plein en sarcelle s'il est complet, orange s'il reste à compléter, vide s'il n'est pas renseigné.

La **pastille orange** à côté du nom compte les recherches à faire et les corrections à vérifier de la personne ; elle apparaît aussi dans la liste.

Dans la liste, la **barre A à Z** mène directement aux noms de famille qui commencent par une lettre.

## Modifier une fiche

Le bouton **Modifier**, en haut à droite, fait apparaître toutes les commandes de saisie ; **Terminer** revient en lecture (il faut d'abord enregistrer ou annuler un formulaire ouvert). En mode Modifier, le crayon ✎ ouvre le formulaire de l'élément :

- **à côté du nom** : identité (prénoms, nom, surnom, sexe, qualité), étiquettes (père ou mère introuvable, sans descendance…), fiche terminée, fiche privée. C'est aussi là qu'on **supprime la fiche** ;
- **à côté d'un événement** : l'événement ;
- **à côté d'une note** : la note.

### Les professions

Une personne peut exercer plusieurs métiers au cours de sa vie : **+ Ajouter une profession** (en mode Modifier) en ajoute un, autant de fois que nécessaire. Seul le nom du métier est demandé ; la date, le lieu et la source sont facultatifs. Chaque profession est une ligne de la vie de la personne (« Profession : Laboureur »), et toutes apparaissent sous le nom, en haut de la fiche (« Laboureur, Cultivateur »). Les professions datées sont rangées à leur date, les autres en fin de liste.

À l'import d'un fichier GEDCOM, chaque profession (balise OCCU) devient ainsi une ligne, datée ou non.

### La photo

En mode Modifier, l'icône photo sous le rond des initiales permet de choisir une image (JPEG, PNG ou WebP, 10 Mo au maximum) pour illustrer la personne. Elle remplace les initiales ; un clic dessus l'ouvre en grand. On peut la changer ou la retirer : retirer la photo ne supprime pas le fichier, qui reste dans le dossier des médias, rangé dans `portraits/` sous le nom de la personne (`portraits/DUPONT_Jean-Pierre.jpg`).

Les boutons **+ Ajouter un événement** et **+ Ajouter une note** se trouvent sous chaque rubrique, et sous chaque union pour les événements du couple (mariage, contrat, divorce…).

Supprimer une fiche retire aussi ses événements, ses notes et ses liens avec les familles. Une confirmation est demandée ; en cas d'erreur, on revient en arrière en restaurant la sauvegarde de la nuit (Réglages → Sauvegardes).

## Les liens familiaux

Sur la fiche, les rubriques **Parents** et **Unions** proposent :

- **Ajouter le père**, **Ajouter la mère** : à la place du parent manquant ;
- **Ajouter un frère ou une sœur** : enfant des mêmes parents (même quand les parents sont inconnus) ;
- **Ajouter un conjoint** : crée une nouvelle union, avec son type (mariés, union libre, union) ;
- **Ajouter un enfant** : sous une union, enfant du couple ; **Ajouter un enfant (autre parent inconnu)** quand l'autre parent n'est pas connu.

Chaque fois, on choisit entre **Nouvelle personne** (prénoms, nom, sexe ; le nom de famille est proposé) et **Personne de l'arbre** (recherche par nom, sans tenir compte des accents). Pour un enfant, un frère ou une sœur, on précise la **filiation** : naturelle, adoption, placement, légitimation.

Le type d'union se change directement dans la liste en tête de chaque union.

L'icône ⛓ barrée à côté d'un parent, d'un conjoint, d'un enfant ou d'un frère **retire le lien** (après confirmation) ; la fiche de la personne n'est pas supprimée. Une union qui ne contient plus personne disparaît ; une union qui garde une seule personne est conservée si elle a encore des événements ou des notes (un mariage dont on a retiré le conjoint garde sa date et son lieu).

Stemma84 refuse :

- les boucles : une personne ne peut pas devenir son propre ancêtre (choisir son petit-fils comme père, par exemple) ;
- les doublons : le même couple deux fois, le même enfant deux fois dans un couple ;
- un second père ou une seconde mère dans une même famille.

## Les sources

Sous chaque événement, **+ Citer une source** ; sous les événements, **+ Citer une source pour la personne** (ce que la source dit de la personne sans être un événement : une signature, une parenté…). On choisit :

- **Nouvelle source** : le titre est proposé d'après l'événement et les personnes (« Acte de naissance - DUPONT Jean », « Acte de mariage - DUPONT Jean et MARTIN Marie ») et le type de source aussi (registre paroissial pour un baptême ou une sépulture, état civil pour une naissance…). On complète le dépôt d'archives (ou **+ Nouveau dépôt…** : nom, type, département), la cote, la ou les vues, le numéro d'acte, la date du document et le lien (permalien) ;
- **Source de l'arbre** : un même acte prouve souvent plusieurs choses (un acte de mariage donne aussi les parents des époux) ; on le retrouve par son titre, sa cote ou son dépôt.

Pour chaque citation, on précise :

- le **type de preuve** : directe (l'acte dit le fait), indirecte (le fait se déduit, un âge au décès donne une naissance approximative), négative (le fait n'est pas dans le registre), non évaluée ;
- la **fiabilité** de 0 (douteuse) à 3 (certaine), comme la balise GEDCOM QUAY ;
- **ce que dit la source** : numéro d'acte, page, âge déclaré…

Le crayon à côté d'une citation la modifie ou la retire (la source reste dans l'arbre). Le titre d'une source est un lien vers sa fiche dans l'écran **Sources**.

Une source citée compte pour la jauge : selon les préférences, un événement devient « complet » quand il a une date exacte, un lieu, une source (directe seulement, si on l'a choisi) et des recherches terminées.

### L'écran Sources

Toutes les sources de l'arbre, avec une recherche sur le titre, la cote et le dépôt, et le nombre de citations de chacune. La fiche d'une source montre ses détails, sa transcription, ses notes, et **Citée par** : chaque événement ou personne qui la cite, avec un lien vers la fiche. Le crayon ouvre tous les champs (certitude de la source, nature : original, copie, relevé ; auteur, classement personnel, transcription, source privée). **+ Nouvelle source** crée une source sans la citer tout de suite. Supprimer une source retire aussi toutes ses citations.

## Les dates

On tape la date comme on l'écrit ; sous le champ, Stemma84 montre ce qu'il a compris, ou « Date non comprise ».

| On tape | Stemma84 comprend |
|---|---|
| `12 mars 1825`, `1er mars 1825`, `12/03/1825`, `1825-03-12` | 12 mars 1825 |
| `mars 1825`, `03/1825` | mars 1825 |
| `1825` | 1825 |
| `vers 1890`, `v. 1890`, `env. 1890`, `~1890` | vers 1890 |
| `avant 1802`, `av. 1802` / `après 1802`, `ap. 1802` | avant / après 1802 |
| `estimé 1790`, `calculé 1790` | estimé / calculé 1790 |
| `entre 1790 et 1795` | entre 1790 et 1795 |
| `de 1820 à 1830`, `depuis 1820`, `jusqu'à 1830` | période |
| `13 frimaire an II`, `13 frimaire an 2`, `germinal an XI`, `an IV` | date républicaine |
| `5e jour complémentaire an III` | jour complémentaire (sans-culottide) |
| `vers an III`, `entre an II et an IV` | qualificatifs en républicain |

Avec des chiffres seulement, l'ordre jour/mois suit la préférence **Saisie → ordre de la date** (jour d'abord par défaut).

Une date républicaine est enregistrée telle quelle, dans son calendrier, et affichée avec son équivalent grégorien ; une date grégorienne de la période (22 septembre 1792 au 31 décembre 1805) est affichée avec son équivalent républicain. Le **convertisseur** se trouve dans **Outils**.

Les dates sont enregistrées au format GEDCOM (`ABT 1890`, `@#DFRENCH R@ 13 FRIM 2`) : on peut aussi les taper directement sous cette forme.

## Les lieux

Le champ **Lieu** propose les lieux déjà présents dans l'arbre. Un nom qui n'y figure pas crée un nouveau lieu (« Nouveau lieu : il sera ajouté à l'arbre »). Le même nom tapé deux fois donne le même lieu. La **précision du lieu** (hameau, rue, maison) reste propre à l'événement.

## Ce qui est enregistré à chaque modification

Chaque modification reçoit une date et un numéro de version, et est inscrite au journal des modifications (table `change_log`). C'est ce journal que lira la synchronisation hors ligne (voir [architecture.md](architecture.md)). Les suppressions sont des marquages, pour pouvoir être transmises aux autres appareils.
