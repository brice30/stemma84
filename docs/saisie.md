# Saisie des fiches

*[English version](en/data-entry.md)*

Les propriétaires et les éditeurs modifient l'arbre ; les lecteurs consultent seulement. Un éditeur limité à une branche ne modifie que celle-ci (voir [Partager l'arbre avec la famille](#partager-larbre-avec-la-famille)).

## Créer une personne

Écran **Individus** → **+ Nouvelle personne** (au-dessus de la liste). Prénoms, nom, sexe, puis **Créer la fiche** : la fiche s'ouvre, prête à être complétée. Comme tout le monde est né, une **naissance** vide y est déjà : il reste à saisir la date et le lieu. Il en va de même pour un parent, un conjoint ou un enfant créé depuis une fiche.

Les noms sont mis en forme automatiquement : nom en majuscules, prénoms avec une majuscule initiale (« jean pierre dupont » devient « Jean Pierre DUPONT »). Les mots à garder tels quels (particules, noms composés…) sont listés sous « Exceptions de majuscules » dans [preferences.md](preferences.md#exceptions-de-majuscules).

## Lire une fiche

![La fiche d'une personne](images/fr/fiche.webp)

La fiche s'ouvre **en lecture**, sur deux colonnes (une seule sur un écran étroit) :

- **à gauche**, la vie de la personne : ses événements, une ligne chacun (type, date, lieu, et à droite le nombre de sources 📖), puis ses sources et ses notes ;
- **à droite**, sa famille : parents, frères et sœurs, puis chaque union avec le conjoint, les événements du couple et les enfants (→).

En bas à droite de la fiche, l'encart **Famille proche** reste visible pendant le défilement et montre un petit arbre : la personne en orange, ses parents au-dessus, ses frères et sœurs à côté, son conjoint et leurs enfants en dessous. Un clic ouvre la fiche du proche sans changer d'écran, et le mode Modifier reste actif. Il s'efface tant qu'un formulaire est ouvert, pour ne pas perdre la saisie. L'encart se replie d'un clic sur son titre ; le choix est retenu sur l'appareil. Sur un téléphone, il est replié au départ.

Les **recherches à faire** de la personne ont leur propre cadre, sous l'identité et au-dessus des deux colonnes, pour ne pas les confondre avec les notes.

Un clic sur un événement le déplie : date complète (avec l'équivalent républicain ou grégorien), lieu complet, détails, sources citées. Un second clic le replie. Le survol de la date ou du lieu donne aussi la version complète. Un petit point indique l'état de l'événement : plein en sarcelle s'il est complet, orange s'il reste à compléter, vide s'il n'est pas renseigné. Le **survol du point orange** dit ce qui manque : par exemple « À compléter : date exacte, lieu, source ». Les professions n'ont pas de point : un métier n'est jamais « à compléter ». Un acte sans permalien n'est pas compté comme incomplet pour autant : ce qui rend un acte complet se règle dans les préférences (date exacte, lieu, source, preuve directe, recherches terminées).

La **pastille orange** à côté du nom compte les recherches à faire et les corrections à vérifier de la personne ; elle apparaît aussi dans la liste.

Dans la liste, une fiche marquée **terminée** porte une pastille verte ✓ à la place des barres de complétude.

Dans la liste, la **barre A à Z** mène directement aux noms de famille qui commencent par une lettre.

## Modifier une fiche

Le bouton **Modifier**, en haut à droite, fait apparaître toutes les commandes de saisie ; **Terminer** revient en lecture (il faut d'abord enregistrer ou annuler un formulaire ouvert). Le mode Modifier **reste actif d'une fiche à l'autre** (en passant au père, à un enfant…) jusqu'à Terminer, le temps de la session du navigateur. Les lecteurs ne voient jamais ces commandes.

![La fiche en mode Modifier](images/fr/fiche-modifier.webp)

### Modifier sur place

En mode Modifier, la date et le lieu de chaque événement, le prénom et le nom en tête de fiche sont soulignés en pointillé : **un clic** les transforme en champ. **Entrée** enregistre, **Échap** annule, **Tab** enregistre et passe à la valeur suivante, et quitter le champ enregistre aussi. Une date illisible n'est pas enregistrée : le champ reste ouvert avec le message. Un lieu inconnu est créé, comme dans le formulaire. Une petite coche confirme l'enregistrement. Un événement sans date ni lieu montre « + date » et « + lieu ».

### Glisser pour modifier ou supprimer (tablette, téléphone)

Sur un écran tactile, au doigt ou au stylet (Apple Pencil compris), **faites glisser vers la gauche** la ligne d'un événement, une note ou une citation : deux boutons apparaissent à droite, **Modifier** (ouvre le formulaire) et **Supprimer**. Cela marche même hors du mode Modifier, pour qui a le droit de modifier l'arbre.

- Un **glissement court** laisse les boutons ouverts ; toucher ailleurs les referme. Une seule ligne est ouverte à la fois.
- Un **glissement long**, jusqu'au bord gauche, supprime directement.
- Après une suppression, l'élément disparaît et un bandeau **« … supprimé · Annuler »** reste quelques secondes en bas de l'écran. Sans annulation, la suppression part ensuite ; elle part aussi tout de suite si l'on supprime autre chose, change de fiche ou quitte la page. Supprimer un événement retire aussi ses citations ; retirer une citation garde la source dans l'arbre.
- Un mouvement surtout vertical fait défiler la fiche comme d'habitude, et rien ne démarre contre le bord gauche de l'écran, réservé au retour arrière de Safari.
- À la souris, rien ne change : le crayon ✎ reste le chemin habituel.

### Les formulaires

Le crayon ✎ ouvre le formulaire complet de l'élément :

- **à côté du nom** : identité (prénoms, nom, surnom, sexe, qualité) ;
- **sur la ligne d'un événement** : l'événement (sans avoir à le déplier) ;
- **à côté d'une note** : la note ;
- **à côté d'une citation** : la citation, et le dépôt, la cote, la vue et le n° d'acte de sa source (voir plus bas).

Le formulaire d'un événement montre d'abord l'essentiel : le type, la date (relue sous le champ), le lieu et, pour un nouvel événement, les images de l'acte. Le reste (précision du lieu, GPS, étiquettes, heure, état des recherches, détails, notes, case « privé », et le libellé sauf pour un événement « autre » ou une profession) est sous **Plus de détails**. Ce volet s'ouvre de lui-même quand l'un de ces champs est rempli (le nombre est indiqué), et reste ouvert d'une fois sur l'autre si on l'a laissé ouvert. Le curseur arrive dans la date pour un événement existant.

Au clavier, dans tous les formulaires de la fiche : **Entrée** enregistre, **Échap** annule (une confirmation est demandée si quelque chose a été tapé), **Ctrl+Entrée** enregistre depuis une zone de texte. À la fermeture, le curseur revient sur la commande qui avait ouvert le formulaire. Le bouton **Supprimer** est mis à part, sous les autres.

**Supprimer la personne** : le bouton rouge **Supprimer**, en haut de la fiche à côté de **Terminer**. Ses événements, ses notes et ses liens avec les familles sont retirés aussi. Une confirmation est demandée ; en cas d'erreur, on annule dans **Suivi → Historique des modifications**.

### Ajouter des événements

En tête des événements, des boutons proposent **ce qui manque** : **+ Naissance**, **+ Baptême**, **+ Décès**, **+ Inhumation** (un ondoiement vaut baptême, une crémation vaut inhumation), puis **+ Profession** et **+ Autre événement…** ; sous une union, **+ Mariage** tant qu'il n'est pas saisi. Le formulaire s'ouvre avec le type déjà choisi et le curseur dans la date. **Enregistrer et ajouter** (Maj+Entrée) enregistre et ouvre aussitôt un nouveau formulaire, pour saisir plusieurs événements à la suite.

Les **étiquettes** apparaissent sous le nom dès qu'on clique sur Modifier : Mort pour la France, père ou mère introuvable, sans descendance, fiche terminée, fiche privée… Un clic allume ou éteint une étiquette, et c'est enregistré tout de suite, sans formulaire.

### Âge dans l'acte

Beaucoup d'actes donnent l'âge de la personne : « décédé âgé de 52 ans », « l'époux âgé de 25 ans ». Cet âge a son propre champ, **Âge dans l'acte**, dans le formulaire de l'événement :
- **Où le trouver.** Pour un décès, une inhumation, un mariage, un contrat de mariage ou un recensement, le champ est à côté du lieu. Pour les autres événements, il est sous **Plus de détails**. Il n'y en a pas pour une naissance ni pour une profession.
- **Pour un couple.** Un événement de couple (mariage, contrat…) a deux champs : **âge de l'époux** et **âge de l'épouse**.
- **Comment l'écrire.** On l'écrit comme dans l'acte : « 35 ans », « 35 ans et 3 mois », « 8 jours », « 2 semaines », « un an et demi », « environ 40 ans », « moins d'un an », « trente et un ans », « mort-né ». Un nombre seul compte en années.
- **Ce qui n'est pas compris** (« majeur », « en bas âge ») est gardé tel quel.

**L'âge calculé.** Quand la date de naissance est connue (ou, à défaut, celle du baptême), Stemma84 calcule l'âge à la date de l'événement :
- **Deux dates précises au jour :** l'âge exact (« 34 ans », « 1 an et 3 mois », « 12 jours »).
- **Une date approximative :** les âges possibles (« 29 ou 30 ans », « 29 à 33 ans »), ou « environ 40 ans » pour une naissance « vers ».
- **Pas de calcul** pour la naissance et le baptême eux-mêmes, pour une succession, ni quand l'incertitude dépasse dix ans.

**À l'affichage.**
- Sur la ligne de l'événement, on lit l'âge de l'acte ou, à défaut, l'âge calculé, en italique et plus discret.
- L'événement déplié donne les deux.
- Dans le formulaire, l'âge calculé est proposé en grisé dans le champ vide (« calculé : 34 ans »).

**Âges qui ne concordent pas.** Si l'âge de l'acte s'écarte trop de l'âge calculé, un triangle orange le signale : plus de deux ans de moins, ou plus de trois ans de plus. Les actes anciens arrondissent souvent, d'où cette tolérance. C'est souvent le signe d'une erreur de date, ou d'une confusion avec un homonyme.

**Naissance estimée.** Quand une personne n'a ni naissance ni baptême datés, Stemma84 déduit sa naissance de l'âge écrit dans un acte. Cela peut être son propre acte, ou son âge au mariage. Par exemple, « décédé le 3 mai 1890, âgé de 52 ans » donne une naissance **vers 1837**. Elle apparaît en tête des événements, avec l'acte d'où elle vient :
- **Comment elle se calcule.** Un âge en années compte des années révolues : la personne est née entre 52 et 53 ans avant l'acte. On garde l'année du milieu. Un âge en mois ou en jours, avec un acte daté au jour, donne le jour.
- **Plusieurs âges.** S'il y en a plusieurs, l'acte daté au jour l'emporte, puis le plus ancien : l'âge d'un jeune marié est plus sûr que celui d'un vieillard.
- **Pas d'estimation** pour un âge « moins de » ou « plus de », un âge non compris, ou un acte daté trop vaguement.
- **L'enregistrer.** En mode Modifier, **Enregistrer comme naissance** crée l'événement Naissance avec une date « calculée » (`CAL 1837` en GEDCOM, ou `ABT` si l'âge était « environ »). L'estimation disparaît dès qu'une naissance ou un baptême est daté.

**GEDCOM.** Les âges sont lus et écrits avec la balise `AGE`, sous l'événement, ou sous `HUSB` et `WIFE` pour un mariage. GEDCOM ne connaît pas « environ » : « environ 40 ans » s'exporte en `40y`.

### Les professions

Une personne peut exercer plusieurs métiers au cours de sa vie : **+ Ajouter une profession** (en mode Modifier) en ajoute un, autant de fois que nécessaire. Seul le nom du métier est demandé ; la date, le lieu et la source sont facultatifs. Chaque profession est une ligne de la vie de la personne (« Profession : Laboureur »), et toutes apparaissent sous le nom, en haut de la fiche (« Laboureur, Cultivateur »). Les professions datées sont rangées à leur date, les autres en fin de liste.

**Un métier par ligne.** Plusieurs métiers tapés à la suite (« Menuisier, Cultivateur, Meunier ») donnent autant de professions : les suivantes reprennent la date, le lieu et les sources ; les détails et les notes restent sur la première. Séparent deux métiers : la virgule, le point-virgule, le tiret entre espaces, « / », « + » et « puis ». Restent entiers : « Sage-femme » (trait d'union), « Employé des postes et télégraphes » (« et »), « Domestique, chez un notaire » et « Gendarme, retraité » (une précision, pas un autre métier).

À l'import d'un fichier GEDCOM, chaque profession (balise OCCU) devient ainsi une ligne, datée ou non, séparée de la même façon.

### Les notes

Les notes se mettent en forme simplement. La petite barre au-dessus de la zone de saisie propose :
- **Gras** et **Italique** (aussi Ctrl+B et Ctrl+I, ou Cmd sur Mac et iPad) ;
- **Liste à puces** et **Liste numérotée** ;
- **Lien** : il demande l'adresse.

Ce que la barre ajoute reste lisible dans le texte, et on peut aussi le taper soi-même :

| On tape | On lit |
|---|---|
| `**mot**` | **mot** en gras |
| `*mot*` | *mot* en italique |
| `- élément` en début de ligne | une liste à puces |
| `1. élément` en début de ligne | une liste numérotée |
| `# Titre` en début de ligne | un intertitre |
| `[l'acte](https://…)` | un lien nommé « l'acte » |
| une adresse `https://…` seule | un lien, raccourci au nom du site (l'adresse complète au survol) |

Une ligne vide sépare deux paragraphes ; un simple retour à la ligne est gardé. Cette mise en forme vaut pour les notes d'une personne ou d'un couple, les notes d'un événement, d'une source et d'une recherche.

**Notes importées en HTML.** Heredis écrit ses notes en HTML. Elles s'affichent mises en forme, avec leurs listes, leur gras et leurs liens. À la première modification, la note est enregistrée sous la forme ci-dessus. Le HTML n'est jamais affiché tel quel : ni script, ni style, ni lien autre que `http` ou `https`. À l'export GEDCOM, une note part telle qu'elle est enregistrée (avec ses `**`, `-`, `[…](…)`), lisible dans n'importe quel logiciel.

Le bouton **+ Ajouter une note** se trouve sous chaque rubrique et sous chaque union.

### Le registre matricule

![Service militaire et description physique](images/fr/service-militaire.webp)

Un registre matricule (fiche du recrutement militaire) se range dans **deux notes** de la personne, à part des autres notes, sous la rubrique **Service militaire** de la fiche :

- la note **Service militaire** : classe, numéro matricule, bureau de recrutement, degré d'instruction, décision du conseil de révision, détail des services (incorporation, corps, grades, libération…), campagnes, blessures, décorations, localités successives ;
- la note **Description physique** : le signalement, c'est-à-dire cheveux, sourcils, yeux, front, nez, bouche, menton, visage, teint, taille, marques particulières.

En mode Modifier, **Registre matricule** ouvre un formulaire avec ces rubriques. S'il n'existe pas encore, il crée aussi l'événement **Service militaire** (date d'incorporation, lieu, corps d'affectation) ; la source « Registre matricule » se cite sur cet événement, avec ses images, comme pour un acte.

Chaque note reste un texte ordinaire, lisible dans n'importe quel logiciel et gardé tel quel par l'export GEDCOM : une rubrique par ligne, son nom en gras.

```
**Classe** : 1912
**Numéro matricule** : 1234
**Détail des services** :
Incorporé au 00e régiment d'infanterie le 10 octobre 1913.
Passé au 00e régiment d'infanterie le 2 mars 1915.
```

Une rubrique de plusieurs lignes se poursuit jusqu'à la rubrique suivante (ou une ligne vide). Une note dont le titre est déjà « Service militaire » ou « Description physique » (par exemple importée de Heredis) est reprise par le formulaire : les lignes qu'il ne sait pas ranger dans une rubrique sont gardées, à la fin. Les rubriques sont décrites dans [packages/core/src/military.ts](../packages/core/src/military.ts).

### La photo

En mode Modifier, l'icône photo sous le rond des initiales permet de choisir une image (JPEG, PNG ou WebP, 10 Mo au maximum) pour illustrer la personne. Elle remplace les initiales ; un clic dessus l'ouvre en grand. On peut la changer ou la retirer : retirer la photo ne supprime pas le fichier, qui reste dans le dossier des médias, rangé dans `portraits/` sous le nom de la personne (`portraits/DUPONT_Jean-Pierre.jpg`).

### Voir tous les documents d'une personne

En haut de la fiche, **Documents (5)** ouvre la visionneuse sur toutes les images des actes de la personne, du plus ancien au plus récent ; les actes sans date viennent à la fin. Le nombre est celui des actes qui ont au moins une image : un acte de deux pages compte pour un. Sans image, le bouton n'apparaît pas.

On y trouve les actes de ses événements et de ses unions, les sources de la personne, et les actes où elle est nommée : témoin, parrain ou marraine, acte notarié, recensement saisi par foyer. Chaque acte n'y est qu'une fois, même cité à plusieurs endroits. Tout suit les liens de la fiche et non les noms : deux homonymes ne se mélangent pas. L'acte d'un enfant n'y est pas, sauf si la personne y est reliée.

**Type d'acte**, dans la barre, ne garde que les naissances, les mariages, les recensements… La transcription de chaque acte est à côté, et qui peut modifier la corrige sur place.

Sous **Sources de la personne** et sous les sources d'un couple, chaque source montre aussi les vignettes de ses images. Un clic sur son titre ouvre la source.

### Joindre l'image d'un acte en le saisissant

Les images de l'acte font partie de l'événement. Déplié, un événement montre les vignettes des images de ses sources (un clic ouvre la visionneuse, un PDF s'ouvre dans un nouvel onglet), et une petite icône sur la ligne signale qu'il y en a. En mode Modifier, **Ajouter l'image de l'acte**, ou un fichier déposé sur l'événement déplié, range l'image dans la source citée (on choisit laquelle si l'événement en cite plusieurs). S'il n'en cite aucune, Stemma84 crée la source de l'acte (« Acte de naissance - DUPONT Jean », nature proposée selon l'acte, date reprise de l'événement), la cite sur l'événement et y range les fichiers, nommés comme décrit plus bas.

Le formulaire d'un nouvel événement a aussi un champ **Images de l'acte**, qui fait de même à l'enregistrement. **Choisir dans les médias**, à côté (et sur l'événement en mode Modifier), prend une image déjà dans l'arbre au lieu d'en envoyer une : voir plus bas. On complète ensuite la source (dépôt, cote, vue) depuis le crayon de la citation. Si un fichier est refusé (trop gros, format inconnu), l'événement reste enregistré et un message dit lequel.

Sous une union, **+ Ajouter une source** cite un acte pour le couple : s'il n'a qu'un événement (mariage, PACS…), la source est citée pour cet événement ; sinon, pour le couple.

### Fusionner deux personnes (doublon)

Quand une même personne a été saisie deux fois, on réunit les deux fiches, comme dans Heredis :

1. **Ouvrir la fusion** : sur la fiche, en mode Modifier, **Fusionner…**, puis choisir le doublon ; ou, dans **Outils → Contrôle des données**, onglet Doublons, **Fusionner** sur le doublon signalé. La fiche ouverte est la **personne 1** : elle reste. L'autre est la **personne 2** : elle disparaît. **Inverser 1 et 2** échange les rôles.
2. **Choisir détail par détail** : un tableau met les deux personnes face à face. Pour chaque détail qui diffère, on coche celui qu'on garde : prénoms, nom, surnom, sexe, qualité, suffixe, signature, numéro personnel, étiquettes, photo, numéro Sosa, cases (privée, mort pour la France, sans descendance…), et les événements qu'on n'a qu'une fois (naissance, baptême, décès, inhumation, crémation). Pour un événement, on peut aussi **garder les deux**. Rien n'est coché d'avance : tant qu'un détail n'est pas choisi, on ne peut pas continuer. Les détails identiques, ou vides d'un côté (sexe inconnu, case non cochée), sont repliés : la valeur remplie est gardée.
3. **Première confirmation** : le récapitulatif des choix et de ce qui passe de la personne 2 à la personne 1.
4. **Seconde confirmation** : **Oui, fusionner**.

Ce que fait la fusion :
- tout le reste de la personne 2 passe à la personne 1 : autres noms, événements, notes, sources citées, médias, recherches, corrections, rôles de témoin ou parrain, unions et parents ;
- le nom principal écarté, s'il diffère, devient un **autre nom** de la personne 1 (une orthographe n'est pas perdue) ;
- l'événement écarté donne ses sources, ses images et ses témoins à celui qu'on garde, et complète ce qui lui manque (date, lieu…) ; les détails, notes et causes différents sont mis à la suite, et l'événement reste **privé** si l'un des deux l'était ; deux événements identiques (même type, date et lieu) n'en font plus qu'un ;
- deux unions avec le même conjoint n'en font plus qu'une, avec tous les enfants, événements et notes ; un enfant compté deux fois dans une famille ne l'est plus qu'une fois ;
- si la personne 2 était l'individu principal, la personne 1 le devient, et les accès limités à sa branche partent de la personne 1.

La fusion est une seule modification de l'**Historique** (Suivi → Historique des modifications) : elle s'y annule comme les autres, et la personne 2 revient, avec son rôle d'individu principal et ses accès s'il y en avait. On ne fusionne pas une personne avec son conjoint, son parent ou son enfant. Pour fusionner deux parents en double, fusionnez d'abord les parents : leurs unions identiques se réunissent alors d'elles-mêmes.

## Les liens familiaux

Sur la fiche, les rubriques **Parents** et **Unions** proposent :

- **Ajouter le père**, **Ajouter la mère** : à la place du parent manquant ;
- **Ajouter un frère ou une sœur** : enfant des mêmes parents (même quand les parents sont inconnus) ;
- **Ajouter un conjoint** : crée une nouvelle union, avec son type (mariés, union libre, union) ;
- **Ajouter un enfant** : sous une union, enfant du couple ; **Ajouter un enfant (autre parent inconnu)** quand l'autre parent n'est pas connu.

Chaque fois, on choisit entre **Nouvelle personne** (prénoms, nom, sexe ; le nom de famille est proposé) et **Personne de l'arbre** (recherche par nom, sans tenir compte des accents). Pour un enfant, un frère ou une sœur, on précise la **filiation** : naturelle, adoption, placement, légitimation. Le sexe se choisit d'un clic (Homme, Femme, Inconnu) ; pour un conjoint, le sexe opposé à celui de la personne est proposé.

Pour une nouvelle personne, le formulaire demande aussi la **date et le lieu de naissance**, puis **de décès** ; pour un **conjoint** marié, en plus, la **date et le lieu du mariage**. Tout est facultatif. Si un événement est refusé (date illisible, par exemple), la personne reste ajoutée et un message le dit. Depuis une fiche, **Ajouter et ajouter un autre enfant** (**Ajouter et en ajouter un autre** pour un frère ou une sœur ; Maj+Entrée) enregistre et rouvre aussitôt le formulaire, pour saisir une fratrie à la suite.

Le type d'union se change directement dans la liste en tête de chaque union.

L'icône ⛓ barrée à côté d'un parent, d'un conjoint, d'un enfant ou d'un frère **retire le lien** (après confirmation) ; la fiche de la personne n'est pas supprimée. Une union qui ne contient plus personne disparaît ; une union qui garde une seule personne est conservée si quelque chose y est encore rattaché : événement, note, source, recherche ou correction (un mariage dont on a retiré le conjoint garde sa date et son lieu).

**Supprimer une union vide.** En mode Modifier, **Supprimer cette union** apparaît sous une union qui n'a qu'un conjoint, sans enfant ni rien de rattaché. Aucune personne n'est supprimée, et l'historique permet d'annuler. Supprimer une fiche en double retire aussi l'union qu'elle laisserait vide. Celles qui restaient d'avant sont dans **Outils → Contrôle des données**, onglet Liens de famille.

### Un enfant rattaché aux mauvais parents

1. Ouvrez la fiche de l'**enfant**, puis **Modifier**.
2. Sous **Parents**, cliquez sur **Détacher de ces parents**, puis confirmez.

L'enfant n'a plus de parents ; sa fiche, le couple, son mariage et ses autres enfants ne changent pas. Pour le rattacher aux bons parents, ouvrez la fiche de l'un d'eux et, sous la bonne union, **Ajouter un enfant** → **Personne de l'arbre**. On peut aussi le détacher depuis la fiche du père ou de la mère : l'icône ⛓ barrée à côté de son nom, dans la liste **Enfants** de l'union.

**Attention** : sur la fiche de l'enfant, l'icône ⛓ barrée à côté du père ou de la mère retire ce parent **du couple entier**. Tous les frères et sœurs le perdent aussi, et le couple n'a plus ce conjoint. Stemma84 le dit avant de le faire. Ne l'utilisez que si ce parent est faux pour toute la fratrie. En cas d'erreur, la modification s'annule dans **Suivi → Historique des modifications**.

Un bloc **Parents** resté vide (ni père, ni mère, ni frère ou sœur) n'est montré qu'en mode Modifier. **Détacher de ces parents** l'enlève, avec le mariage qui y serait resté sans époux ; pour retrouver ce mariage, annulez plutôt le retrait des parents dans l'historique.

Stemma84 refuse :

- les boucles : une personne ne peut pas devenir son propre ancêtre (choisir son petit-fils comme père, par exemple) ;
- les doublons : le même couple deux fois, le même enfant deux fois dans un couple ;
- un second père ou une seconde mère dans une même famille.

### Couples apparentés et croisements

Stemma84 cherche, pour chaque union, les **ancêtres communs** des deux conjoints. S'il en trouve, l'union porte le badge **« Apparentés, 6e degré »** ; un clic montre :

- le lien en clair (« cousins issus de germains ») ;
- le **degré civil** : le nombre de générations de l'un à l'ancêtre commun, plus celles de l'autre ;
- le **degré canonique** (celui des dispenses de l'Église) : la plus longue des deux branches ; si elles sont inégales, les deux sont dites, « du 2e au 3e degré » ;
- la **consanguinité des enfants** : pour chaque ancêtre commun et chaque chemin, (1/2) puissance (générations des deux côtés + 1), augmentée si l'ancêtre est lui-même issu d'un couple apparenté. Des cousins germains donnent 1/16, des cousins issus de germains 1/64 ;
- un schéma des deux lignées, **un par lien** quand le couple est apparenté de plusieurs façons. Les ancêtres des ancêtres communs ne sont pas recomptés.

Seuls les liens du sang connus dans l'arbre comptent : ni l'adoption, ni un même nom de famille. Deux DUPONT sans ancêtre commun connu ne sont pas signalés.

Un **croisement** est l'inverse : deux personnes toutes deux parentes de l'**individu principal**, mais pas entre elles. Exemple : l'oncle paternel de Jean DUPONT épouse une cousine germaine de sa grand-mère maternelle. L'union porte le badge **« Croisement »** ; un clic dit le lien de chacun.

Dans la liste des individus, **Montrer** ne garde que les **conjoints apparentés**, les personnes **issues d'un couple apparenté** ou les **naissances multiples**.

**N'afficher qu'une génération** : sous **Montrer**, la liste **Génération** ne garde que les ancêtres directs de l'individu principal à cette génération (1 : lui-même, 2 : ses parents, 5 : ses 16 arrière-arrière-grands-parents), dans l'ordre des numéros Sosa, avec le nombre de places trouvées. Un numéro qui manque dans la suite est un ancêtre à chercher. **Tous les ancêtres** les donne tous.

### Jumeaux, triplés…

Des enfants du **même couple**, aux dates de naissance **complètes** et à **un jour près** (naissances autour de minuit), sont signalés d'eux-mêmes : badge « Jumeaux », « Jumelles », « Triplés »… sur la fiche, dans la liste et sur les cartes de l'arbre. Les dates approximatives et les années seules sont ignorées, de même que deux enfants de même prénom et de même sexe, qui sont plutôt un doublon.

Sur la fiche, en mode Modifier, au-dessus des frères et sœurs :

- **Confirmer** : vous l'avez vérifié dans les actes ;
- **Écarter** : ce n'est pas une naissance multiple, Stemma84 n'en parlera plus ;
- **Remettre à « détecté »** : revient à ce que disent les dates ;
- **Naissance multiple…** : si une date manque, cochez les frères et sœurs nés en même temps ; **Retirer** l'annule.

Ce choix figure dans l'historique et se synchronise. Il n'est pas écrit dans l'export GEDCOM, qui n'a pas de balise pour cela : les dates de naissance, elles, y sont.

## Les sources

Sur la ligne d'un événement sans source, en mode Modifier, **+ Source** (repéré en orange) ouvre aussitôt la citation ; l'événement déplié, **+ Citer une source** fait de même ; sous les événements, **+ Citer une source pour la personne** (ce que la source dit de la personne sans être un événement : une signature, une parenté…). On choisit :

- **Nouvelle source** : le titre est calculé d'après l'événement et les personnes (« Acte de naissance - DUPONT Jean », « Acte de mariage - DUPONT Jean et MARTIN Marie », voir « Le titre des sources » plus bas) et le type de source aussi (registre paroissial pour un baptême ou une sépulture, état civil pour une naissance…). On complète le dépôt d'archives (ou **+ Nouveau dépôt…** : nom, type, département), la cote, la ou les vues, le numéro d'acte, la date du document et le lien (permalien) ;
- **Source de l'arbre** (ouvert d'emblée dès que l'arbre a des sources) : un même acte prouve souvent plusieurs choses (un acte de mariage donne aussi les parents des époux) ; on le retrouve par son titre, sa cote ou son dépôt. Avant toute recherche, les sources dont le titre porte le nom d'une personne de l'acte sont suggérées, celles du type d'acte attendu en premier. Les flèches parcourent la liste, Entrée choisit, puis Entrée cite.

**Cote et vue d'après le lien.** Beaucoup de liens d'archives contiennent la cote et la vue de l'acte affiché. Certains portent le nom de l'image (`…/FRAD030_5E1234_0071.jpg`, ou `?s=…_0001.jpg&e=…_0071.jpg` où `e` est l'image montrée), d'autres des paramètres (`cote=4 E 98`, `vue=12`, `#vue/12`). Dès que le lien est collé dans le champ **Lien**, le formulaire de la source affiche dessous, par exemple, « D'après le lien : cote 5 E 1234, vue 71 » avec le bouton **Reprendre**, qui remplit les champs.
- Seul ce qui manque ou diffère est proposé.
- Une plage saisie (« 70-72 ») qui contient la vue du lien est considérée comme juste.
- Le dépôt est proposé aussi quand le lien donne le département et qu'un seul dépôt AD de l'arbre lui correspond.
- La cote est écrite avec des espaces (`5E1234` → `5 E 1234`) ; on la corrige si les archives l'écrivent autrement.
- Un lien `ark:` seul ne dit rien de la cote : rien n'est proposé.

Claude peut aussi relever les sources dont le lien dit autre chose que la fiche, et proposer de les corriger (voir [ia-mcp.md](ia-mcp.md)).

Pour chaque citation, on précise :

- le **type de preuve** : directe (l'acte dit le fait), indirecte (le fait se déduit, un âge au décès donne une naissance approximative), négative (le fait n'est pas dans le registre), non évaluée ;
- la **fiabilité** de 0 (douteuse) à 3 (certaine), comme la balise GEDCOM QUAY ;
- **ce que dit la source** : numéro d'acte, page, âge déclaré…

Le crayon à côté d'une citation la modifie ou la retire (la source reste dans l'arbre). Il modifie aussi, en dessous, **le dépôt, la cote, la vue et le n° d'acte de la source**, sans quitter la fiche ; si la source est citée ailleurs, un avertissement rappelle que le changement vaut pour toutes ses citations, et le lien **Tous les champs de la source** ouvre l'écran Sources. Le titre d'une source est un lien vers sa fiche dans l'écran **Sources**.

Quand un acte cité a déjà son image et son permalien alors que la recherche de l'événement est encore « à faire » ou « en cours », la fiche propose, en haut des événements, de la **marquer terminée** d'un clic.

Une source citée compte pour la jauge : selon les préférences, un événement devient « complet » quand il a une date exacte, un lieu, une source (directe seulement, si on l'a choisi) et des recherches terminées.

### L'écran Sources

Toutes les sources de l'arbre, avec une recherche sur le titre, la cote et le dépôt, et le nombre de citations de chacune. Le bouton **Filtres**, sous la recherche, filtre le catalogue. Chaque critère se choisit « avec » ou « sans » : **transcrites** ou **sans transcription**, **avec images** ou **sans image**, avec ou sans notes, avec ou sans cote, citées ou non, privées ou non. **Date d'ajout** sépare les sources **ajoutées ces 30 jours** des **plus anciennes**. **Type d'acte** ne montre que les naissances, les baptêmes, les mariages, les décès… ; on peut en choisir plusieurs, par exemple naissances et baptêmes. Plusieurs filtres se combinent, et une source doit les remplir tous : **Avec images** et **Sans transcription** donnent les actes qui restent à transcrire. À côté de chaque choix, le nombre de sources qu'on obtiendrait. Un second clic retire un filtre, **Tout afficher** les retire tous ; les filtres choisis restent affichés en pastilles quand le panneau est fermé, et sont gardés en revenant d'une fiche. Sur chaque ligne, **T** signale une source transcrite et **M** une source qui a des images. Ces deux repères se changent dans **Réglages → Affichage** : lettres, émojis (📝 🖼️) ou les signes de son choix, émojis compris ; le choix vaut pour l'appareil. La fiche d'une source montre ses détails, sa transcription, ses notes, et **Citée par** : chaque événement ou personne qui la cite, avec un lien vers la fiche. Le crayon ouvre tous les champs (certitude de la source, nature : original, copie, relevé ; auteur, classement personnel, transcription, source privée). **+ Nouvelle source** crée une source sans la citer tout de suite. Supprimer une source retire aussi toutes ses citations.

- **Aussi dans le texte des actes**, case à cocher : la recherche porte aussi sur les transcriptions et les notes des sources. Décochez-la pour chercher seulement dans le titre, la cote et le dépôt. Un extrait s'affiche sous chaque source trouvée, et les mots sont surlignés jusque dans la transcription.
  - Tous les mots tapés doivent s'y trouver ; « entre guillemets », ils doivent se suivre. « labour » trouve laboureur et labourage.
  - Un nom de famille trouve aussi ses **variantes** (Réglages → Dictionnaires → Noms de famille).
  - **Orthographes proches** accepte en plus ce qui se prononce ou s'écrit presque pareil : DUPONT, DUPOND, DUPON.

![La fiche d'une source](images/fr/source.webp)

### Les articles de presse

![Un article de presse](images/fr/presse.webp)

Une coupure de presse (avis de naissance, de mariage ou de décès, nécrologie, fait divers, annonce légale, rubrique militaire, distinction) est une source de type **Presse**. Son formulaire change :

- **Journal** : le titre du journal (« Le Petit Exemple »). Il sert aussi à nommer l'image (`presse/1934-07-14_Le-Petit-Exemple_DUPONT.jpg`, voir [nommage-des-medias.md](nommage-des-medias.md)) ;
- **Date du numéro** : la date imprimée en tête du journal ;
- **Genre d'article**, **Page** et **Colonne** : pour retrouver l'article dans le numéro ;
- la cote, la vue et le n° d'acte disparaissent : ils ne servent pas pour un journal.

Le titre se compose seul tant que **Titre automatique** est coché : « Avis de décès - Le Petit Exemple - 14 juillet 1934 ». La règle des actes (« Acte de décès - DUPONT Jean ») ne s'applique pas aux articles.

**D'après le lien.** Collé dans **Lien**, un lien Gallica donne la page (`…/ark:/12148/bpt6k…/f3.item` : page 3) ou la date du numéro (`…/date19340714`) ; un lien RetroNews (`…/journal/le-petit-exemple/14-juillet-1934/…`) donne le journal et la date. Le formulaire les propose sous le lien, avec **Reprendre**. Rien n'est téléchargé : Stemma84 lit seulement l'adresse.

**L'image.** On joint la page entière du journal, ou l'article seul découpé : **Ajouter des images** comme pour un acte. La transcription reçoit le texte de l'article, tel qu'il est imprimé.

**Les personnes nommées.** Sur la fiche de l'article, la liste **Personnes nommées** remplace « Citée par ». **Relier une personne nommée** choisit une personne de l'arbre ou en crée une (prénom, nom, sexe), et note son **rôle** comme l'article le dit (« le défunt », « sa veuve », « son gendre »). Chaque personne reliée reçoit une citation de l'article sur sa fiche (preuve directe, le rôle en note) : l'article paraît dans ses sources, sur sa chronologie à la date du numéro, et dans l'export GEDCOM. Une personne créée ici reste à rattacher à sa famille.

Pour tirer de l'article des événements (le décès, les obsèques, une décoration), une profession ou un domicile, on les saisit sur la fiche et l'on cite l'article. Claude peut le proposer (voir [ia-mcp.md](ia-mcp.md#les-articles-de-presse)).

Dans l'export GEDCOM, la page, la colonne et le genre partent dans le bloc `_STEMMA` de la source (`PAGE`, `COLN`, `GENRE`), le journal dans `TYPE` et la date du numéro dans `DATE`.

### Les actes notariés et les successions

![Un contrat de mariage détaillé](images/fr/acte-notarie.webp)

Un contrat de mariage, un testament, un inventaire ou un partage dit souvent plus que l'état civil : qui hérite, de quelle part, et de quoi vivait la famille. Stemma84 garde ces informations **sur la source**, telles que l'acte les écrit.

#### Détailler un acte

1. Ouvrez l'acte dans **Sources**. Son type doit être **Acte notarié**.
2. Cliquez sur **Détailler l'acte**, puis choisissez le **genre d'acte** : contrat de mariage, testament, donation, inventaire après décès, partage, déclaration de succession, vente, bail, obligation ou rente, quittance, tutelle.
3. Notez le **notaire**, sa résidence, et le **contrôle ou l'enregistrement** : il aide à retrouver l'acte dans les tables.
4. **Personnes** : une ligne par nom, avec son rôle (défunt, héritier, vendeur, témoin…), la parenté écrite dans l'acte et sa part. Celles que la source concerne déjà sont proposées.
5. **Relier à une fiche** : l'acte paraît alors sur la fiche de cette personne, dans **Actes notariés et successions**. Un nom sans fiche reste noté.
6. **Biens** : une ligne par bien, avec sa valeur comme l'acte l'écrit.

La date de l'acte est celle de la source (**Date du document**).

#### Les valeurs

- « 1 200 livres 10 sous 6 deniers », « 350 fr. 50 » ou « 20 000 euros » sont compris, et le **total** se calcule seul. Les dettes sont retirées.
- Livres, francs et euros ne sont jamais mélangés ni convertis.
- Une valeur que Stemma84 ne sait pas lire (« 3 écus ») reste écrite, et l'écran dit qu'elle n'est pas comptée.

#### Des pistes, jamais des liens
- **Sans fiche** signale un héritier, un vendeur… que l'arbre ne connaît pas encore.
- **Enfants de l'arbre que l'acte ne nomme pas** : quand un défunt et ses héritiers sont notés, Stemma84 compare avec ses enfants connus. Un enfant mort avant l'acte n'est pas signalé.
- Rien de tout cela ne crée de parenté : c'est à vous de rattacher les personnes.

#### Vie privée
Pour un lecteur ou un lien de partage, une personne masquée laisse une ligne vide, et les biens de l'acte sont cachés avec elle. Dans un acte récent, les noms sans fiche et les biens sont toujours cachés.

Dans l'export GEDCOM, le détail part en note de la source : le format n'a rien de prévu pour lui.

### Le titre des sources

Les titres suivent une même forme : **« Acte de naissance - DUPONT Jean Pierre »**, « Acte de mariage - DUPONT Jean et MARTIN Marie ». Ils sont calculés et tenus à jour automatiquement :

- **le document** (acte de naissance, de baptême, de mariage, de décès, de sépulture, recensement, registre matricule, testament…) est lu dans le titre, en reconnaissant les façons courantes de l'écrire (« Baptême », « Acte de décés », « Enterrement ») et en les remettant au format standard. C'est le titre qui dit ce qu'est l'acte : un acte de baptême cité pour prouver une naissance reste un acte de baptême. Si le titre ne le dit pas, le document est déduit de l'événement cité ;
- **les personnes** sont celles de l'événement qui correspond au document (le baptême pour un acte de baptême, le mariage pour un acte de mariage, les deux époux), avec leur nom tel qu'il est écrit sur leur fiche. Corriger un nom ou un prénom corrige donc les titres de ses sources.

Une source dont on ne peut pas déduire le document (citée seulement sur un événement « divers » ou sur une personne) garde son titre.

**Source citée par plusieurs événements.** Les citations sont lues dans l'ordre où elles ont été saisies : sans conflit, c'est la plus ancienne qui donne les personnes. Un acte de mariage cité aussi pour la naissance d'un des époux, par exemple, garde le mariage. Mais si plusieurs événements du même type nomment des personnes différentes (deux mariages de couples différents pour un seul acte de mariage), l'une des citations est sans doute une erreur :

- le titre garde les personnes que nomme le **titre d'origine** de la source, sinon son titre actuel ;
- si aucun des deux ne permet de choisir, le titre n'est plus changé ;
- le **Contrôle des données** signale la source (« Source citée par des événements sans rapport ») : ouvrez-la, vérifiez l'acte et retirez la citation erronée avec le crayon. Le titre est recalculé dès qu'une citation est ajoutée ou retirée. Seules les citations en **preuve directe** comptent : un acte de mariage qui donne la naissance des époux, ou un acte de naissance celle des parents, est cité en **preuve indirecte** et n'est pas signalé. Les jumeaux déclarés dans le même acte (naissance ou baptême) et les recensements ne sont pas signalés non plus.

Au premier recalcul, l'ancien titre est gardé et affiché dans la fiche de la source, sous **Titre d'origine** : rien n'est perdu (une cote ou un numéro de page écrits dans un titre importé, par exemple). Les titres de toute la base sont mis au format standard au démarrage du serveur et après chaque import GEDCOM.

Pour écrire un titre à soi, décochez **Titre automatique** dans le formulaire de la source : ce titre n'est plus jamais modifié. Recocher la case revient au titre standard.

### Les images de l'acte

Dans la fiche d'une source, **Ajouter des images** joint la photo ou le scan de l'acte : JPEG, PNG, WebP, TIFF, BMP ou PDF, 30 Mo au maximum par fichier, plusieurs à la fois si besoin (recto et verso, plusieurs vues). Chaque fichier est copié dans le dossier des médias, rangé et renommé automatiquement d'après la source : dépôt, cote, vue, type d'acte et personnes de l'événement qui correspond au titre (`naissances/30/AD30_5E1234_0071_naissance_DUPONT_Jean-Pierre.jpg`, voir [nommage-des-medias.md](nommage-des-medias.md)). Il vaut donc mieux citer la source et remplir le dépôt, la cote et la vue **avant** d'ajouter l'image. Le nom d'origine du fichier est conservé dans la base. Une même image n'est pas ajoutée deux fois à une source.

**Une image déjà dans l'arbre.** **Choisir dans les médias** ouvre la médiathèque en vignettes, avec une recherche dans le nom du fichier, le titre de l'acte, les personnes et la vue. **Choisir** range l'image dans l'acte : elle reste dans le sien, et une copie est rangée dans celui-ci sous son nom, comme pour une page qui porte plusieurs actes. Les images de l'acte lui-même ne sont pas proposées.

**Une image du dossier d'import.** **Dossier d'import**, à côté (sur une source, sur un événement en mode Modifier et dans le formulaire d'un nouvel événement), montre les images copiées dans ce dossier du serveur, avec une recherche. Celles que leur nom désigne pour cet acte sont en tête, avec la raison. **Choisir** range l'image dans l'acte, puis la retire du dossier. Un compte limité à une branche n'y a pas accès.

**TIFF et BMP convertis en JPEG.** Stemma84 vérifie le format de chaque image au moment de la ranger. Un TIFF ou un BMP est converti en JPEG, en pleine résolution et en qualité 90 : la différence ne se voit pas, et le fichier est 5 à 10 fois plus léger. Il s'affiche alors partout (vignette, visionneuse, transcription, annotations) et Claude peut le lire. Un TIFF de plusieurs pages devient une image par page, dans l'ordre. L'original n'est pas gardé : la copie de qualité reste aux archives, à l'adresse du permalien. Un fichier illisible (abîmé, ou variante rare du format) est refusé avec un message. Cela vaut pour tous les chemins : ajout depuis une fiche, rattachement d'un dossier, dossier d'import, propositions de Claude. Le PDF reste un PDF.

Le nom suit la source : si son titre est recalculé (une personne renommée, une citation corrigée) ou si sa cote ou sa vue changent, ses images sont renommées aussitôt. Le nom d'origine ne change pas. Une image n'est pas renommée quand sa source est citée par des événements sans rapport, ni quand le même fichier sert à une autre source.

Un clic sur une vignette ouvre la **visionneuse** : l'image en grand, la transcription à côté (en dessous sur un téléphone). La loupe, ou un double-clic sur l'image, passe en taille réelle pour lire les détails, en faisant défiler l'image ; Échap ferme. Les PDF s'ouvrent dans un nouvel onglet.

Quand il y a plusieurs images, on passe de l'une à l'autre en **faisant glisser** l'image (au doigt ou à la souris), par les flèches posées dessus, par celles du clavier ou par les vignettes du bas, qu'un bouton de la barre masque. Une image agrandie se déplace au lieu de changer : les flèches servent alors à tourner la page. Deux doigts l'agrandissent.

On peut aussi **déposer des fichiers** n'importe où dans le cadre des images de la source, ou sur l'acte dans la fiche d'une personne, même hors du mode Modifier.

**Retirer une image de l'acte.** Dans la fiche d'une personne (événement déplié, en mode Modifier) comme dans la fiche de la source, la corbeille d'une vignette, **Retirer cette image**, demande confirmation puis retire l'image de cet acte seulement. L'acte, ses citations et sa transcription restent. Si la même page est aussi rangée dans un autre acte, la question le rappelle, et l'exemplaire de l'autre acte n'est pas touché. **Retirer** garde le fichier dans le dossier des médias : **Remettre l'image** s'affiche aussitôt, et l'**Historique des modifications** permet de l'annuler plus tard. **Retirer et effacer le fichier** ne s'annule pas entièrement : seule une sauvegarde garde le fichier. Une image qui sert aussi de portrait quitte l'acte, mais reste sur la fiche de la personne.

Le fichier gardé apparaît dans **Outils → Ménage**, parmi les fichiers inconnus de l'arbre : l'y supprimer empêche de remettre l'image.

**Supprimer depuis l'écran Médias.** La corbeille d'une vignette demande **Supprimer aussi le fichier sur le serveur ?** « Non » retire l'image de l'arbre et laisse son fichier dans le dossier des médias ; « Oui » efface le fichier. L'historique remet la fiche de l'image, mais pas un fichier effacé : seule une sauvegarde le garde. Dans l'application Windows, le fichier concerné est la copie du PC.

#### L'ordre des images et leur place

Un acte a souvent plusieurs images : recto et verso, pages de gauche et de droite, un acte à cheval sur deux vues. Leur ordre compte : c'est celui de la visionneuse et de la transcription.

- **À l'ajout**, chaque image se range à sa place d'après le nom de son fichier, même si les fichiers arrivent dans le désordre. Les repères lus sont la vue (`…_0071.jpg` avant `…_0072.jpg`), le recto avant le verso (`acte_recto`, `acte_verso`, `f12r`, `f12v`), les copies numérotées (`acte.jpg`, `acte (2).jpg`, `acte_3.jpg`) et l'ordre de prise de vue (`IMG_2041`, `IMG_2043`). Ces noms ne sont comparés que s'ils ont la même forme : `scan.jpg` et `acte.jpg` ne disent rien de l'ordre, et la nouvelle image va alors à la fin. Une vue notée à l'ajout passe avant le nom. Un ordre choisi à la main n'est plus changé par les ajouts suivants.
- **Changer l'ordre** (propriétaire et éditeurs) : dans la fiche de la source, ou dans l'événement déplié en mode Modifier, faites **glisser** une vignette à sa place. Une barre bleue montre où elle ira. Les flèches **‹ ›** sous chaque vignette avancent ou reculent l'image d'un cran, au doigt comme au clavier.
- **Déplacer vers une autre source** : le bouton ✥ sous la vignette. Il propose d'abord les autres sources de l'événement, puis une recherche par titre ou cote ; l'image va à la fin des images de la source choisie. Dans un événement qui cite plusieurs sources, on peut aussi faire glisser l'image sur une vignette de l'autre source. Les annotations suivent l'image ; la transcription reste avec sa source.
- **Une page qui porte plusieurs actes** : une même vue de registre contient souvent plusieurs actes, par exemple un baptême et une sépulture. Chaque acte a alors sa propre image : une copie de la page, rangée dans sa source et nommée d'après lui (voir [nommage-des-medias.md](nommage-des-medias.md)). Les copies se reconnaissent à leur contenu identique.
  - **Repérer** : sous la vignette, **Même page que :** donne les autres actes de la page, avec un lien vers chacun. Dans la médiathèque, la vignette porte **2 actes** (ou plus).
  - **Réutiliser** : le bouton ⧉ sous la vignette rattache aussi la page à un autre acte. Il propose d'abord les sources de la même cote, puis une recherche par titre ou cote. L'image reste dans son acte.
  - **Retrouver une page déjà rangée** : quand une source a une cote et une vue, et qu'une autre source de la même cote a déjà une image pour cette vue (ou une vue comprise dans « 274-276 »), la fiche de la source propose cette page : **Rattacher à cet acte**.
  - Une même page ne se rattache qu'une fois à une source. L'import depuis le dossier d'import accepte un fichier identique à l'image d'un autre acte, et le range sous le nom de l'acte visé.
- **Les fichiers suivent l'ordre** : la première image porte le nom de la source, les suivantes le même nom suivi de `_2`, `_3`… Deux images échangées échangent leurs noms.
- **Ordre à vérifier** : quand l'ordre ne suit pas les noms des fichiers d'origine, un avertissement orange le dit dans la source et dans l'événement, avec l'ordre des noms. Le bouton **Remettre dans l'ordre des noms** le rétablit. L'écran **Médias** liste en tête tous les actes concernés (« Ordre des images à vérifier »), pour reprendre un ancien import d'un coup.

### Transcrire un acte

Le bouton **Transcrire**, en haut de la fiche d'une source (propriétaire et éditeurs), ouvre l'image de l'acte en grand et, à côté, la zone où l'on tape le texte (en dessous sur un téléphone). On transcrit en regardant l'image :

- la **molette** zoome doucement autour du curseur, sans palier, jusqu'à 400 % ; les boutons **−** et **+** font de même par petits pas, en gardant au centre le même endroit de l'image ; le pourcentage ramène à l'image entière, comme un double-clic sur l'image ;
- l'image zoomée se **déplace en la faisant glisser**, sans quitter la frappe ;
- les signes **[illisible]**, **[?]**, **[sic]** et **[…]** s'insèrent d'un clic à l'endroit du curseur ;
- **Ctrl+S** ou **Enregistrer** enregistre ; fermer avec des modifications non enregistrées demande confirmation ;
- les flèches du clavier restent dans le texte ; les boutons ‹ › de la barre passent d'une image à l'autre.

Sans image, la zone de texte s'ouvre seule. La visionneuse ouverte depuis une vignette a aussi son bouton **Transcrire**. Les filtres **Avec images** et **Sans transcription** de l'écran Sources, ensemble, donnent la liste des actes qui restent à transcrire.

La même visionneuse s'ouvre depuis l'image de l'acte **dans un événement déplié** de la fiche : elle montre les images des sources de l'événement, l'une après l'autre, chacune avec la transcription de sa source à côté, et qui peut modifier y transcrit sans passer par l'écran Sources. Sur iPad, l'Apple Pencil écrit à la main dans la zone de texte, et l'iPad convertit l'écriture en texte (fonction Griffonner d'iPadOS, sans réglage dans Stemma84).

### Relier les personnes nommées dans un acte

Un acte nomme souvent d'autres personnes que son sujet : témoins, parrain, marraine, déclarant, officiant, parent cité. Celles qui sont dans l'arbre peuvent y être reliées :

- **depuis l'acte** (écran Sources), section **Personnes nommées dans l'acte** : **Relier une personne nommée**, puis choisir la personne, son **rôle** et une **précision** facultative, comme l'acte la donne (« oncle de l'époux, 45 ans, cultivateur ») ;
- **depuis la fiche**, en mode Modifier, dans l'événement déplié : le même bouton.

Si l'acte prouve plusieurs événements, on choisit celui où la personne est nommée. Un acte qui n'est cité sur aucun événement ne peut pas recevoir de personne : citez-le d'abord.

**Propositions d'après la transcription.** Quand l'acte est transcrit, Stemma84 propose les personnes de l'arbre dont le nom et au moins un prénom s'y trouvent, à quelques mots l'un de l'autre. Sont écartés les sujets de l'acte, leurs parents, les personnes déjà reliées, celles nées après l'acte ou plus de cent ans avant. Ce sont des pistes : un homonyme peut s'y trouver, rien n'est relié sans votre clic.

La personne reliée voit l'acte sur sa propre fiche, sous **Nommé dans d'autres actes**, avec un lien vers la personne concernée et vers l'acte. Le crayon change le rôle, la corbeille retire le lien (la personne et l'acte restent), et l'historique permet d'annuler. Le lien part à l'export GEDCOM (`ASSO`). Pour un article de presse, voir [Les articles de presse](#les-articles-de-presse).

### Annoter l'image d'un acte

Dans la visionneuse, **Annoter** (propriétaire et éditeurs) pose un calque de dessin sur l'image : on entoure un nom, on souligne une mention marginale, on surligne un passage. Le **fichier de l'image n'est jamais modifié** : les traits sont enregistrés à part et posés par-dessus à l'affichage.

- Outils : **stylo** (trait fin ; à l'Apple Pencil, il s'épaissit quand on appuie), **surligneur** (large et translucide), **gomme** (toucher un trait l'efface), et quatre couleurs : rouge, bleu, vert, jaune.
- **Annuler** (ou Ctrl+Z) défait le dernier geste. Les traits s'enregistrent tout seuls une seconde après le dernier ; l'état est affiché dans la barre des outils.
- Dès qu'un stylet a servi, **le doigt ne dessine plus** : il déplace l'image zoomée, comme dans Notes sur iPad. Sans stylet, le doigt et la souris dessinent.
- Le zoom reste disponible pendant l'annotation ; les traits suivent l'image.
- **Terminer** quitte l'annotation. Les traits se montrent ensuite à tous, lecteurs compris ; l'œil de la barre les **masque** le temps de la lecture.
- Les annotations ne sont pas exportées dans le fichier GEDCOM ; elles sont dans les sauvegardes.

### Carte au survol de l'Apple Pencil

Sur un iPad qui le permet (iPad Pro M2 ou plus récent, iPad Air M2 ou plus récent, avec l'Apple Pencil Pro ou l'Apple Pencil 2), approcher la pointe du stylet d'un nom sans toucher l'écran montre une petite carte : années, naissance (ou baptême), décès (ou sépulture), profession et parents. Cela marche sur les proches de la fiche, la liste des individus et les cartes de l'arbre. La carte s'en va quand le stylet s'éloigne ou touche l'écran. Ni la souris ni le doigt ne la font apparaître.

Les autres gestes de l'Apple Pencil (pression du corps du stylet, double touche, rotation) ne sont pas transmis aux sites web par l'iPad : seule une application iPad pourrait s'en servir.

## Saisir un acte à côté de son image

Une seule page à remplir, à côté de l'image d'un acte de **naissance**, **baptême**, **mariage**, **décès** ou **sépulture**, ou d'un [recensement](#saisir-un-recensement-par-foyer). Réservé au propriétaire et aux éditeurs de tout l'arbre.

![Un acte de naissance pendant la saisie](images/fr/saisir-un-acte.webp)

### Ouvrir la page

- **L'image est déjà dans l'arbre** : ouvrez-la depuis **Sources**, **Médias** ou la fiche d'une personne, puis **Saisir cet acte**. Ce que l'arbre sait déjà est rempli.
- **L'image est un nouveau fichier** : **Sources → Saisir un acte**, puis déposez ou choisissez le fichier. Il n'est rangé dans l'arbre qu'à l'enregistrement. Si la même image y est déjà, Stemma84 le dit et propose d'ouvrir son acte.

Sur PC et sur tablette couchée, l'image et la page sont côte à côte ; sur tablette debout, l'image reste en haut et la page défile dessous. Tirez le bord de l'image pour changer le partage. L'image s'agrandit à la molette, à deux doigts, d'un double-clic ou avec les boutons. Un PDF ou un TIFF s'ouvre dans un autre onglet.

### Remplir la page

Choisissez le type d'acte, puis la date, le lieu et les personnes : parents, époux, conjoint, et autant de témoins, déclarants, parrain et marraine que nécessaire. Pour chacun, l'âge, le métier et le domicile écrits dans l'acte. Un acte ne donne pas tout : laissez vide ce qu'il ne dit pas.

Dès qu'un nom est tapé, Stemma84 montre les personnes **déjà dans l'arbre** qui ressemblent, et pourquoi : même nom ou nom qui se prononce pareil, naissance qui concorde, mêmes parents, même conjoint. **C'est cette personne** la choisit ; **Chercher dans l'arbre** en trouve une autre. Rien n'est relié sans votre clic.

- Une personne principale (enfant, parents, époux, défunt, conjoint) sans fiche choisie aura une **nouvelle fiche**.
- Un témoin, déclarant, parrain ou une marraine sans fiche choisie est **cité par son nom** dans la note de l'acte. Si le déclarant est le père, choisissez « c'est : père » à côté de son rôle.

**Heure** : « 16:30 », « 4h30 », « 16 heures », « midi » ou « minuit » sont compris et écrits sur 24 heures ; une heure impossible est refusée.

La page est gardée sur l'appareil dès le premier champ rempli et jusqu'à l'enregistrement : on peut la quitter et y revenir. L'image d'un nouveau fichier n'est pas gardée, il faudra la choisir à nouveau.

### Vérifier avant d'enregistrer

Ce bouton montre la **liste de tout ce qui sera créé ou modifié**, personne par personne, avec le détail champ par champ. Rien n'est encore enregistré.

- **L'acte et l'arbre se contredisent** (date, lieu, âge, parent…) : choisissez **Garder l'arbre** ou **Prendre l'acte**. Pour une date de mariage différente, un second mariage peut être ajouté à côté (civil et religieux). Un champ vide de l'arbre est simplement complété.
- **Naissances estimées** : quelqu'un dont l'arbre ignore la naissance en reçoit une, calculée d'après son âge. Décochez-la pour la laisser vide. Une naissance déjà connue n'est jamais changée par un âge ; un écart est signalé.
- **Doublons possibles** : une nouvelle fiche ressemble beaucoup à une personne de l'arbre.

Si l'arbre change pendant ce temps, la liste est refaite et vous est montrée à nouveau.

### Enregistrer, puis annuler si besoin

**Enregistrer l'acte** écrit tout en une fois. L'acte est cité comme source sur chaque fait ; les métiers et les domiciles deviennent des événements à la date de l'acte.

Ensuite : ouvrir la fiche, saisir l'**acte suivant sur cette page** (l'image et la cote sont reprises, l'acte a sa propre source), ou **Annuler toute la saisie**. L'annulation reste possible plus tard dans [l'historique](historique.md). Elle retire l'image de l'arbre, mais son fichier reste sur le serveur jusqu'au [ménage](#le-ménage).

## Saisir un recensement par foyer

Même page, mêmes règles que pour [un acte](#saisir-un-acte-à-côté-de-son-image) : choisissez **Recensement** en haut de la page. Une source de type recensement s'y ouvre directement.

![Un foyer à côté de la page du recensement](images/fr/recensement.webp)

Le menu **Recensements** réunit les foyers déjà dans l'arbre (recherche par nom, commune ou adresse, filtres par commune et par année, tri par commune, année ou nom du chef de foyer ; un clic déplie le foyer) et ceux qui restent à saisir : leur acte est rangé, pas encore leur foyer.

### Vérifier les foyers lus par l'IA

Dans le menu **Recensements**, **Commencer** ouvre le premier foyer à vérifier, puis les suivants s'enchaînent : commune par commune, une famille après l'autre, de la plus ancienne année à la plus récente. Une personne confirmée en 1901 est ainsi souvent reconnue seule en 1906.

1. **Comparez la liste à l'image.** Les lignes sûres sont déjà cochées ✓, avec leur fiche. Stemma84 n'en coche une que si le nom, le sexe, l'âge et la parenté de l'arbre concordent, sans homonyme possible et sans doute signalé par l'IA. Le crayon permet de corriger une ligne.
2. **Répondez aux questions en orange**, une à la fois : **C'est cette personne**, **Créer sa fiche**, **Garder le nom seul** ou **Chercher dans l'arbre**. Le bouton de création dit ce qu'il ajoute (« naissance vers 1908, enfant de Joseph et Rose »). Au clavier, tapez le chiffre de la réponse.
3. **Conforme à l'image, suivant** (Ctrl + Entrée) enregistre le foyer et ouvre le suivant. **Plus tard** passe sans enregistrer. **Annuler**, en haut du foyer suivant, retire ce qui vient d'être enregistré et rouvre le foyer.

Le petit arbre ne paraît que sous une question. L'arbre du foyer reste replié, et disparaît quand tout est en ordre. Rien n'est créé ni relié sans votre clic : **Ce qui sera enregistré** en donne le détail. Le reste (commune, source, foyer précédent, notes, refus) est replié en bas.

### Remplir le foyer

Indiquez l'année (ou la date), la commune et l'adresse, puis **une ligne par personne**, dans l'ordre de la liste : nom, prénoms, âge ou année de naissance (« 35 ans » ou « 1866 »), métier et lien avec le chef. La première ligne est le chef de ménage.

- Les personnes **déjà dans l'arbre** sont proposées sous chaque ligne, avec les raisons. Rien n'est relié sans votre clic.
- Sans fiche choisie, le chef et sa famille auront une **nouvelle fiche** ; un domestique, un ouvrier ou un pensionnaire est **gardé par son nom**, dans ce foyer. Chaque ligne peut être changée.

L'**arbre du foyer**, replié au-dessus des lignes, s'ouvre d'un clic sur son titre ; Stemma84 retient votre choix. Il met chacun à sa place : le couple, ses enfants, ses parents, puis les autres personnes du foyer. Cliquez sur une personne pour aller à sa ligne.

- **✓ sur fond vert** : fiche choisie. **? bordé de vert** : fiche proposée, à confirmer. **+ en tirets** : sans fiche dans l'arbre. **Pâle** : quelqu'un que l'arbre connaît et que la liste ne nomme pas (les conjoints et les parents, même déjà morts ; les enfants, seulement s'ils pouvaient être en vie cette année-là).
- Un trait **plein** est un lien déjà dans l'arbre ; en **pointillés**, un lien que seule la liste donne.
- Une mère, un neveu ou un beau-frère que l'arbre ne relie pas reste avec les autres personnes du foyer, avec le lien écrit : Stemma84 ne devine pas la parenté.

Sous chaque fiche proposée, **Famille proche** montre en un seul arbre ses parents au-dessus, ses frères et sœurs à côté, son conjoint et leurs enfants en dessous ; la fiche proposée est en orange plein, ceux que la liste nomme aussi sont cochés en vert clair, les autres sont pâles. La première est ouverte ; ouvrez-en une autre pour comparer deux homonymes. Ces arbres montrent seulement : ils ne choisissent et ne relient personne.

### Voir la page pendant la vérification

Un foyer proposé par l'IA s'ouvre à côté de l'image de la liste. Si elle n'est pas encore dans l'arbre :

- **Elle est déjà dans le dossier d'import** : Stemma84 propose le fichier d'après son nom, soit le même que l'image du lien (`FRAD030_135_1886_6M239_0015.jpg`), soit la même cote, la même vue et la même année, soit le nom et un prénom des personnes. Quand la cote de l'acte précise une pièce (6 M 193/5, vue 4) et le nom du fichier seulement la cote générale (`FRAD005_6M_00193_0053.JPG`), Stemma84 retrouve la page en comparant les vues attendues aux numéros des fichiers, puis d'après les images déjà rangées ; si seul l'ordre des pièces départage, il vous demande de regarder. Donnez donc la cote complète et la vue à chaque acte. À défaut, il montre les images du même microfilm (`6MI007_0210_D.JPG` : la vue de la bobine n'est pas celle de la commune) ou, sans cote dans le nom (`AD071_39_1921_0149.JPG`), celles du même département et de la même année : **Regarder ce fichier** l'affiche pour vérifier. **C'est ce fichier** l'affiche ; **Autre image** l'écarte. **Dossier d'import** montre tous les fichiers, avec une recherche. À l'enregistrement, l'image est rangée avec l'acte et quitte le dossier d'import ; elle y reste si une proposition de l'IA l'attend pour un autre acte.
- **La même page a déjà servi** à un autre foyer (même dépôt, même cote, même vue, même année, même commune) : elle s'affiche d'elle-même, et sera rangée aussi avec ce foyer. **Autre image** l'écarte si ce n'est pas la bonne.
- **Le lien mène à l'image elle-même** (fichier JPEG, PDF, adresse IIIF) : **Télécharger l'image** la récupère d'un clic.
- **Sinon**, **Voir la page aux archives** l'ouvre dans un autre onglet. Beaucoup de sites, dont celui du Gard, refusent les téléchargements automatiques et l'affichage de leurs pages dans une autre ; Stemma84 ne contourne pas ces refus. Téléchargez l'image sur le site et déposez-la dans la page, ou copiez-la (l'image, son adresse directe, ou une capture d'écran avec Windows + Maj + S) puis cliquez sur **Coller** ou faites Ctrl + V.

L'image est rangée avec le recensement à l'enregistrement. Une fois affichée, la flèche au-dessus l'enregistre sur votre appareil.

Prendre un fichier du dossier d'import, coller une image et ouvrir le lien marchent aussi pour les autres actes sans image.

### Un foyer sur deux pages

Un ménage commence souvent en bas d'une page et finit en haut de la suivante.

- **Avec l'IA** : elle dit sur quelles pages est le foyer. Stemma84 cherche chaque image dans l'arbre, puis dans le dossier d'import, et les montre toutes : passez de l'une à l'autre avec les flèches au-dessus de l'image. S'il en manque une, un message le dit et sa place attend l'image ; si l'IA a donné leurs adresses directes, **Télécharger les 2 pages** les récupère. **Retirer cette page** enlève une page annoncée à tort.
- **À la main** : **Ajouter la page suivante**, au-dessus de l'image, puis donnez la seconde image. Vous pouvez aussi choisir les deux fichiers d'un coup. La vue écrite suit : « 12 » devient « 12-13 ». **Placer avant** change l'ordre.
- À l'enregistrement, toutes les images sont rangées avec le recensement, dans l'ordre. Vous pouvez enregistrer même s'il en manque une, et l'ajouter plus tard à la source.
- **Autre foyer de cette page** reprend la dernière page. Cochez **Ce foyer est sur cette page** sur chacune de celles où il se trouve.

Il y a 4 pages au plus. Le bouton existe aussi pour les autres actes.

### Comparer avec le recensement précédent

Stemma84 cherche le même foyer dans un recensement plus ancien, d'après les personnes en commun ou l'adresse, y compris parmi les recensements saisis fiche par fiche. **C'est vous qui choisissez** le bon, en cherchez un autre, ou répondez « Aucun de ces foyers ».

La page suivante montre alors les **arrivées**, les **départs** et les **présents aux deux**. Une raison n'est donnée que si l'arbre la connaît (naissance, décès, mariage, autre foyer la même année) ; sinon, Stemma84 dit qu'il ne la connaît pas.

### Vérifier et enregistrer

- **Liens de parenté** : le recensement les suggère, il ne les prouve pas. Les cases sont vides, et seuls les liens que vous cochez sont créés. « Enfant de l'épouse » est proposé à part, car la liste ne le dit pas. Neveu, belle-mère, gendre… restent du texte.
- **Naissances estimées** : seulement pour ceux dont l'arbre ignore la naissance ; décochez pour refuser. Une naissance connue n'est jamais changée ; un écart est signalé.
- Chaque fiche reçoit un événement **Recensement** (date, adresse, âge, lien écrit) et son métier, avec le recensement pour source. Un recensement de la même année et du même lieu déjà sur la fiche est complété, pas doublé.

**Annuler toute la saisie** retire tout d'un coup. Pour le relire, dépliez l'événement Recensement d'une fiche, puis **Voir le foyer**.

### Modifier un foyer enregistré

Dépliez le foyer dans **Recensements** (ou l'événement Recensement d'une fiche en mode Modifier), puis **Modifier ce foyer**. C'est le même écran que pour [vérifier les foyers lus par l'IA](#vérifier-les-foyers-lus-par-lia), à côté de l'image, avec les réponses déjà données.

- Le **crayon** corrige une ligne. **Choisir une autre fiche** repose la question, avec les fiches ressemblantes, le petit arbre et celle que l'IA avait désignée. Pour un nom gardé sans fiche, **Choisir une fiche** fait de même et ouvre la recherche dans l'arbre. **C'est le chef de ménage** met la ligne en premier.
- La date, la commune, l'adresse et le foyer précédent sont repliés en bas.
- **Ajouter un lien de parenté**, sous le crayon, relie la ligne à n'importe quelle autre du foyer : « enfant de » (un ou deux parents), « époux ou épouse de », « père ou mère de ». Utile quand la liste n'écrit aucun lien, ou quand le foyer réunit deux familles. Les deux personnes doivent avoir une fiche, choisie ou à créer. Le lien s'affiche sur les deux lignes, et la croix le retire. Ce bouton existe aussi en vérifiant les foyers lus par l'IA.
- Stemma84 ne propose un lien de lui-même que si la liste écrit « femme », « fils » ou « fille », et s'il manque dans l'arbre. « Femme Martin », quand le chef porte un autre nom, désigne la femme du Martin du foyer, pas celle du chef. De même, « leur fils » Martin, inscrit après le gendre Martin et sa femme, est proposé comme leur enfant : même nom, et au moins 16 ans d'écart.
- **Enregistrer les modifications** corrige aussi le recensement et le métier sur les fiches, sans doublon. Ce que vous y avez changé à la main reste. **Annuler la modification** remet tout comme avant.
- Une personne retirée du foyer perd ce qu'il lui avait donné : son recensement, son métier et sa naissance estimée, s'ils ne viennent que de lui. Sa fiche et ses liens de parenté restent ; Stemma84 le signale quand ils datent de cette saisie.

**Compléter ce foyer** remplace ce bouton quand le recensement a été saisi fiche par fiche : la liste s'ouvre avec les personnes connues, et devient un foyer à l'enregistrement. Ce qui est déjà écrit sur les fiches ne change pas. Un recensement noté sur un couple ne s'ouvre pas ainsi.

### Supprimer un foyer en double

Un même ménage a parfois été saisi deux fois, sous deux sources. Dépliez celui de trop dans **Recensements** (ou l'événement Recensement d'une fiche, en mode Modifier, puis **Voir le foyer**) et cliquez sur **Supprimer ce foyer**. La confirmation montre la date, la commune, l'adresse, les membres et la source ; elle signale une source sans image, ce qui aide à reconnaître le doublon.

- **Ce qui part** : le foyer et ses lignes, et ses liens avec le recensement précédent et le suivant. Les personnes, leurs événements, les citations, la source et ses images restent.
- Si des événements Recensement ne sont dans aucun autre foyer, la confirmation le dit : ces personnes restent alors dans la liste, comme un recensement saisi fiche par fiche.
- **Annuler** s'affiche aussitôt ; plus tard, la suppression s'annule dans [l'historique](historique.md). Si la source a été supprimée entre-temps, rétablissez-la d'abord.
- Réservé au propriétaire et aux éditeurs de tout l'arbre.

Dans un export GEDCOM, un foyer qui contient des noms sans fiche devient une note de sa première personne ; réimporté, il ne redevient pas un foyer.

## Les conclusions des cas difficiles

Sur la fiche, en mode **Modifier**, le bloc **Conclusions** sert aux filiations incertaines et aux actes qui se contredisent : la **question**, ce sur quoi elle porte (père, mère, autre chose), les **preuves pour** et **contre** (une phrase et, s'il y en a un, l'acte), la **conclusion** et son degré : **certain**, **probable**, **possible** ou **non tranché**.

![Une conclusion sur la fiche](images/fr/conclusion.webp)

- Une conclusion **ne change aucun lien** : on les modifie comme d'habitude.
- L'IA peut en **proposer** une, que vous acceptez ou refusez. Voir [l'IA](ia-mcp.md#proposer-une-conclusion).
- Dans le **récit de famille**, un père ou une mère dont la filiation est discutée est suivi de « filiation probable », « seulement possible » ou « non établie ». La discussion est racontée avec ses actes ; un cas non tranché va avec les questions ouvertes quand elles sont demandées.
- Une conclusion **privée**, ou d'une personne vivante, est masquée comme le reste. Un acte utilisé comme preuve n'est pas proposé au ménage.
- En **GEDCOM**, elle devient une note de la personne ; au réimport, elle reste une note.

## L'arbre

L'écran **Arbre** s'ouvre sur l'**individu principal** (le Sosa 1, voir plus bas). Il montre une carte par personne autour de la personne centrale : ses ancêtres au-dessus (de 1 à 15 générations, au choix, et le choix est retenu), ses frères et sœurs à sa gauche, **tous ses conjoints** à sa droite (dans l'ordre des unions) et sous chacun les enfants de cette union. Chaque carte porte la photo ou les initiales, le NOM, les prénoms, la naissance et le décès précédés de leur sigle. La date et la commune du mariage figurent dans un bandeau sous chaque couple, précédées du sigle d'union ⚭.

![Les ascendants d'une personne](images/fr/arbre.webp)

- Les **autres unions des ancêtres** sont montrées aussi, jusqu'aux arrière-grands-parents : la première épouse d'un grand-père divorcé puis remarié apparaît à côté de lui, en carte à bord pointillé, reliée par un trait marqué ⚭ (le survol donne la date et le lieu). Elles sont placées à l'extérieur : à gauche des pères, à droite des mères.
- **Un clic** sur une carte ouvre, sans déplacer l'arbre, **sa fiche à côté de l'arbre** (en dessous sur un téléphone) ; on la lit, on la modifie, et **Plein écran** l'ouvre dans l'écran Individus. La croix, toujours visible en haut de la fiche, ou un clic sur le fond de l'arbre la referme (le fond ne ferme rien tant qu'une saisie est en cours). **Un double-clic** ouvre directement la fiche en plein écran, en mode Modifier (le bouton « Ouvrir la fiche » fait de même au clavier).
- **Centrer**, en haut de la fiche, met cette personne au milieu de l'arbre. Le bouton **Centrage auto**, au-dessus de l'arbre, le fait à chaque clic ; il est éteint au départ, et le choix est retenu sur l'appareil. **Centrer sur une autre personne…**, **Individu principal** et **Personne précédente** déplacent toujours la vue.
- Les **sigles** devant les dates se choisissent dans **Réglages → Affichage** : sigles généalogiques (* naissance, ⚭ union, † décès), lettres (N, M, D), émojis, ou les vôtres (un émoji convient). Le choix vaut pour l'appareil.
- On **déplace** l'arbre en le faisant glisser, à la souris ou au doigt, et on **zoome** à la molette, en pinçant ou avec les boutons − et + ; le troisième bouton montre tout l'arbre.
- Plus on monte, plus les cartes sont petites : pleines jusqu'aux arrière-grands-parents, puis avec les seules années (générations 5 et 6), puis avec le nom seul. La personne centrale est toujours placée au milieu de l'écran, avec autour d'elle le plus de famille possible à une taille lisible ; le troisième bouton de zoom montre tout l'arbre, même sur 10 générations ou plus. On zoome pour lire, et le survol d'une carte affiche le nom et les années.
- Une petite flèche en haut d'une carte signale que ses parents sont connus : **Centrer** sur elle fait monter l'arbre.
- **Compléter l'arbre** (propriétaire et éditeurs) : cliquez sur **Modifier l'arbre**, en haut, ou appuyez sur la **touche E**. Le bouton devient **Mode édition** ; un second clic le quitte. Il est éteint au départ, pour éviter les clics malheureux, et le choix est retenu sur l'appareil. Dans ce mode, les parents inconnus apparaissent en **cases « + » en pointillés** (sur deux générations) : un clic ouvre le formulaire pour créer la personne ou choisir quelqu'un de l'arbre. Les boutons **Ajouter un enfant** et **Ajouter un conjoint** s'affichent au-dessus de l'arbre.
- Quand la personne a eu plusieurs unions, toutes sont dessinées ; en mode édition, la liste **Union** au-dessus de l'arbre choisit le couple qui reçoit l'enfant.
- La **largeur de la fiche** se règle à la main : faites glisser la petite barre entre l'arbre et la fiche, à la souris ou au doigt (ou avec les flèches gauche et droite du clavier quand la barre est sélectionnée). Assez large, la fiche passe sur deux colonnes. Un double-clic sur la barre rend la largeur d'origine. Le choix est retenu sur l'appareil. Sur un écran étroit, la fiche reste sous l'arbre et prend toute la largeur.
- **Personne précédente**, sous le nom de la personne centrale, revient à celle qui était au centre avant, autant de fois qu'il le faut ; la flèche à côté repart dans l'autre sens. Ces boutons apparaissent dès qu'on a changé de personne. Le parcours est retrouvé quand on revient d'une fiche ouverte en plein écran. Les flèches tout en haut de l'écran, elles, passent d'un écran à l'autre.
- Après avoir navigué, le bouton **Individu principal** recentre l'arbre sur lui.
- Depuis une fiche, le bouton **Arbre complet** ou la **touche A** ouvre l'[affichage complet](#laffichage-complet), centré sur la personne, qui ressort en surbrillance. Les autres affichages restent à un clic, centrés sur elle aussi. Par le menu, l'arbre part toujours de l'individu principal (ou de la première personne de la liste tant qu'il n'est pas choisi).

### Ajouter un proche depuis une carte

En **mode édition**, chaque carte des vues Ascendants, Sablier et Descendants porte un petit **« + »** rond dans son coin (au survol de la souris ; toujours visible sur la personne au centre, sur la carte choisie et sur un écran tactile). Il ouvre un menu : **Père** et **Mère** (seulement s'ils manquent), **Conjoint**, **Enfant**, **Frère ou sœur**. Le formulaire s'ouvre au-dessus de l'arbre : nouvelle personne ou personne déjà dans l'arbre, comme avec les boutons « Ajouter un enfant » et « Ajouter un conjoint ».

### Les vues de l'arbre

La barre de vues, en haut de l'arbre, change la façon de voir la famille de la personne au centre (le choix est retenu) :

- **Ascendants** : les cartes décrites plus haut, ancêtres au-dessus.
- **Sablier** : les ancêtres au-dessus et toute la descendance en dessous ; deux listes règlent le nombre de générations de chaque côté.
- **Descendants** : enfants, petits-enfants… sur 1 à 10 générations, chacun avec ses conjoints (toutes ses unions) et les enfants de chaque union sous le trait qui y mène. Chaque branche prend la largeur de sa propre descendance, pour que rien ne se chevauche.
- **Éventail** : voir ci-dessous.
- **Parenté** : le lien entre la personne au centre et une autre, l'individu principal au départ (« changer » pour en choisir une autre). La phrase dit le lien (« DUPONT Antoine est le grand-père de DUPONT Jean Pierre ») et le **degré civil**, c'est-à-dire le nombre de générations de chacun jusqu'à l'ancêtre commun, additionnées. Le schéma montre l'ancêtre commun (ou le couple) en haut et chaque lignée qui en descend. Les liens nommés vont jusqu'aux cousins issus de germain, aux oncles et neveux « à la mode de Bretagne », avec « demi- » quand on ne descend que d'un des deux parents. Sans ancêtre commun connu, la vue montre le chemin par les unions (lien par alliance). **Voir dans l'arbre complet** montre le même chemin dans l'affichage complet.
- **Frise** : la vie de la personne dans l'ordre, avec son âge à chaque événement ; s'y ajoutent, pendant sa vie, la naissance de ses frères, sœurs et enfants, le décès de ses parents, de son conjoint et de ses enfants, et les événements de ses unions. Une couleur par proche ; un nom ouvre la fiche à côté. Le **contexte historique** de sa vie s'y glisse à sa date, et se masque d'un choix (voir ci-dessous).
- **Compact** et **Affichage complet** : voir plus bas.

### Le contexte historique

En bas de la chronologie, les grands faits de l'histoire de France situent la famille dans son époque : régimes politiques, guerres, épidémies et disettes, lois qui ont changé la vie des familles ou leurs actes, et grandes inventions (train, photographie, téléphone, électricité, automobile, cinéma, radio, télévision…). Une invention est datée de son brevet ou de sa première publique : elle n'arrive souvent dans les foyers que bien plus tard.
- **Contexte historique** règle l'affichage : **L'essentiel**, **Tout**, ou **Masqué**. Le choix vaut aussi pour la **Frise** de l'arbre, et cet appareil le retient.
- Un **clic sur un fait** l'éclaire sur toute la hauteur et ouvre son détail, avec sa **référence** (loi, traité ou ouvrage). Quand la place manque, un message dit combien de faits apparaîtront en zoomant.
- Un fait **régional** (peste de Provence, Alsace-Moselle allemande, révolte des vignerons…) ne se montre que si un événement de l'arbre, ou de la personne choisie, a eu lieu dans un de ces départements.
- C'est du **contexte** : Stemma84 ne dit jamais que la personne y a pris part.
- **Ajouter un fait local** : une crue, une mine qui ouvre, un incendie. Avec une commune, il se montre à ceux qui y ont un événement ; avec un département seul, à ceux du département ; sans lieu, à tout l'arbre. Un fait **privé** reste caché dans les partages et le récit. Un clic sur le fait permet de le modifier ou de le supprimer (annulable dans l'historique).

Un fait local n'est pas écrit dans l'export GEDCOM (le format ne le prévoit pas) ; un import qui remplace l'arbre le garde.

### L'éventail

Le bouton **Éventail**, en haut de l'arbre, remplace les cartes par un éventail des ancêtres : la personne centrale au milieu, chaque génération sur un anneau, le père à gauche de la mère. C'est la façon de voir **10 générations et plus** d'un coup.

![Sept générations en éventail](images/fr/arbre-eventail.webp)

- Les quatre lignées (grand-père et grand-mère paternels, grand-père et grand-mère maternels) ont chacune leur couleur.
- Sur les quatre premiers anneaux, le nom, les prénoms et les années suivent l'arc ; au-delà, le texte part du centre et rapetisse avec la place disponible. Le survol d'une case donne son **numéro Sosa**, le nom et les années.
- L'**ouverture** se règle : 180° (demi-cercle), 240° ou 360° (cercle complet). Le choix Cartes / Éventail et l'ouverture sont retenus.
- Mêmes gestes que pour les cartes : clic pour voir la fiche à côté, double-clic pour l'ouvrir en grand, glisser et zoomer. En mode édition, les cases en pointillés sont les parents inconnus : un clic pour les ajouter.

### Imprimer l'arbre

Le bouton **Imprimer**, en haut de l'arbre, part de la personne au centre et prépare une ou plusieurs feuilles, du **A4 au A0**, à imprimer ou à enregistrer en PDF pour un imprimeur.

![Les réglages et l'aperçu de la feuille](images/fr/arbre-imprimer.webp)

- **Trois dessins** : l'éventail (celui de l'écran, à 180, 240 ou 360°), les ascendants de gauche à droite, le sablier. Au choix : années ou dates complètes, lieux de naissance et de décès, numéros Sosa, couleurs par lignée, légende, titre. Les photos ne sont pas imprimées.
- **Lisible ou non** : l'écran donne la taille de la plus petite écriture et avertit en dessous de 5 points. Prenez alors un papier plus grand, moins de générations, ou une feuille par branche.
- **Une feuille par branche** : on remonte jusqu'aux derniers ancêtres connus, sans limite de générations. La première feuille montre les plus proches ; au bord, « →3 » renvoie à la feuille 3, et chaque branche dit de quelle feuille elle est la suite. Les branches qui s'arrêtent n'ont pas de feuille ; les petites se partagent une feuille, à 2, 4 ou 6.
- **Personnes vivantes et privées** : masquées à chaque ouverture, leur case reste sans nom ni date. Les ancêtres d'une personne née il y a plus de 80 ans (la durée réglée dans **Réglages → Comptes et partage**) sont tenus pour décédés, même sans date. Le titre que vous écrivez est imprimé tel quel.
- **Découper en feuilles A4 à coller** : un grand format sur une imprimante ordinaire. Les feuilles se recouvrent de 8 mm, jusqu'au trait pointillé ; en bas de chacune, sa rangée et sa colonne. Gardez l'échelle à 100 %.

### L'arbre compact

![L'arbre compact](images/fr/arbre-compact.webp)

La vue **Compact** montre **toute la descendance d'un ancêtre d'un coup** (inspirée de MyFamilyTree) : la lignée de la personne au centre et toutes les branches collatérales, oncles, cousins et leurs enfants. Chaque personne tient dans une petite case :

- un liseré et un point de couleur selon le sexe (bleu, rose ; gris si inconnu), une étoile sur la **personne de référence** (celle qui est au centre de l'arbre) ;
- le NOM et les prénoms, les années de naissance et de décès avec l'**âge au décès** (« 1825–1890 (64 ans) », précédé de « ~ » quand une date n'a pas de jour) et la commune abrégée, « Villeneuve-Exemple (30) » ;
- en italique, le **lien de parenté avec la personne de référence** : « oncle », « cousine germaine », « 3 × arrière-grand-père », « mère » ; un conjoint venu d'une autre famille est nommé d'après celui qu'il a épousé, « épouse du cousin germain ».

Les conjoints sont à droite, en case pointillée ; la date et la commune du mariage sont sous le trait qui les relie, et les enfants de chaque union en dessous. La liste **Depuis** choisit l'ancêtre de départ : par défaut le plus lointain de la lignée paternelle ; elle propose tous les ancêtres dont on ne connaît pas les parents, avec leur génération (la personne de référence est la 1re, comme pour les numéros Sosa). Mêmes gestes que les autres vues : glisser, zoomer, clic pour la fiche à côté, double-clic pour la modifier. Au-delà de 4 000 personnes, les branches les plus basses sont coupées et un message le dit : choisir un ancêtre plus proche.

### L'affichage complet

La vue **Affichage complet** montre **tous les individus de l'arbre**, chacun une seule fois : fratries, conjoints des frères et sœurs, leurs parents, leurs enfants, belles-familles… Les personnes unies sont côte à côte, leurs enfants en dessous. Les branches reliées à personne d'autre sont dessinées à part, sous la branche principale, et les personnes sans aucun lien en grille tout en bas.

![L'affichage complet](images/fr/arbre-complet.webp)

- De loin, chaque personne n'est qu'un rectangle bleu, rose ou gris ; en zoomant, son nom, ses années et son lieu apparaissent. Seul ce qui est à l'écran est dessiné, pour que des milliers de personnes restent fluides.
- **Plus on zoome, plus la vignette en dit** : dates complètes et lieux, puis profession, unions, enfants, parents et photo, dans la limite de la place. Il en va de même dans toutes les vues en cases (pas dans l'éventail).
- **Trouver quelqu'un dans l'arbre** : tapez un nom, un prénom ou une année, choisissez, la vue va sur la personne.
- Un clic ouvre la fiche à côté sans déplacer la vue (avec **Centrage auto**, il place aussi la personne au milieu, au même zoom) ; un double-clic l'ouvre en grand. **Centrer sur une autre personne…** et **Individu principal**, en haut, y déplacent aussi la vue.
- **Traits des unions** : chaque union a sa couleur (six couleurs, jamais la même pour deux unions voisines, sauf quand elles sont trop nombreuses). Les traits se croisent forcément dans une grande famille, mais ne se superposent pas : ils sont décalés de quelques points. Un clic sur une personne épaissit les traits de ses unions et de ses parents, et atténue les autres.
- **Relier deux personnes** : cliquez sur le bouton, puis sur la personne 1 et sur la personne 2 (ou choisissez-les par leur nom). La vue se cadre sur le chemin qui les relie, en traits et contours épais, et le reste s'efface ; le bandeau dit le lien, par le sang ou par alliance. On peut changer l'une des deux, les inverser, ou quitter par la croix ou la touche **Échap**. Pendant le choix, un clic n'ouvre pas la fiche. Sur une fiche ouverte à côté de l'arbre, **Relier à…** prend cette personne comme personne 1. Seul le lien le plus proche est montré.

### Les repères dans l'arbre

- La **légende**, dans le coin en haut à gauche du dessin, explique les couleurs, les traits et les repères de la vue affichée. Un clic sur **Légende** la replie ou la rouvre ; l'appareil retient ce choix. Sur un petit écran ou une tablette, elle est repliée au départ.
- **Trait double** entre deux conjoints apparentés, **tirets** pour un croisement : les deux conjoints sont de la famille de l'individu principal, sans être parents entre eux.
- **×2, ×3** sur une personne présente plusieurs fois dans la vue ; au survol, toutes ses places s'éclairent. Dans l'affichage complet, où chacun n'est dessiné qu'une fois, le chiffre compte ses places dans l'ascendance de l'individu principal.
- Les enfants d'une **naissance multiple** partent d'un même trait et portent le badge « Jumeaux ».

**Réglages → Affichage → Repères de parenté** masque les badges et ces traits sur l'appareil ; le tableau de bord et les filtres restent.

### L'individu principal

C'est la personne dont on compte les ancêtres (Sosa 1), en général soi-même. Le propriétaire le choisit soit dans l'arbre, avec le bouton **Définir comme individu principal** quand la personne est au centre, soit dans la tuile **Ancêtres** du tableau de bord. Son nom porte alors l'étiquette « individu principal » en haut de l'arbre.

## Le tableau de bord

![Le tableau de bord](images/fr/tableau-de-bord.webp)

L'écran **Accueil**, ouvert à la connexion, résume l'arbre :

- des **tuiles** : individus (dont ajoutés ces 30 jours, répartition par sexe), ancêtres de l'individu principal (aujourd'hui et il y a un mois), événements (dont les unions, voir ci-dessous), sources (dont celles sans image, transcription ni note), lieux (part placée sur la carte), médias utilisés ou non, recensements (foyers, personnes recensées, foyers à saisir), recherches et corrections ouvertes, état de la dernière sauvegarde (propriétaire seulement). Le lien **Détail** ouvre l'écran correspondant ;
- **naissances et décès par quart de siècle**, en barres, avec les chiffres au survol et un tableau dépliable ;
- **ascendants par génération** : places possibles, trouvées et personnes distinctes ; l'écart entre trouvés et distincts est l'**implexe**, donné par génération et au total (1 − distincts ÷ trouvés) ;
- **couples apparentés** : le lien, les degrés, les ancêtres communs et la consanguinité, triés par degré, période ou lieu ; **croisements entre branches** : le lien de chacun avec l'individu principal ;
- **naissances multiples** : nombre et part des accouchements (les enfants connus d'un couple, une naissance multiple comptant pour un), sexes, branche paternelle ou maternelle, survie à 1 an quand le décès est connu, familles qui en comptent plusieurs, et répartition par demi-siècle ;
- **actes sourcés par génération** d'ancêtres directs ;
- **recensements par année** : foyers et personnes recensés (celles qui ont une fiche), ancêtres de l'individu principal trouvés, et ceux **à chercher**. Un ancêtre est à chercher dans un recensement français s'il était né et pas encore mort ; sans décès connu, on le cherche jusqu'à 90 ans, et sans naissance connue, on ne le cherche pas. Le nombre de foyers ouvre l'écran **Recensements** sur cette année, les autres la liste des personnes. Toutes les listes n'ont pas été gardées, et un ancêtre a pu vivre hors de France : 100 % n'est pas toujours possible ;
- **âge moyen à la première union**, hommes et femmes, par demi-siècle ;
- **écart d'âge entre conjoints**, par demi-siècle de l'union (la plus ancienne du couple) : de combien d'années l'homme est en moyenne l'aîné (négatif : la femme), et la part des couples où c'est l'un ou l'autre qui est l'aîné. **Unions** : chaque couple compte une fois. Un mariage, un PACS ou une union libre compte même sans source ; tout autre événement du couple compte s'il est **daté et sourcé**, quel que soit son type ou son libellé, sauf un divorce, une séparation ou une annulation. **PACS** et **Union libre** se choisissent dans la liste des types d'un événement de couple ; ils sont enregistrés comme Heredis les exporte (`EVEN`, `TYPE PACS`) ;
- **grandes fratries** : les dix couples qui ont le plus d'enfants connus, à partir de cinq, avec les années de la première et de la dernière naissance (à défaut, du baptême). Le nombre d'enfants ouvre leur liste, du premier né au dernier. Les enfants recueillis ne comptent pas, et les demi-frères et demi-sœurs comptent avec leur propre couple. Dans une période choisie, une fratrie compte par sa première naissance ;
- **origine des ancêtres par région** : la région actuelle du lieu de naissance (ou de baptême) de chaque ancêtre de l'individu principal, d'après la région du lieu ou son département ; un lieu hors de France compte pour son pays ;
- **recherches à faire par département**, **noms**, **prénoms**, **professions** et **communes** les plus fréquents ;
- **prénoms les plus originaux** : les dix prénoms de l'arbre les moins donnés en France depuis 1900, d'après le fichier des prénoms de l'Insee livré avec Stemma84, avec les personnes qui les portent (un clic ouvre la fiche). Tous les prénoms d'une personne comptent, et un prénom composé est lu morceau par morceau. Au-delà de 5 000 naissances, un prénom n'est plus retenu. « Absent du fichier de l'Insee » : prénom jamais ou presque jamais donné depuis 1900 ; s'il ne diffère que d'une lettre d'un prénom courant, il est écarté comme faute de frappe probable. La période choisie ne s'y applique pas. **Voir tous les prénoms** ouvre la page **Outils → Prénoms** : la liste complète, du plus rare au plus donné ou l'inverse, pour tous, les hommes ou les femmes, avec le nombre de naissances en France depuis 1900, le nombre de personnes dans l'arbre, leurs années de naissance et le **jour de la fête** (calendrier français usuel ; vide si elle n'est pas connue). Les fautes de frappe probables y figurent, signalées ;
- les **anniversaires** des 30 prochains jours (personnes tenues pour vivantes ; montrés au propriétaire, aux éditeurs, et aux lecteurs à qui l'on montre les personnes vivantes) et l'**éphéméride** : ce qui s'est passé dans l'arbre un jour comme aujourd'hui.

**Tout ce qui est souligné en pointillés mène à ce qu'il compte**, ainsi que les lignes des listes classées et les barres du graphique :

- un prénom, un nom, une profession, une génération, une région d'origine, un nombre de naissances, d'unions ou de jumeaux ouvre l'écran **Individus** réduit aux personnes concernées. Sous chaque nom, la raison : numéro Sosa, événement avec son année et son lieu, âge à l'union, écart d'âge, conjoint ou jumeau. Les conjoints et les jumeaux se suivent. Un couple compte pour un au tableau de bord et donne deux personnes ;
- **Sans source**, par génération : les ancêtres dont un acte n'a pas de source, avec les actes en question ;
- une **commune** ouvre sa fiche dans Lieux ; la part placée sur la carte, les lieux à placer ;
- les sources récentes ou vides, les médias inutilisés et les recherches d'un département ouvrent leur écran déjà filtré ;
- dans **Couples apparentés**, un clic sur le lien (« cousins germains ») déplie les deux lignées sur place.

La croix à côté du titre de la liste revient à tous les individus ; le bouton **Précédent** revient au tableau de bord.

**Période** : les deux années en haut à droite (« entre 1601 et 2026 ») limitent à cette période ce qui est daté : nombre d'événements, naissances et décès, âge à la première union, écart d'âge entre conjoints (année de l'union), recensements, origine des ancêtres (année de naissance) et communes les plus présentes. Ce qui n'est pas daté n'est alors pas compté ; les tuiles Individus, Sources, Lieux et Médias restent sur tout l'arbre. La croix efface la période.

**Personnaliser** : chaque tuile et chaque tableau prend des flèches pour le déplacer et une croix pour le retirer ; la liste **Ajouter un bloc** remet un bloc retiré, **Disposition par défaut** revient à l'ordre d'origine. La disposition et la période sont gardées dans le navigateur (chacun la sienne, sur chaque appareil).

## Les recherches et les corrections

Deux écrans servent au suivi, comme un tableur, mais reliés à l'arbre ; ils sont regroupés dans le menu **Suivi**. Chacun a un encadré **Comment ça marche ?** qui rappelle à quoi il sert.

- Une **recherche**, c'est un acte à trouver aux archives (où chercher, et où on en est).
- Une **correction**, c'est une erreur ou un doute déjà dans l'arbre, à vérifier puis à corriger.

Ni l'une ni l'autre n'est supprimée toute seule : quand c'est fait, son statut passe à « Trouvé » ou « Corrigée ».

Les deux écrans se présentent au choix en **liste** (le tableau, triable) ou en **tableau par statut**, une colonne par statut, où l'on glisse une carte pour changer son statut. Par défaut, l'ordre suit le travail : statut, les terminées en dernier, puis priorité. Ces choix sont retenus par le navigateur.

### Les recherches à faire

L'écran **Recherches** liste ce qu'il reste à trouver : priorité (1 urgente à 5 « un jour »), numéro Sosa, personne, acte, date attendue, commune, département, registre et vue estimée, statut. Le formulaire ajoute le dépôt d'archives (sans choix, les Archives départementales du département), la fiabilité du registre, un repère, un lien vers les archives en ligne, ce qu'il faudra comparer sur l'acte, la cote trouvée et des notes. **Recherche privée, cachée aux lecteurs** la retire de ce que voit la famille.

![Les recherches à faire](images/fr/recherches.webp)

- La colonne **Acte ou objet** dit ce que l'on cherche : l'acte, suivi du début de la note. Une recherche sans acte montre le début de sa note, et la note entière au survol.
- Un **clic sur le titre d'une colonne** trie le tableau ; un second clic inverse l'ordre.
- Les **pastilles de statut** (À faire, En cours, Trouvé, Introuvable) filtrent les lignes et donnent le nombre de recherches de chacun ; par défaut, seules les recherches à faire et en cours sont montrées. **Terminées** ajoute ou retire d'un clic les trouvées et les introuvables. Deux listes filtrent par acte et par département, et la zone de recherche cherche dans les noms, communes, registres et notes.
- Le **statut se change directement dans le tableau** ; le crayon ouvre la ligne pour la modifier, la corbeille la supprime. Le nom de la personne ouvre sa fiche.
- **Plusieurs lignes d'un coup** : cocher les lignes voulues (la case du titre coche toutes les lignes affichées, par exemple après un filtre par département). Une barre apparaît sous le tableau pour leur donner le même **statut** ou la même **priorité**, ou pour les **supprimer**. Seules les lignes cochées *et affichées* sont modifiées : une ligne cachée par un filtre n'est pas touchée.
- **Supprimer les recherches trouvées** (propriétaire et éditeurs) supprime d'un coup toutes les recherches « Trouvé », après confirmation avec leur nombre. Les « Introuvable » sont gardées : leurs notes disent où l'on a déjà cherché. Pour en supprimer, cochez-les.
- **Ce que la suppression d'une recherche ne touche pas** : l'événement, la source et les citations restent. **Actualiser** ne recrée pas la recherche d'un acte qui a une source. **Annuler la suppression** s'affiche aussitôt ; plus tard, elle s'annule depuis l'**Historique des modifications**.
- **Actualiser** relit la liste et prépare d'un coup une recherche « à faire » pour chaque acte (naissance, baptême, mariage, décès, inhumation, recensement, matricule, testament…) qui n'a **aucune source**, **aucune recherche** du même acte pour la même personne ou le même couple, et dont les recherches ne sont pas marquées **terminées**. La date, la commune et le département de l'événement sont repris. Le nombre est annoncé avant de créer ; relancer plus tard ne crée que ce qui manque.

#### Quand l'acte est trouvé

Une recherche **se ferme seule** quand son acte reçoit une source citée : à la main, par une proposition de l'IA acceptée, ou en rattachant une image d'acte.

- Elle passe « Trouvé » ; la source est notée comme résultat, et la cote trouvée est remplie d'après la source : « cote 5 E 12, vue 71, acte n° 34 ». L'événement passe à « recherches terminées », et la pastille de la fiche de la personne diminue d'autant.
- **Quel acte ?** La recherche vise l'acte du même type, de la même personne ou du même couple. Une recherche de mariage notée sur une personne vise les mariages de ses unions. Les recherches créées par **Actualiser** connaissent leur événement dès le départ.
- **Plusieurs actes possibles** (deux mariages, deux baptêmes) : la date attendue choisit, à l'année près, ou au jour près si les deux dates sont complètes. Sans date, ou si deux actes conviennent, rien n'est fermé. Une date attendue qui contredit l'acte (1840 pour une naissance de 1825) empêche aussi la fermeture.
- Deux **homonymes** ne se confondent jamais : la règle compare les personnes, pas les noms.
- Si la citation est **retirée** et que l'acte n'a plus aucune source, la recherche fermée par cette source revient « À faire », et l'événement aussi. Une recherche passée à « Trouvé » à la main ne change pas.
- **Rattraper** applique la règle, une fois, aux recherches ouvertes plus anciennes dont l'acte est déjà sourcé. La liste s'affiche d'abord (personne, acte, date, source, cote) sans rien changer ; décochez les recherches à garder ouvertes, par exemple quand la source citée n'est pas l'acte cherché. Le nombre de recherches laissées ouvertes pour un doute est donné à part. **Fermer ces recherches** fait une sauvegarde, puis ferme celles qui sont cochées. Rien n'est supprimé ; l'historique des modifications garde la trace de chaque changement.

#### Où chercher

La liste **Où chercher** trie le travail :

- **À chercher en ligne** : les recherches qui ont une date ou un lieu, et dont l'acte n'est pas trop récent.
- **Sans date ni lieu** : ni date attendue, ni commune, ni département. Ces recherches ne comptent pas dans le total de l'en-tête ; leur nombre est donné à part.
- **Trop récent pour être en ligne** : naissance de moins de 100 ans, mariage de moins de 75 ans, décès de moins de 25 ans, d'après la date attendue (ou celle de l'acte visé). Les registres plus récents ne sont en général pas encore publiés par les archives. Les trois seuils se changent à côté de la liste et sont retenus par le navigateur.

Les recherches notées dans Heredis **restent des notes** : à l'import, elles deviennent des notes de recherche de la personne ou du couple (le nom de l'acte en titre quand elles étaient posées sur un acte), jamais des lignes de cet écran. Seules les recherches exportées par Stemma84 lui-même reviennent ici quand on réimporte son fichier. Les nouvelles recherches viennent du bouton **Actualiser** et des propositions de l'IA (voir [ia-mcp.md](ia-mcp.md)).

### Les corrections

L'écran **Corrections** note les erreurs et anomalies à vérifier : personne, ce qui est concerné, problème, correction proposée, référence qui l'appuie, façon dont elle a été vérifiée, note, statut (À corriger, En cours, Corrigée, Sans suite). Tri, filtres, modification et cases à cocher (statut ou suppression de plusieurs corrections d'un coup) fonctionnent comme pour les recherches. Le bouton **Contrôle des données** ouvre la recherche automatique des incohérences (voir plus bas) ; de là, chaque problème trouvé se note ici d'un clic.

Le problème et la correction proposée se modifient sur place, d'un clic. Les corrections terminées se masquent 14 jours après leur dernière modification ; la liste **Terminées** change ce délai (toujours masquées, 7, 14, 30 ou 90 jours, toujours affichées), et **Afficher les N plus anciennes** les fait revenir.

![Les corrections](images/fr/corrections.webp)

Quand Claude clôt une correction, le statut est suivi de **Corrigée par Claude le …** ou **Sans suite, par Claude le …**, avec sa note ; s'il l'a rouverte, de **Remise à faire par Claude le …**. **Annuler** rend à la correction son état d'avant ; un lot entier s'annule depuis l'historique. Changer le statut à la main retire cette mention. Voir [l'IA](ia-mcp.md#les-recherches-et-corrections-que-claude-propose).

En haut de l'écran, Stemma84 propose les événements qui manquent forcément :

- **Décès à ajouter** : la personne n'a ni décès, ni inhumation, ni crémation, alors qu'une date de plus de 100 ans la concerne. C'est l'un de ses événements, celui d'une union, d'un enfant ou d'un descendant ; la raison est indiquée sur la ligne. « Après 1900 » ne suffit pas, puisque la date réelle peut être plus récente.
- **Naissances à ajouter** : la fiche n'a ni naissance ni baptême (fiches importées ou créées avant la version 0.30.1).

**Ajouter** crée l'événement sans date, à compléter ; **Tout ajouter** le fait pour toute la liste, et s'annule d'un coup dans l'**Historique**. **Écarter** ne propose plus rien pour cette personne ; un lien permet de revoir les propositions écartées.

**Purger les anciennes corrections** : le bouton **Purger…**, en haut du tableau (propriétaire et éditeurs de tout l'arbre), supprime d'un coup les lignes « Corrigée » et « Sans suite ».

- On choisit les statuts, puis l'ancienneté : toutes, ou seulement celles qui n'ont pas changé depuis plus de 30, 90, 180 ou 365 jours.
- Le nombre de lignes concernées s'affiche avant de confirmer. Une ligne à faire ou en cours n'est jamais supprimée.
- **Pour n'en supprimer que certaines**, **Choisir dans le tableau** affiche les lignes terminées et les coche : on décoche celles à garder, puis **Supprimer** dans la barre sous le tableau.

Les recherches et corrections ouvertes comptent dans la **pastille** de la fiche de la personne. Le lecteur voit les deux tableaux sans pouvoir les modifier.

### L'entourage qui revient

**Suivi → Entourage** (et un encadré replié sur la fiche) signale des pistes, avec les actes concernés. Aucune parenté n'est déduite.

![L'entourage](images/fr/entourage.webp)

- **Témoins, parrains, marraines, déclarants** présents dans au moins deux actes d'un même foyer (un couple et ses enfants) sans en faire partie. Un seul acte suffit pour une personne du même nom qu'un des conjoints (ou une [variante](catalogues.md#les-dictionnaires-de-larbre)), sans lien connu. L'officiant est écarté. Seules comptent les personnes reliées aux actes, pas les noms d'une transcription.
- **Voisins** : des foyers différents à la même commune et au même détail de lieu, dans les naissances, décès, recensements et résidences. Mariages, baptêmes et lieux publics sont écartés.

### La feuille de route

**Suivi → Feuille de route** range les recherches **à faire** et **en cours** pour une visite aux archives : par **dépôt**, puis par **commune** et par **registre** (à défaut, par type d'acte). Elle se consulte sur la tablette ou s'imprime (**Imprimer**), avec une case à cocher au crayon devant chaque ligne. La liste en haut ne garde qu'un dépôt.

![La feuille de route](images/fr/feuille-de-route.webp)

Le dépôt se choisit dans la recherche. Sans choix, ce sont les **Archives départementales** du département de la recherche, sous le nom qu'elles ont dans le dictionnaire des dépôts s'il y en a.

Chaque recherche est comparée au journal des dépouillements (même commune, même type d'acte, année attendue) : **Déjà dépouillé**, **à reprendre**, **tables décennales déjà vues** ou **registre déjà vu** pour d'autres années. **Masquer ce qui est déjà dépouillé** retire les registres lus en entier. Les lecteurs et les comptes limités à une branche voient la feuille sans ces mentions.

### Le journal des dépouillements

**Suivi → Dépouillements** garde la trace de ce qui a été parcouru, avec ou sans résultat : commune, département, types d'actes, années, résultat (**Trouvé**, **Rien trouvé**, **À reprendre**), ce que l'on cherchait, cote et vues, lien, date, remarques. Les filtres répondent à « ai-je déjà regardé ? » : commune ou nom, type d'acte, année couverte, résultat.

**Par moi** montre vos dépouillements, **Par l'IA** les recherches que votre assistant a notées lui-même : pour qui, où, avec quels mots, et le résultat. Il les relit pour ne pas chercher deux fois la même chose. **Du nouveau depuis** dit ce que l'arbre a appris ensuite sur la personne. La corbeille efface une ligne : l'IA peut alors refaire cette recherche.

![Le journal des dépouillements](images/fr/journal.webp)

Le journal n'est rattaché à aucune personne : il ne passe pas dans l'export GEDCOM, un import qui remplace l'arbre le garde, et seuls le propriétaire et les éditeurs de tout l'arbre le voient.

### Les propositions de l'IA

Quand un assistant comme Claude est branché sur Stemma84 (voir [ia-mcp.md](ia-mcp.md)), les modifications qu'il propose arrivent dans **Suivi → Propositions de l'IA**, avec le nombre en attente à côté du menu. Chacune dit ce qu'elle fait et pourquoi (l'acte, la cote, la vue) : **Accepter** l'applique comme une saisie à la main, **Refuser** l'écarte. Rien ne change dans l'arbre avant votre accord.

Des boutons filtrent par genre (recensements, personnes et liens, événements, images…). Quand une proposition dépend d'une autre, elle dit laquelle décider avant. **Purger…** retire de l'historique celles déjà acceptées ou refusées ; l'arbre ne change pas.

## Les menus et la navigation

Dans le menu de gauche, les écrans de tous les jours restent visibles : Accueil, Individus, Arbre, Chronologie, Sources, Recensements, Médias et Lieux. Un clic sur **Suivi** ou **Outils** déplie ou replie les autres :

- **Suivi** : Recherches, Entourage, Feuille de route, Dépouillements, Corrections, Propositions de l'IA, Messages de la famille (propriétaire seulement), Historique des modifications ;
- **Outils** : Contrôle des données, Ménage, Import / export GEDCOM, Récit de famille, Prénoms, Calendrier républicain.

Certains noms y sont abrégés, le nom complet paraît au survol. Un lecteur ne voit pas les écrans réservés à la saisie. Replié, **Suivi** garde le nombre de propositions en attente et de messages à lire.

**Réduire**, tout en bas, ne laisse que les icônes, pour donner plus de place à l'arbre ; la double flèche le rouvre. L'appareil retient ces choix. Sur téléphone, le menu est une ligne qui défile. Les flèches **Précédent** et **Suivant**, à gauche du nom de l'application, reviennent à l'écran ou à la fiche d'avant, comme dans un navigateur ; Alt+← et Alt+→, ainsi que les boutons de côté de la souris, font de même.

## La médiathèque

L'écran **Médias** montre toutes les images de l'arbre en vignettes : les images d'actes, rangées dans leur source, les portraits et les [images des lieux](#les-images-dun-lieu). Les boutons **Tout**, **Actes**, **Portraits**, **Lieux** et **Inutilisés** filtrent, avec leur nombre (les deux derniers n'apparaissent que s'il y en a) ; la recherche porte sur les noms des personnes, le titre de la source, le lieu et le nom du fichier. Sous chaque vignette, le titre ouvre la source et les noms ouvrent les fiches. Un clic sur l'image l'agrandit : les flèches (boutons ou clavier) passent d'une image à l'autre, Échap ferme ; les PDF s'ouvrent dans un nouvel onglet.

![La médiathèque](images/fr/medias.webp)

Une image s'ajoute d'ordinaire là où elle a un sens : dans l'acte (champ « Images de l'acte »), dans la fiche de la source, par la photo d'une fiche, ou sur la fiche d'un lieu.

**Trier et filtrer.** **Type d'acte** ne garde que les naissances, baptêmes, mariages, décès, inhumations… d'après l'acte lié ; une page qui porte plusieurs actes apparaît sous chacun, les genres des images de lieux (cadastre, carte postale…) suivent dans la même liste, et **Sans acte** montre le reste (portraits, sources sans événement reconnu). **Trier par** date d'ajout, type d'acte ou nom.

**Vignettes légères.** La liste montre de petites copies JPEG (400 pixels au plus), faites par le serveur et gardées dans `<données>/cache/vignettes` ; l'image d'origine n'est jamais modifiée et s'ouvre en pleine qualité. Celles des images déjà présentes se préparent peu à peu en arrière-plan, une à la fois. Ce dossier peut être effacé : il se refait. La liste montre quatre lignes d'images ; les quatre suivantes ne sont demandées au serveur que quand on descend.

**Rangement des images.** S'il reste des images dans les anciens dossiers (`naissances/AD30`, `naissances/AD`), le propriétaire voit en haut de l'écran ce qui changera de place, et rien ne bouge avant son accord. Voir [nommage-des-medias.md](nommage-des-medias.md).

### Rattacher un dossier existant

Pour qui a déjà un dossier d'images d'actes bien nommées, **Rattacher un dossier** (propriétaire et éditeurs) les range d'un coup :

1. **Choisir le dossier…** : le navigateur fait choisir un dossier entier, sous-dossiers compris ; seuls les JPEG, PNG, WebP, TIFF, BMP et PDF de 30 Mo au plus sont retenus. **Rien n'est envoyé à ce stade** : seuls les noms et les tailles sont lus.
2. Stemma84 lit dans chaque nom de fichier (et de dossier) le **département** (`AD30`, `FRAD030`), la **cote**, la **vue** (le nombre à 4 chiffres), le **type d'acte** (naissance, mariage, décès, recensement, matricule…), le **NOM** en majuscules et les **prénoms** qui suivent ; voir [nommage-des-medias.md](nommage-des-medias.md).
3. Il propose pour chaque fichier : la **source** qui a cette cote, ou celle citée sur l'acte de cette personne ; ou une **source à créer** quand l'acte existe sans source (« Acte de naissance - DUPONT Jean Pierre ») ; ou une liste **à choisir** quand plusieurs conviennent. Un fichier sans proposition ou déjà dans l'arbre (même nom d'origine et même taille) est décoché.
4. On vérifie le tableau, on décoche ou on choisit, puis **Rattacher les fichiers cochés** : les fichiers sont envoyés un par un, copiés, renommés et rangés comme une image ajoutée à la main ; une source à créer est créée et citée sur l'acte d'abord.
5. **L'ordre est vérifié pendant l'import.** Les fichiers partent dans l'ordre de leurs noms (la vue 9 avant la vue 10), et chacun se range à sa place parmi les images de l'acte. Les images d'un même acte sans source (recto et verso, deux vues) vont toutes dans la source créée pour le premier fichier. À la fin, Stemma84 contrôle l'ordre des images de chaque acte reçu. Il dit que tout est dans l'ordre, ou combien d'actes sont à vérifier (voir « L'ordre des images et leur place »).
6. **Pas d'acte en double.** Avant de créer une source, Stemma84 cherche si l'acte est déjà dans l'arbre sans être cité sur l'événement : même cote et même vue, ou un titre qui nomme la personne, pour un acte du même type. La ligne est alors marquée **déjà dans l'arbre ?** et n'est pas cochée. Vous choisissez : utiliser cet acte (il reçoit l'image et il est cité sur l'événement), ou créer un nouvel acte. Le choix vaut pour toutes les images du même acte. Rien n'est rattaché sans lui. L'acte d'une autre personne sur la même page n'est pas pris pour un doublon.

Les « mariage NOM1 NOM2 » sans prénom sont cherchés parmi les mariages dont les époux portent ces deux noms.

## Le contrôle des données

**Outils → Contrôle des données** relit tout l'arbre à chaque ouverture (et au bouton **Actualiser**) et liste ce qui semble faux, chaque point avec **pourquoi c'est un problème**, chiffres à l'appui (« né 10 ans après la mort de sa mère »). Le propriétaire et les éditeurs y ont accès.

![Le contrôle des données](images/fr/controle.webp)

Les problèmes sont rangés en onglets (**Tout** les réunit) :

- **Doublons** : deux fiches qui ont le même nom et les mêmes prénoms (accents et majuscules ignorés) et soit la même année de naissance (à un an près), soit la même année de décès, soit les mêmes parents ; deux couples formés des mêmes personnes (**Réunir** n'en fait plus qu'un, avec les enfants, événements, notes et sources des deux) ; un même événement saisi deux fois ; un même **acte** peut-être en double (même dépôt, même cote, même vue), quand l'un n'est cité nulle part ou que les deux prouvent le même événement. Une page porte souvent plusieurs actes : ouvrez-les pour vérifier.
- **Liens de famille** : personne ou branche **isolée** (sans lien avec l'individu principal) ; parents de même sexe ayant des enfants (souvent un père et une mère inversés ou un sexe mal saisi) ; couple sans aucun partenaire ; enfant inscrit deux fois dans la même famille ; personne déclarée parent d'elle-même ; enfant rattaché à deux familles biologiques.
- **Dates incohérentes** : décès avant la naissance, enfant né après la mort de sa mère ou plus de 300 jours après celle de son père, parent trop jeune ou trop âgé à la naissance, naissances trop rapprochées d'une même mère, mariage trop jeune, trop tard, avant la naissance ou après le décès, grand écart d'âge entre époux, âge au décès improbable, événement après la mort (sauf inhumation, testament, homologation…), selon les seuils des préférences de l'arbre (voir [preferences.md](preferences.md#cohérence)).
- **Rubriques** : fiche sans nom, sexe inconnu, plusieurs naissances, décès ou inhumations sur une même personne, plusieurs mariages pour un même couple, date illisible (mal importée), événement vide (ni date, ni lieu, ni note, ni source).

Les points sont marqués **Erreur certaine** (impossible), **À vérifier** (improbable) ou **Remarque** (à savoir) ; les remarques sont cachées tant qu'on ne coche pas « Montrer aussi les simples remarques ». Pour chaque point :

- les noms ouvrent les fiches ;
- **Noter dans les corrections** crée une correction avec le problème et son explication, pour s'en occuper plus tard ;
- **C'est normal, ignorer** (après confirmation) le retire de la liste (un vrai remariage, un enfant né posthume…). Juste après, **Annuler** le remet en place si on s'est trompé. Les points ignorés se retrouvent dans l'onglet **Ignorés** : **Ne plus ignorer** remet un point dans la liste, **Tout remontrer** les remet tous. Un point ignoré disparaît de cet onglet une fois le problème corrigé dans l'arbre.

Rien n'est modifié automatiquement : le contrôle signale, vous décidez.

## Le ménage

**Outils → Ménage** (propriétaire et éditeurs) liste ce qui est en double ou ne sert à rien : les **naissances et décès en double**, les **sources citées nulle part**, les **images rattachées à rien** et, pour le propriétaire, les **fichiers inconnus de l'arbre** dans le dossier des médias. Chaque liste se trie par colonne, se filtre par la recherche et se coche. Rien n'est supprimé sans confirmation ; pour les images, la question du fichier est posée une fois pour toute la sélection. Au moment de supprimer, le serveur vérifie de nouveau que chaque élément ne sert pas. Une source trouvée par une recherche n'est pas proposée.

**Naissances et décès en double.** Une personne a parfois deux naissances ou deux décès, l'un avec une source, l'autre sans (après un import, par exemple). **Réunir** garde celui qui a la source ; il reçoit de l'autre la date ou le lieu qui lui manque, ses notes, ses images, ses témoins et ses recherches. Quand la date ou le lieu diffèrent, la ligne indique **Différent, à vérifier** : seuls ceux de l'événement sourcé sont gardés. Une sauvegarde est faite avant, et l'[historique](historique.md) permet d'annuler. Si aucun des deux n'a de source, ou si les deux en ont, le ménage ne propose rien ; le contrôle des données le signale.

## Les dates

On tape la date comme on l'écrit. En quittant le champ (ou avec Entrée), Stemma84 montre dessous ce qu'il a compris, ou « Date non comprise » ; rien n'est vérifié pendant la frappe.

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

Avec des chiffres seulement, l'ordre jour/mois suit la préférence **Saisie → ordre de la date** (jour d'abord par défaut). Les séparateurs sont facultatifs : `14051989` est converti en 14 mai 1989. L'année doit avoir ses quatre chiffres (`140589` est refusé).

Une date républicaine est enregistrée telle quelle, dans son calendrier, et affichée avec son équivalent grégorien ; une date grégorienne de la période (22 septembre 1792 au 31 décembre 1805) est affichée avec son équivalent républicain. Le **convertisseur** se trouve dans **Outils**.

Les dates sont enregistrées au format GEDCOM (`ABT 1890`, `@#DFRENCH R@ 13 FRIM 2`) : on peut aussi les taper directement sous cette forme.

Les dates se tapent aussi en anglais, quelle que soit la langue choisie : `March 12, 1825`, `12th March 1825`, `about 1890`, `c. 1890`, `before 1802`, `after 1802`, `between 1790 and 1795`, `from 1820 to 1830`, `13 Frimaire Year II`. En anglais, elles s'affichent de la même façon (« 12 March 1825 », « about 1890 »).

## La langue de l'interface

Stemma84 parle français et anglais. La langue se choisit dans **Réglages → Affichage**, ou par les liens « Français · English » sous l'écran de connexion ; elle est retenue sur l'appareil. Sans choix, Stemma84 prend la langue du navigateur : un cousin anglophone qui ouvre un lien de partage arrive directement en anglais.

Seule l'interface change : les noms, les lieux, les titres de sources, les notes et les transcriptions restent tels qu'ils ont été saisis. Les liens de parenté sont nommés à l'anglaise (« second cousin once removed »).

## Les lieux

Le champ **Lieu** propose les lieux déjà présents dans l'arbre. Tant que le nom tapé n'est pas un lieu de l'arbre, les **lieux possibles** de ce nom s'affichent sous le champ :
- les lieux de l'arbre qui portent ce nom (« Vienne (38) », « Vienne (Autriche) ») ;
- les communes du catalogue (Vienne en Isère, Vienne-en-Val…), créées avec leur département, leur région et leurs coordonnées ;
- les villes et villages des **pays téléchargés** (Réglages → Pays), avec leur région et leurs coordonnées ;
- **Chercher sur OpenStreetMap ou à l'IGN…** : on corrige au besoin le texte cherché, on clique sur **OpenStreetMap** (le monde entier) ou **IGN** (adresses et lieux-dits de France), puis on choisit une réponse ; le lieu est créé avec son code postal, son département, sa région, son pays et ses coordonnées ;
- **« Vienne dans un autre pays… »** : on tape le pays (Autriche), et le lieu est créé hors de France, sans coordonnées (à placer ensuite sur la carte, écran Lieux).

Sans choix dans la liste, un nom qui n'est pas dans l'arbre crée un nouveau lieu en France. Le même nom tapé deux fois donne le même lieu.

**La subdivision du lieu** (sous **Plus de détails**) est l'adresse précise, le hameau ou le lieu-dit de l'événement, à l'intérieur de la commune, comme dans Heredis. Le champ propose les subdivisions déjà employées pour ce lieu ; en choisir une reprend ses coordonnées GPS. Une subdivision tapée à l'identique (casse et espaces mis à part) qui est déjà placée ailleurs dans l'arbre reçoit ses coordonnées à l'enregistrement.

### L'index des lieux

L'écran **Lieux** a deux onglets : **Carte** (ci-dessous) et **Index des lieux**, la liste de tous les lieux de l'arbre à la manière d'Heredis, une ligne par lieu : ville, code postal, département, région, pays, latitude, longitude, nombre d'utilisations (événements et recherches) et la colonne **S** des subdivisions (point noir : aucune n'est placée ; point jaune : au moins une est placée sur la carte).

![L'index des lieux](images/fr/lieux-index.webp)

- Un clic sur un titre de colonne trie la liste (un second clic inverse l'ordre) ; la recherche filtre par nom, département, région ou pays.
- On choisit un lieu d'un clic, plusieurs avec Ctrl ou Maj ; un double-clic ouvre sa fiche.
- **Ajouter**, **Modifier**, **Supprimer** (seulement un lieu qui ne sert à rien), **Voir sur la carte**.
- **Remplacer par…** : les événements, recherches et images des lieux choisis passent à un autre lieu, puis ils sont supprimés. C'est la façon de fusionner des lieux en double (« Vienne » et « Vienne (38) »).
- **Supprimer les lieux inutilisés** retire d'un coup les lieux qui ne servent à aucun événement ni aucune recherche et n'ont pas d'image.

**La fiche du lieu** (Ajouter ou Modifier) a, en plus de la ville, du code postal, du département, de la région, du pays et des coordonnées :
- **Chercher sur OpenStreetMap ou à l'IGN** : pour chaque réponse, **Compléter** remplit seulement les champs vides et les coordonnées, **Remplacer** reprend tout ce que donne la réponse, nom compris ;
- **Respecter la saisie** : le nom est gardé tel que tapé (sinon « saint-gilles » devient « Saint-Gilles ») ;
- une **note** sur le lieu, avec sa case **privée** (retirée des vues partagées) ;
- **Variante de** et **Variantes** : un ancien nom ou une autre orthographe du même lieu (« Saint-Gilles-du-Gard » pour « Saint-Gilles »). La variante garde ses événements, mais ils sont montrés sur la carte et dans la fiche du lieu principal.

**Les subdivisions** : en choisissant un seul lieu dans l'index, ses subdivisions s'affichent dessous, avec le nombre d'événements et leurs coordonnées. Le crayon renomme une subdivision ou la place (coordonnées tapées, ou trouvées sur OpenStreetMap ou à l'IGN) : le changement vaut pour tous ses événements. **Remplacer par** fond une subdivision dans une autre (« rue haute » dans « Rue Haute »).

**La recherche en ligne** passe par le serveur de Stemma84 : seul le texte cherché est envoyé à OpenStreetMap ou à l'IGN, jamais un nom de personne. Elle demande une connexion Internet ; une recherche à la fois, quand on clique.

### Les pays (Réglages → Pays)

Les communes de France sont livrées avec Stemma84. Pour un autre pays, le propriétaire le choisit dans **Réglages → Pays** et clique sur **Télécharger** : ses villes, villages et hameaux (source GeoNames, licence CC BY 4.0) sont alors proposés pendant la saisie d'un lieu, avec leur région et leurs coordonnées, et **Placer les communes connues** s'en sert aussi. Seul le code du pays est envoyé. Le fichier est rangé dans le dossier des données (`catalogues-pays.db`) : il n'est ni sauvegardé ni synchronisé, chaque appareil télécharge ses pays. **Mettre à jour** le retélécharge, **Retirer** l'enlève des propositions (les lieux de l'arbre restent).

### L'écran Lieux et la carte

Le menu **Lieux** montre à gauche la liste des lieux de l'arbre (avec le nombre d'événements de chacun) et à droite la carte.

![La carte des lieux](images/fr/lieux.webp)

- **Afficher** : tout l'arbre, les ancêtres ou les descendants d'une personne, ou **le parcours** d'une personne : ses lieux numérotés et reliés dans l'ordre des dates, avec la liste des étapes sous la carte.
- **Événements** : naissances (vert), unions (rose), décès (gris), autres (orange). **Années** : seulement les événements de cette période (les événements sans date sont alors écartés).
- **Points** ou **Densité** : les points sont regroupés quand on dézoome (le chiffre est le nombre de lieux) ; survoler un point donne le lieu, le nombre d'événements et les personnes. La densité colore les zones où il s'est passé le plus de choses.
- **Fond de carte** : OpenStreetMap, Plan IGN, carte de l'état-major (1820-1866) ou carte de Cassini (XVIIIe siècle), utiles pour retrouver un hameau disparu.
- Un clic sur un point ou sur un lieu de la liste ouvre sa fiche : adresse complète, coordonnées, [images](#les-images-dun-lieu), et tout ce qui s'y est passé, avec un lien vers la fiche de chaque personne.
- Une subdivision qui a ses propres coordonnées GPS (lieu-dit, rue) a son propre point.

**Ajouter un lieu** : chercher la commune dans le catalogue (communes actuelles et disparues) remplit le nom, le département, la région et les coordonnées. On peut aussi tout saisir à la main, puis **Cliquer sur la carte** à l'endroit du lieu. **Modifier** corrige un lieu, pour tous ses événements à la fois ; **Supprimer** n'apparaît que pour un lieu qui ne sert à aucun événement et n'a pas d'image.

**Un lieu étranger rangé en France** (Vienne en Autriche pris pour Vienne en Isère) : **Modifier**, puis **Ce lieu n'est pas en France** retire le code postal, le département, la région et les coordonnées ; tapez le pays, puis **Cliquer sur la carte** à l'endroit du lieu.

**Placer les communes connues** donne leurs coordonnées aux lieux qui n'en ont pas, d'après le catalogue, quand le nom et le département désignent une seule commune, et d'après les pays téléchargés pour un lieu hors de France (même nom, même pays, un seul endroit). Les homonymes sans département et les lieux-dits restent à placer à la main (case « Seulement les lieux sans coordonnées »).

Les fonds de carte viennent d'Internet (OpenStreetMap et Géoplateforme de l'IGN) : sans connexion, la carte reste grise, mais la liste et les fiches fonctionnent. Ces services voient la zone affichée et l'adresse de votre Stemma84 (sans la page), pas les noms de l'arbre : OpenStreetMap refuse les demandes qui ne disent pas de quel site elles viennent. S'il refuse quand même d'envoyer sa carte à un ordinateur, le Plan IGN s'affiche à la place et un message le dit ; le fond choisi reste retenu.

### Les images d'un lieu

Un ancien cadastre, une carte d'époque, une carte postale, une photo de l'église : la fiche d'un lieu (écran **Lieux**, un clic sur le lieu) les garde sous **Images du lieu**, avec une vignette par image. Un clic l'ouvre en grand, avec le zoom et le passage d'une image à l'autre ; un PDF s'ouvre dans un nouvel onglet.

- **Ajouter des images** : un ou plusieurs fichiers (JPEG, PNG, WebP, TIFF, BMP ou PDF, 30 Mo au plus), choisis ou déposés sur la fiche. Rien n'est envoyé avant **Enregistrer**.
- **Choisir dans les médias** : une image déjà dans l'arbre, par exemple le plan joint à un acte notarié. Elle reste dans son acte et n'est pas copiée.
- Tout est facultatif : le **genre**, le **titre**, la **date** (« vers 1908 » est compris), le **lieu-dit**, quartier ou rue, et la **provenance** (dépôt et cote, collection, site). Pour plusieurs fichiers ajoutés ensemble, le genre et la provenance se tapent une seule fois.
- **Le genre est libre** : la liste propose cadastre, carte ancienne, plan, carte postale, photo, gravure, vue aérienne, affiche, article de presse, et ceux que vous avez déjà employés ; vous pouvez en taper un autre. Le genre et l'année sont proposés quand le nom du fichier les dit (`cadastre_1832_section_B.jpg`) ; l'image elle-même n'est pas analysée.
- Le **crayon** modifie ; la **corbeille** retire l'image du lieu, et **Remettre l'image** annule. Une image qui ne sert à rien d'autre quitte alors l'arbre, mais son fichier reste.

**Qui les voit.** Un lecteur ou un lien de partage voit les images des lieux qu'il voit déjà. Une **image privée** lui est cachée, sauf si vous lui montrez les actes privés ; l'acte d'une personne cachée le reste, même choisi pour un lieu. Un éditeur limité à une branche peut ajouter des images, pas modifier ni retirer celles qui y sont.

**Fusionner ou supprimer un lieu.** **Remplacer par…** fait passer les images à l'autre lieu, sans doublon. Un lieu qui a des images n'est pas compté comme inutilisé et ne se supprime pas tant qu'on ne les a pas retirées.

## Ce qui est enregistré à chaque modification

Chaque modification reçoit une date et un numéro de version, et est inscrite au journal des modifications (table `change_log`). C'est ce journal que lit la synchronisation hors ligne (voir [architecture.md](architecture.md)). Les suppressions sont des marquages, pour pouvoir être transmises aux autres appareils.

## Ce qui vient de Heredis

L'import lit aussi ce que Heredis ajoute au GEDCOM :

- les **coordonnées GPS de la subdivision du lieu** (hameau, rue, maison) : dans la fiche, un événement déplié montre un lien **Voir l'endroit sur la carte** (ou **Voir la commune sur la carte** quand seule la commune est placée) ; dans le formulaire d'un événement, le champ **Coordonnées GPS de la subdivision** se tape « 43.6754, 4.6222 » (ou « 43,6754 ; 4,6222 ») ;
- les cases **sans descendance** et **sans union**, qui cochent les étiquettes du même nom ;
- les **étiquettes libres** d'une personne ou d'un événement : elles s'affichent en pastilles et se modifient dans le champ **Étiquettes** (mots séparés par des virgules), sous les étiquettes à cocher de la fiche ou dans le formulaire de l'événement ;
- l'**e-mail des archives**, rangé par Heredis dans la source : il va au dépôt d'archives (affiché dans la fiche de la source), ou dans les notes de la source si elle n'a pas de dépôt.

Tout cela est réécrit à l'export, sous les balises de Heredis.

## Importer un fichier GEDCOM

**Outils → Import / export GEDCOM** : déposez un fichier `.ged` (version 5.5.1 ou 7.0), ou une archive `.gdz` ou `.zip` qui contient le GEDCOM et les images. Rien ne change avant votre accord : un compte rendu montre ce que contient le fichier, et une sauvegarde est faite juste avant l'import.

![L'écran d'import et d'export](images/fr/gedcom.webp)

Avec une archive, les images sont rangées après l'arbre, avec leur avancement à l'écran : l'image d'un acte dans sa source, le portrait sur la fiche. Gardez la page ouverte pour suivre l'avancement ; si elle se ferme, le serveur continue seul, tant qu'il n'est pas redémarré. Un fichier déjà présent dans le dossier des médias est repris, pas copié.

Les témoins, parrains et marraines qui ont leur fiche dans l'arbre s'affichent dans l'événement déplié et sur la page de l'acte ; un clic ouvre leur fiche. On peut en relier d'autres : voir [Relier les personnes nommées dans un acte](#relier-les-personnes-nommées-dans-un-acte).

## Exporter en GEDCOM

**Outils → Import / export GEDCOM**, cadre « Exporter l'arbre » : le bouton **Télécharger le fichier GEDCOM** donne un fichier `stemma84-AAAA-MM-JJ.ged` (UTF-8) avec tout l'arbre : individus et leurs noms, couples et enfants (avec la filiation), événements avec date, lieu, cause, âge et notes, lieux avec coordonnées, sources, dépôts et cotes, citations avec fiabilité et preuve directe ou indirecte, recherches encore ouvertes, notes de recherche (en `_RECH`, comme Heredis) et état de recherche des événements.

**Version de GEDCOM** : **5.5.1** est lue par tous les logiciels ; à garder pour Heredis ou un site en ligne. **7.0** est la norme récente ; avec les images, elle donne un seul fichier `.gdz`. Les différences sont dans [gedcom.md](gedcom.md).

**Ce que contient le fichier** se choisit par des cases, toutes cochées au départ : personnes vivantes, données privées, sources, notes, recherches, médias. Sans les personnes vivantes, leurs unions et les sources qui ne parlent que d'elles sont écartées aussi. Pour les médias : **le GEDCOM seul, avec le nom des images**, ou **une archive** (ZIP, ou `.gdz` en version 7.0) avec le GEDCOM et les images, celles des lieux comprises, dans un dossier `media` ; une image dont le fichier manque est nommée dans `images-manquantes.txt`.

- **Pour partager le fichier**, décochez au moins les personnes vivantes et les données privées (individus, événements, sources et notes marqués privés).
- **Pour tout garder**, utilisez les sauvegardes (**Réglages → Sauvegardes**).
- **Ce que GEDCOM ne prévoit pas** (étiquettes de la fiche, fiche terminée, numéro Sosa, type d'acte et vue d'une source) est écrit dans une balise propre à Stemma84 : les autres logiciels l'ignorent, et Stemma84 la relit si vous réimportez le fichier.
- Seul le propriétaire peut exporter ; chaque export est noté dans le journal.

## Raconter et imprimer l'histoire de la famille

**Outils → Récit.** Le récit raconte une partie de l'arbre en phrases, comme le ferait un généalogiste : naissance, parents, métiers, mariage, enfants, décès. Il est fait pour être lu et donné à la famille.

![Le récit de famille](images/fr/recit.webp)

### Écrire un récit

1. Choisissez la **personne de départ** (l'individu principal est proposé).
2. Choisissez **quoi raconter** : ses ancêtres, un seul côté (père ou mère), ses descendants, **ses parents, ses frères et sœurs et leurs enfants**, ou cette personne seulement. Pour des ancêtres ou des descendants, choisissez aussi le nombre de **générations**. La fratrie réunit les enfants des deux mêmes parents : les demi-frères et demi-sœurs sont seulement nommés avec leur parent.
3. Cochez ce que vous voulez y trouver : photos, images des actes, repères historiques, notes, questions ouvertes, index.
4. Cliquez sur **Écrire le récit**.

### Lire le récit

- **Un chapitre par génération**, avec les numéros habituels : Sosa pour des ancêtres, d'Aboville pour des descendants (1.2 est le deuxième enfant connu de 1).
- **Les petits chiffres** renvoient aux sources, réunies à la fin. Le signe **°** suit ce qui n'a pas encore de source : à vérifier.
- **Les actes aussi sont racontés** : le foyer de chaque recensement (qui vivait là, avec son âge), les actes notariés détaillés (rôle, part, biens et valeurs), les articles de presse, l'heure d'une naissance ou d'un décès, les jumeaux, les témoins sans fiche. Un foyer ou un acte commun à plusieurs personnes n'est détaillé qu'une fois. Le texte d'un article n'est repris que si vous cochez les notes.
- **Rien n'est inventé** : chaque phrase vient d'une fiche. Une naissance déduite d'un âge est écrite « serait né vers… ». Plus vos fiches sont remplies, plus le récit est riche.
- **Repères historiques** : pour chacun, cinq faits de son époque au plus, avec son âge, les plus proches de lui d'abord (sa commune, sa région), et deux grandes inventions. Leurs références sont réunies à la fin. Décochez la case pour un récit sans eux.
- **Questions ouvertes** : ce qui manque encore, et les recherches prévues.

### Imprimer, retoucher, copier

- **Imprimer ou enregistrer en PDF** ouvre la fenêtre d'impression : choisissez votre imprimante, ou « Enregistrer au format PDF » (« Microsoft Print to PDF » dans l'application Windows). Sur iPad, touchez Partager dans l'aperçu.
- **Retoucher le texte** permet d'écrire dans le récit. L'arbre ne change pas.
- **Copier** met tout le texte dans le presse-papiers, à coller dans Word par exemple.

### Garder un récit et le reprendre

- **Enregistrer** garde le récit avec vos retouches, sous le nom que vous choisissez. Il apparaît en haut de l'écran, dans **Récits enregistrés** : cliquez sur son nom pour le rouvrir. Vous pouvez en garder plusieurs, et **Enregistrer une copie** pour une autre version.
- **Si l'arbre a changé depuis**, l'écran nomme chaque personne concernée et montre le nouveau texte. Vous choisissez : le **prendre**, ou **garder le vôtre**. Un passage que vous avez retouché est signalé, et n'est jamais remplacé sans votre accord.
- **Sources** : les numéros déjà donnés ne bougent pas ; une source nouvelle prend le numéro suivant. L'introduction, les questions ouvertes, les images d'actes et les index restent ceux du premier jour : pour les refaire, écrivez un nouveau récit.
- **Pas encore enregistré** s'affiche tant qu'il reste des retouches à garder. Vous pouvez aller voir une fiche et revenir : le texte vous attend, tant que Stemma84 reste ouvert.
- **Qui les voit** : le propriétaire et les éditeurs de tout l'arbre. Ni les lecteurs, ni les liens de partage, ni l'IA. Un récit supprimé se retrouve par l'historique des modifications.

### Vie privée

Les personnes vivantes et ce qui est marqué privé sont **absents** au départ. Cochez les cases pour les ajouter, avec l'accord des personnes vivantes. Les témoins d'un acte récent et les personnes sans fiche d'un recensement récent sont tus de même. Les notes et les articles de presse peuvent nommer quelqu'un : relisez avant de donner le récit.

Le récit est écrit par votre serveur, sans IA ni Internet. Il s'arrête à 400 personnes et 80 images d'actes ; les actes en PDF sont cités, sans leur image.

## Partager l'arbre avec la famille

**Réglages → Comptes et partage** (propriétaire seulement).

![Comptes et partage](images/fr/comptes.webp)

- **Ajouter un compte** : nom affiché, identifiant, et le rôle :
  - **éditeur** : saisit et modifie l'arbre, et voit tout ;
  - **lecteur** : consulte l'arbre sans rien modifier ; vous choisissez ce qu'il voit.

  Stemma84 affiche un **mot de passe provisoire** : transmettez-le à la personne (il n'est montré qu'une fois). Elle le change à sa première connexion. Si elle l'oublie, le bouton **Nouveau mot de passe** en donne un autre.
- **Créer un lien** : indiquez pour qui (« Cousins de la branche maternelle »), et pour combien de temps (7, 30 ou 365 jours, ou jusqu'à ce que vous le retiriez). Copiez l'adresse affichée et envoyez-la : en l'ouvrant, on consulte l'arbre comme un lecteur, sans compte ni mot de passe. Toute personne qui a l'adresse peut l'ouvrir : **Suspendre** ou **Supprimer** le lien quand il ne sert plus.
- **Choisir ce qui est montré** : au départ, un lecteur ou un lien ne montre que les personnes décédées, sans ce qui est marqué privé ; vous n'y apparaissez donc pas vous-même. Trois cases, à la création ou plus tard avec le bouton **Ce qui est montré**, ajoutent **les personnes vivantes**, **les fiches marquées privées**, et **les actes et notes privés** (événements, sources, images et notes). Pour tout partager sauf les actes et notes privés, cochez les deux premières. Un lien déjà envoyé suit le nouveau choix dès que la page est rechargée. Demandez leur accord aux personnes vivantes avant de les montrer.
- **Limiter un accès à une branche** : un compte ou un lien peut n'ouvrir qu'une partie de l'arbre : choisissez **Une branche seulement** à la création, ou plus tard avec le bouton **Branche**. Indiquez la personne de départ, puis ce qu'on prend autour d'elle :
  - **tout son côté** : ses ancêtres et tous leurs descendants (oncles, cousins…), avec les conjoints ;
  - **ses ancêtres** : avec les frères et sœurs de chacun ;
  - **ses descendants** : avec les conjoints.

  Le reste est invisible et interdit. Un éditeur limité modifie les fiches, les événements, les sources et les images de sa branche, et y ajoute des parents, conjoints et enfants, qui entrent d'eux-mêmes dans la branche. Il n'a pas l'import GEDCOM, l'historique, les fusions, ni les réglages communs (lieux, dictionnaires). Vous retrouvez et annulez ses modifications dans **Suivi → Historique des modifications**.

  À savoir : un acte commun à deux branches se lit en entier (image et transcription), avec les noms qu'il contient ; son titre et ses noms de fichiers ne nomment que les personnes montrées. Si la personne de départ est supprimée de l'arbre, ou si vous remplacez tout l'arbre par un import GEDCOM, l'accès ne montre plus rien : choisissez de nouveau une personne. Un éditeur limité travaille dans le navigateur : l'application Windows reliée au serveur recopie tout l'arbre, elle lui est donc fermée.
- **Laisser un éditeur brancher son IA** : la case **Peut brancher son IA**, décochée au départ, ouvre à un éditeur l'onglet **Accès de l'IA** de ses réglages. Son assistant a les mêmes limites que son compte, et ses propositions portent son nom dans votre liste. Décochez la case : l'accès s'arrête aussitôt.
- **Recevoir ce que la famille sait** : cochez **Peut m'écrire ce qu'il sait** (décoché au départ) sur un lien ou un compte lecteur. Un bouton **Je sais quelque chose** s'affiche alors sur l'accueil et sur chaque fiche. Les messages vous arrivent dans **Suivi → Messages de la famille** : **Garder en note**, **À vérifier : créer une recherche**, **Déjà traité** ou **Refuser**. Rien n'entre dans l'arbre sans vous.
- **Qui est tenu pour vivant** : tant qu'elles sont masquées, les personnes vivantes n'apparaissent nulle part (liste, arbre, tableau de bord, carte, sources). Est tenue pour vivante une personne sans aucun indice de décès : ni décès ou inhumation, ni naissance d'il y a 100 ans ou plus, ni mariage ou enfant né il y a 80 ans ou plus. Une date imprécise compte par le plus tard qu'elle permet : « entre 1920 et 1960 » vaut 1960, et « après 1920 » ne prouve rien. Une source que rien ne cite est masquée aussi. **Pour montrer une personne âgée dont la mort n'est pas notée** sans montrer les vivants, ajoutez-lui un décès, même sans date.
- **Règles de confidentialité** (troisième cadre) : changez la durée après la naissance (100 ans au départ, de 75 à 130), celle après un mariage ou un enfant (80 ans au départ, de 50 à 130), et le cas des **personnes sans aucune date** (tenues pour vivantes au départ). Le nombre de personnes tenues pour vivantes s'affiche une fois les règles enregistrées. Vous y choisissez aussi les cases cochées d'avance pour un nouvel accès ; les accès déjà créés gardent leur choix. Ces règles valent aussi pour l'export GEDCOM sans personnes vivantes et les anniversaires du tableau de bord.
- Pour masquer une personne décédée, un événement ou une source, cochez **Privé** (étiquette de la fiche, case de l'événement ou de la source). Les images d'une source privée sont cachées avec elle.
- Désactiver ou supprimer un compte ou un lien déconnecte aussitôt les appareils qui l'utilisent. Les connexions sont au **Journal d'activité**.
