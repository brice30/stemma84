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

- **Nouvelle source** : le titre est calculé d'après l'événement et les personnes (« Acte de naissance - DUPONT Jean », « Acte de mariage - DUPONT Jean et MARTIN Marie », voir « Le titre des sources » plus bas) et le type de source aussi (registre paroissial pour un baptême ou une sépulture, état civil pour une naissance…). On complète le dépôt d'archives (ou **+ Nouveau dépôt…** : nom, type, département), la cote, la ou les vues, le numéro d'acte, la date du document et le lien (permalien) ;
- **Source de l'arbre** : un même acte prouve souvent plusieurs choses (un acte de mariage donne aussi les parents des époux) ; on le retrouve par son titre, sa cote ou son dépôt.

Pour chaque citation, on précise :

- le **type de preuve** : directe (l'acte dit le fait), indirecte (le fait se déduit, un âge au décès donne une naissance approximative), négative (le fait n'est pas dans le registre), non évaluée ;
- la **fiabilité** de 0 (douteuse) à 3 (certaine), comme la balise GEDCOM QUAY ;
- **ce que dit la source** : numéro d'acte, page, âge déclaré…

Le crayon à côté d'une citation la modifie ou la retire (la source reste dans l'arbre). Le titre d'une source est un lien vers sa fiche dans l'écran **Sources**.

Une source citée compte pour la jauge : selon les préférences, un événement devient « complet » quand il a une date exacte, un lieu, une source (directe seulement, si on l'a choisi) et des recherches terminées.

### L'écran Sources

Toutes les sources de l'arbre, avec une recherche sur le titre, la cote et le dépôt, et le nombre de citations de chacune. La fiche d'une source montre ses détails, sa transcription, ses notes, et **Citée par** : chaque événement ou personne qui la cite, avec un lien vers la fiche. Le crayon ouvre tous les champs (certitude de la source, nature : original, copie, relevé ; auteur, classement personnel, transcription, source privée). **+ Nouvelle source** crée une source sans la citer tout de suite. Supprimer une source retire aussi toutes ses citations.

### Le titre des sources

Les titres suivent une même forme : **« Acte de naissance - DUPONT Jean Pierre »**, « Acte de mariage - DUPONT Jean et MARTIN Marie ». Ils sont calculés et tenus à jour automatiquement :

- **le document** (acte de naissance, de baptême, de mariage, de décès, de sépulture, recensement, registre matricule, testament…) est lu dans le titre, en reconnaissant les façons courantes de l'écrire (« Baptême », « Acte de décés », « Enterrement ») et en les remettant au format standard. C'est le titre qui dit ce qu'est l'acte : un acte de baptême cité pour prouver une naissance reste un acte de baptême. Si le titre ne le dit pas, le document est déduit de l'événement cité ;
- **les personnes** sont celles de l'événement qui correspond au document (le baptême pour un acte de baptême, le mariage pour un acte de mariage, les deux époux), avec leur nom tel qu'il est écrit sur leur fiche. Corriger un nom ou un prénom corrige donc les titres de ses sources.

Une source dont on ne peut pas déduire le document (citée seulement sur un événement « divers » ou sur une personne) garde son titre.

Au premier recalcul, l'ancien titre est gardé et affiché dans la fiche de la source, sous **Titre d'origine** : rien n'est perdu (une cote ou un numéro de page écrits dans un titre importé, par exemple). Les titres de toute la base sont mis au format standard au démarrage du serveur et après chaque import GEDCOM.

Pour écrire un titre à soi, décochez **Titre automatique** dans le formulaire de la source : ce titre n'est plus jamais modifié. Recocher la case revient au titre standard.

### Les images de l'acte

Dans la fiche d'une source, **Ajouter des images** joint la photo ou le scan de l'acte : JPEG, PNG, WebP ou PDF, 30 Mo au maximum par fichier, plusieurs à la fois si besoin (recto et verso, plusieurs vues). Chaque fichier est copié dans le dossier des médias, rangé et renommé automatiquement d'après la source : dépôt, cote, vue, type d'acte et personnes de l'événement qui correspond au titre (`naissances/AD30/AD30_5E1234_0071_naissance_DUPONT_Jean-Pierre.jpg`, voir [nommage-des-medias.md](nommage-des-medias.md)). Il vaut donc mieux citer la source et remplir le dépôt, la cote et la vue **avant** d'ajouter l'image. Le nom d'origine du fichier est conservé dans la base. Une même image n'est pas ajoutée deux fois à une source.

Un clic sur une vignette ouvre la **visionneuse** : l'image en grand, la transcription à côté (en dessous sur un téléphone). La loupe, ou un double-clic sur l'image, passe en taille réelle pour lire les détails, en faisant défiler l'image ; les flèches (boutons ou clavier) passent d'une image à l'autre, Échap ferme. Les PDF s'ouvrent dans un nouvel onglet.

La corbeille d'une vignette retire l'image de la source ; le fichier reste dans le dossier des médias.

## L'arbre

L'écran **Arbre** s'ouvre sur l'**individu principal** (le Sosa 1, voir plus bas). Il montre une carte par personne autour de la personne centrale : ses ancêtres au-dessus (de 1 à 15 générations, au choix, et le choix est retenu), ses frères et sœurs à sa gauche, son conjoint à sa droite et leurs enfants en dessous. Chaque carte porte la photo ou les initiales, le NOM, les prénoms, la naissance (N) et le décès (D). La date et la commune du mariage figurent dans un bandeau sous chaque couple.

- **Un clic** sur une carte centre l'arbre sur cette personne ; **un double-clic** ouvre sa fiche (le bouton « Ouvrir la fiche » fait de même au clavier).
- On **déplace** l'arbre en le faisant glisser, à la souris ou au doigt, et on **zoome** à la molette, en pinçant ou avec les boutons − et + ; le troisième bouton montre tout l'arbre.
- Plus on monte, plus les cartes sont petites : pleines jusqu'aux arrière-grands-parents, puis avec les seules années (générations 5 et 6), puis avec le nom seul. À l'ouverture, tout l'arbre tient à l'écran, même sur 10 générations ou plus ; on zoome pour lire, et le survol d'une carte affiche le nom et les années.
- Une petite flèche en haut d'une carte signale que ses parents sont connus : un clic sur la carte fait monter l'arbre.
- Pour le propriétaire et les éditeurs, les parents inconnus apparaissent en **cases « + » en pointillés** (sur deux générations) : un clic ouvre le formulaire pour créer la personne ou choisir quelqu'un de l'arbre. Les boutons « Ajouter un enfant » et « Ajouter un conjoint » sont au-dessus de l'arbre.
- Quand la personne a eu plusieurs unions, une liste choisit celle dont on voit le conjoint et les enfants.
- Après avoir navigué, le bouton **Individu principal** recentre l'arbre sur lui.
- Depuis une fiche, le bouton **Arbre** ou la **touche A** ouvre l'arbre centré sur la personne. Par le menu, l'arbre part toujours de l'individu principal (ou de la première personne de la liste tant qu'il n'est pas choisi).

### L'éventail

Le bouton **Éventail**, en haut de l'arbre, remplace les cartes par un éventail des ancêtres : la personne centrale au milieu, chaque génération sur un anneau, le père à gauche de la mère. C'est la façon de voir **10 générations et plus** d'un coup.

- Les quatre lignées (grand-père et grand-mère paternels, grand-père et grand-mère maternels) ont chacune leur couleur.
- Sur les quatre premiers anneaux, le nom, les prénoms et les années suivent l'arc ; au-delà, le texte part du centre et rapetisse avec la place disponible. Le survol d'une case donne son **numéro Sosa**, le nom et les années.
- L'**ouverture** se règle : 180° (demi-cercle), 240° ou 360° (cercle complet). Le choix Cartes / Éventail et l'ouverture sont retenus.
- Mêmes gestes que pour les cartes : clic pour centrer, double-clic pour ouvrir la fiche, glisser et zoomer. Les cases en pointillés sont les parents inconnus : un clic pour les ajouter.

### L'individu principal

C'est la personne dont on compte les ancêtres (Sosa 1), en général soi-même. Le propriétaire le choisit soit dans l'arbre, avec le bouton **Définir comme individu principal** quand la personne est au centre, soit dans la tuile **Ancêtres** du tableau de bord. Son nom porte alors l'étiquette « individu principal » en haut de l'arbre.

L'affichage « compact », où tout l'arbre tient d'un coup, viendra plus tard (voir [interface.md](interface.md)).

## Le tableau de bord

L'écran **Accueil**, ouvert à la connexion, résume l'arbre :

- des **tuiles** : individus (dont ajoutés ces 30 jours, répartition par sexe), ancêtres de l'individu principal (aujourd'hui et il y a un mois), événements, sources (dont celles sans image, transcription ni note), lieux (part placée sur la carte), médias utilisés ou non, recherches et corrections ouvertes, état de la dernière sauvegarde (propriétaire seulement). Le lien **Détail** ouvre l'écran correspondant ;
- **naissances et décès par quart de siècle**, en barres, avec les chiffres au survol et un tableau dépliable ;
- **ascendants par génération** : places possibles, trouvées et personnes distinctes ; l'écart entre trouvés et distincts montre les implexes ;
- **actes sourcés par génération** d'ancêtres directs ;
- **âge moyen à la première union**, hommes et femmes, par demi-siècle ;
- **recherches à faire par département**, **noms**, **prénoms**, **professions** et **communes** les plus fréquents ;
- les **anniversaires** des 30 prochains jours (personnes sans décès connu nées il y a moins de 110 ans ; propriétaire et éditeurs seulement) et l'**éphéméride** : ce qui s'est passé dans l'arbre un jour comme aujourd'hui.

Tuiles déplaçables et filtre par période viendront plus tard (voir [interface.md](interface.md)).

## Les recherches et les corrections

Deux écrans servent au suivi, comme un tableur, mais reliés à l'arbre.

### Les recherches à faire

L'écran **Recherches** liste ce qu'il reste à trouver : priorité (1 urgente à 5 « un jour »), numéro Sosa, personne, acte, date attendue, commune, département, registre et vue estimée, statut. Le formulaire ajoute la fiabilité du registre, un repère, un lien vers les archives en ligne, ce qu'il faudra comparer sur l'acte, la cote trouvée et des notes.

- Un **clic sur le titre d'une colonne** trie le tableau ; un second clic inverse l'ordre.
- Les **pastilles de statut** (À faire, En cours, Trouvé, Introuvable) filtrent les lignes ; par défaut, seules les recherches à faire et en cours sont montrées. Deux listes filtrent par acte et par département, et la zone de recherche cherche dans les noms, communes, registres et notes.
- Le **statut se change directement dans le tableau** ; le crayon ouvre la ligne pour la modifier ou la supprimer. Le nom de la personne ouvre sa fiche.
- **Créer les recherches des actes sans source** prépare d'un coup une recherche « à faire » pour chaque acte (naissance, baptême, mariage, décès, inhumation, recensement, matricule, testament…) qui n'a **aucune source**, **aucune recherche** du même acte pour la même personne ou le même couple, et dont les recherches ne sont pas marquées **terminées**. La date, la commune et le département de l'événement sont repris. Le nombre est annoncé avant de créer ; relancer plus tard ne crée que ce qui manque.

Les recherches importées d'un GEDCOM Heredis apparaissent ici avec l'origine « Import GEDCOM ».

### Les corrections

L'écran **Corrections** note les erreurs et anomalies à vérifier : personne, ce qui est concerné, problème, correction proposée, référence qui l'appuie, façon dont elle a été vérifiée, statut (À corriger, En cours, Corrigée, Sans suite). Tri, filtres et modification fonctionnent comme pour les recherches.

Les recherches et corrections ouvertes comptent dans la **pastille** de la fiche de la personne. Le lecteur voit les deux tableaux sans pouvoir les modifier.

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
