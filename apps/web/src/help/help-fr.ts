/**
 * Textes de l'aide intégrée (bouton « ? »), en français. Mise en forme : voir
 * HelpButton.tsx. L'anglais est dans help-en.ts ; la vérification des types
 * échoue s'il y manque un texte.
 */
export const helpFr = {
  "help.open": "Aide : {title}",
  "help.close": "Fermer",

  // ---------------------------------------------------------------------------
  "help.dashboard.title": "Le tableau de bord",
  "help.dashboard.body": `L'accueil résume votre arbre : combien de personnes, d'ancêtres, de sources, ce qui reste à faire, et des graphiques pour voir d'où vient votre famille.

## Lire le tableau de bord
- Chaque **tuile** donne un chiffre clé (individus, ancêtres, événements, unions, sources, lieux, médias, recensements, recherches, corrections, sauvegarde). Le lien **Détail** ouvre l'écran correspondant.
- Les **graphiques** (naissances et décès par quart de siècle, ascendants par génération, origine des ancêtres…) montrent les chiffres au survol ; certains se déplient en tableau.
- Ce qui est **souligné en pointillés**, les lignes des classements et les barres du graphique se cliquent : un prénom, une génération, des jumeaux… ouvrent la **liste des personnes concernées**, avec sous chaque nom ce qui l'a fait retenir. Une commune ouvre sa fiche dans Lieux. **Précédent** revient au tableau de bord.
- La tuile **Ancêtres** compte les ancêtres de l'**individu principal** (vous, en général). Le bouton **Changer d'individu principal…** permet de le choisir.
- **Prénoms les plus originaux** : ceux de l'arbre que la France a le moins donnés depuis 1900, d'après l'Insee, avec les personnes qui les portent. Une faute de frappe peut s'y glisser : corrigez-la dans **Réglages → Dictionnaires**. **Voir tous les prénoms** ouvre la liste complète, avec les fêtes.
- **Ascendants par génération** donne l'**implexe** : la part des ancêtres déjà comptés ailleurs, parce que deux lignées se rejoignent.
- **Couples apparentés** : les conjoints qui ont un ancêtre commun, à trier par degré, période ou lieu. **Croisements entre branches** : deux de vos parents par le sang qui se sont unis sans être parents entre eux, par exemple un oncle paternel et une cousine maternelle.
- **Naissances multiples** : jumeaux, triplés…, leur part dans les accouchements, les sexes, les périodes, les branches et la survie à un an.
- **Grandes fratries** : les dix couples qui ont le plus d'enfants connus (cinq au moins). Cliquez sur le nombre pour voir les enfants, sur un nom pour ouvrir la fiche d'un parent.
- **Recensements par année** : les foyers et les personnes recensés, puis vos ancêtres trouvés et ceux **à chercher** (en vie cette année-là, mais absents). Cliquez sur le nombre pour savoir qui chercher. Une liste peut manquer aux archives, et un ancêtre avoir vécu hors de France.

## Limiter à une période
1. En haut à droite, tapez la première et la dernière année (par exemple 1700 et 1850).
2. Les chiffres datés (événements, naissances et décès, mariages, recensements, origine des ancêtres) ne comptent plus que cette période.
3. La croix efface la période.

## Personnaliser la page
1. Cliquez sur **Personnaliser**.
2. Les flèches déplacent un bloc, la croix le retire.
3. La liste **Ajouter un bloc** remet un bloc retiré ; **Disposition par défaut** revient à l'ordre d'origine.
4. Cliquez sur **Terminé**. La disposition est gardée sur cet appareil.`,

  // ---------------------------------------------------------------------------
  "help.people.title": "Les individus",
  "help.people.body": `La liste de toutes les personnes de l'arbre, rangées par nom de famille.

## Trouver une personne
- Tapez un nom ou un prénom dans la zone de recherche, en haut : la liste se réduit pendant la frappe (les accents ne comptent pas).
- La **barre A à Z** saute directement aux noms qui commencent par cette lettre.
- Les barres colorées à droite d'un nom montrent si la fiche est complète ; une pastille verte ✓ signale une fiche marquée **terminée**, une pastille orange le nombre de recherches et de corrections en attente.
- La liste **Génération** ne garde que les ancêtres d'une génération (1 : l'individu principal, 2 : ses parents…), dans l'ordre Sosa : un numéro qui manque est un ancêtre à chercher.
- La liste **Montrer** ne garde que les **conjoints apparentés**, les personnes **issues d'un couple apparenté** ou les **naissances multiples**. Les badges « Apparenté » et « Jumeaux » les signalent aussi dans la liste.

## Ouvrir et créer une fiche
- Un clic sur un nom ouvre sa **fiche** à côté de la liste.
- **+ Nouvelle personne** (au-dessus de la liste) : tapez prénoms, nom et sexe, puis **Créer la fiche**. La fiche s'ouvre, prête à être complétée ; une naissance vide y est déjà.
- Les noms sont mis en forme tout seuls : nom en majuscules, prénoms avec une majuscule (« jean dupont » devient « Jean DUPONT »).

Pour relier la personne à sa famille, ouvrez sa fiche et utilisez les rubriques **Parents** et **Unions** (voir l'aide de la fiche).`,

  // ---------------------------------------------------------------------------
  "help.person.title": "La fiche d'une personne",
  "help.person.body": `La fiche s'ouvre **en lecture** : à gauche la vie de la personne (événements, sources, notes), à droite sa famille (parents, frères et sœurs, unions et enfants).

## Lire
- Un clic sur un événement le **déplie** : date complète, lieu, détails, sources citées. Un second clic le replie.
- Le **point** devant un événement dit s'il est complet (plein), à compléter (orange : le survol dit ce qui manque) ou vide.
- Sur iPad, l'**Apple Pencil approché d'un nom**, sans toucher l'écran, montre une petite carte : années, naissance, décès, parents.
- **Famille proche**, en bas à droite : un petit arbre, toujours visible quand la fiche défile, des parents, des frères et sœurs, des conjoints et des enfants. Un clic ouvre la fiche du proche sans quitter l'écran, et le mode **Modifier** reste actif. Cliquez sur le titre pour replier l'encart ; le choix est retenu.
- Les noms des proches ouvrent leur fiche ; le bouton **Arbre complet** (ou la touche A) ouvre l'affichage complet de l'arbre, centré sur la personne.
- **« Apparentés, 6e degré »** sur une union : les conjoints ont un ancêtre commun. Un clic montre le lien, les degrés civil et canonique, la consanguinité des enfants et les deux lignées. **« Croisement »** : les deux conjoints sont apparentés à l'individu principal, mais pas entre eux.
- **« Jumeaux avec… »** au-dessus des frères et sœurs mène aux autres enfants de la même naissance.

## Modifier
1. Cliquez sur **Modifier**, en haut à droite : les commandes de saisie apparaissent. Le mode reste actif quand on passe à un proche, jusqu'à **Terminer**.
2. **Un clic sur la date ou le lieu** d'un événement, sur le prénom ou le nom, les modifie sur place : **Entrée** enregistre, **Échap** annule, **Tab** enregistre et passe à la suite.
3. Le crayon ✎ ouvre le formulaire complet : à côté du nom (identité), sur la ligne d'un événement, à côté d'une note.
   Pour **supprimer la personne**, le bouton rouge **Supprimer** est en haut de la fiche, à côté de **Terminer**. Une confirmation est demandée, et **Suivi → Historique des modifications** permet d'annuler.
4. En tête des événements, des boutons proposent ce qui manque : **+ Naissance**, **+ Décès**, **+ Profession**, **+ Autre événement…**
5. Le formulaire d'un événement montre le type, la date, le lieu et les images de l'acte ; le reste est sous **Plus de détails**. **Enregistrer et ajouter** (Maj+Entrée) enchaîne plusieurs événements.
   **Âge dans l'acte** : on l'écrit comme dans l'acte (« 52 ans », « 3 mois », « environ 40 ans »). Sans lui, l'âge est calculé d'après la naissance et montré en italique ; un triangle orange signale un âge qui ne concorde pas avec les dates. Sans date de naissance, celle-ci est **estimée** d'après l'âge de l'acte ; **Enregistrer comme naissance** la garde.
   **Notes** : la barre au-dessus de la zone de saisie met en gras, en italique, en liste ou ajoute un lien (aussi Ctrl+B, Ctrl+I). Les notes importées de Heredis en HTML s'affichent mises en forme.
6. Dans tous les formulaires : **Entrée** enregistre, **Échap** annule (Ctrl+Entrée dans une zone de texte).
7. Les **étiquettes** sous le nom (fiche terminée, privée, sans descendance…) s'allument et s'éteignent d'un clic. **Ajouter une photo**, en haut de la fiche, met un portrait.
8. Sur tablette ou téléphone, **faites glisser vers la gauche** un événement, une note ou une citation : **Modifier** et **Supprimer** apparaissent, même hors du mode Modifier. Un glissement jusqu'au bord supprime directement. Après une suppression, **Annuler** reste proposé quelques secondes en bas de l'écran.

## Registre matricule
En mode Modifier, **Registre matricule** (rubrique **Service militaire**) ouvre un formulaire qui suit la fiche matricule :
- la note **Service militaire** : classe, numéro matricule, bureau de recrutement, degré d'instruction, décision du conseil de révision, détail des services, campagnes, blessures, décorations, localités successives ;
- la note **Description physique** : cheveux, sourcils, yeux, front, nez, bouche, menton, visage, teint, taille, marques particulières ;
- si la personne n'en a pas encore, l'événement **Service militaire** (date d'incorporation, lieu, corps).
Les deux notes s'affichent à part des autres notes, une rubrique par ligne. Une note déjà nommée « Service militaire » ou « Description physique » est reprise : ce qu'elle contient hors des rubriques est gardé. Laissez vide ce que la fiche ne donne pas ; citez la source sur l'événement.

## Ajouter de la famille
1. En mode Modifier, dans **Parents** : **Ajouter le père**, **Ajouter la mère**, **Ajouter un frère ou une sœur**.
2. Dans **Unions** : **Ajouter un conjoint**, puis sous l'union **Ajouter un enfant**.
3. Choisissez **Nouvelle personne** (on la crée) ou **Personne de l'arbre** (on la cherche par son nom).
   Pour un nouvel enfant, sa **date et son lieu de naissance** se saisissent dans le même formulaire ; pour un conjoint marié, ceux du **mariage**. **Ajouter et ajouter un autre enfant** enchaîne une fratrie.
4. L'icône ⛓ barrée retire un lien sans supprimer la personne. Pour un enfant qui n'a pas les bons parents, voir ci-dessous. **Supprimer cette union** apparaît sous une union vide : ni conjoint, ni enfant, ni rien de rattaché.
5. **Jumeaux, triplés…** : Stemma84 les reconnaît quand les dates de naissance sont complètes et à un jour près. **Confirmer** ou **Écarter** le dit pour de bon ; si une date manque, **Naissance multiple…** permet de cocher les frères et sœurs nés en même temps.

## Un enfant n'a pas les bons parents
1. Ouvrez la fiche de l'**enfant**, puis **Modifier**.
2. Sous **Parents**, cliquez sur **Détacher de ces parents**, puis confirmez. Le couple garde son mariage et ses autres enfants.
3. Pour le rattacher aux bons parents : sur la fiche de l'un d'eux, sous la bonne union, **Ajouter un enfant**, puis **Personne de l'arbre**.

**Attention** : l'icône ⛓ barrée à côté du père ou de la mère fait autre chose. Elle retire ce parent du couple entier, donc aussi à **tous les frères et sœurs** ; Stemma84 vous prévient avant. En cas d'erreur, annulez dans **Suivi → Historique des modifications**.

## Citer une source
1. Sur la ligne d'un événement sans source, **+ Source** ; ou, l'événement déplié, **+ Citer une source**.
2. **Nouvelle source** : le titre est proposé (« Acte de naissance - DUPONT Jean ») ; complétez le dépôt d'archives, la cote, la vue et le lien.
3. Ou **Source de l'arbre** (ouvert d'emblée quand l'arbre a des sources) : des sources au nom des personnes sont suggérées ; les flèches et Entrée choisissent. Un même acte prouve souvent plusieurs faits (un mariage donne aussi les parents).
4. Précisez le type de preuve et la fiabilité, puis enregistrez.

Le crayon d'une citation modifie aussi le **dépôt, la cote, la vue et le n° d'acte** de sa source, sans quitter la fiche.

Les **images de l'acte** font partie de l'événement : déplié, il montre leurs vignettes (un clic ouvre la visionneuse). En mode Modifier, la corbeille d'une vignette retire l'image de l'acte, et **Ajouter l'image de l'acte** (ou un fichier déposé sur l'événement) la range dans la source citée, et crée la source de l'acte s'il n'y en a pas encore. Le champ **Images de l'acte** d'un nouvel événement fait de même à l'enregistrement.

## Voir tous les documents d'une personne
En haut de la fiche, **Documents (5)** ouvre toutes les images de ses actes, par date : événements, unions, sources de la personne, et actes où elle est nommée (témoin, parrain, acte notarié, recensement). Le nombre est celui des actes ; un acte de deux pages compte pour un. **Type d'acte**, dans la barre, n'en garde qu'une sorte. Les homonymes ne se mélangent pas.

Sous **Sources de la personne**, chaque source montre ses vignettes ; un clic sur son titre ouvre la source.

## Fusionner un doublon
En mode Modifier, **Fusionner…** réunit une autre fiche (la même personne saisie deux fois) dans celle-ci. Choisissez le doublon : un tableau met face à face la **personne 1** (cette fiche, qui reste) et la **personne 2** (qui disparaît). Pour **chaque détail qui diffère** (prénoms, nom, sexe, qualité, étiquettes, naissance, baptême, décès, inhumation…), cochez celui qu'on garde ; pour un événement, on peut aussi garder les deux. Rien n'est coché d'avance. **Inverser 1 et 2** garde plutôt l'autre fiche.

Tout le reste de la personne 2 passe à la personne 1 : autres événements, notes, sources, médias, recherches, unions et parents. Deux unions avec le même conjoint n'en font plus qu'une, avec tous les enfants. Le nom écarté reste comme autre nom, et les notes d'un événement écarté sont ajoutées à celles de l'événement gardé. Deux confirmations sont demandées avant d'appliquer ; la fusion s'annule ensuite depuis **Suivi → Historique des modifications**. On ne fusionne pas une personne avec son conjoint, son parent ou son enfant.

## Conclusions (cas difficiles)
En mode **Modifier**, **Écrire une conclusion** note la question, les preuves pour et contre avec leurs actes, votre conclusion et son degré : **certain**, **probable**, **possible** ou **non tranché**. Elle ne change aucun lien. Le récit de famille la reprend et dit ce qui n'est que probable. Un assistant branché sur Stemma84 peut la lire, sauf si elle est privée, et en proposer : rien n'est enregistré sans votre accord.`,

  // ---------------------------------------------------------------------------
  "help.tree.title": "L'arbre",
  "help.tree.body": `L'arbre montre la famille autour de la personne au centre. La barre de vues, en haut, change la façon de la voir ; le choix est retenu.

## Les vues
- **Ascendants** : les ancêtres au-dessus (de 1 à 15 générations), frères et sœurs à gauche, conjoints et enfants à droite.
- **Sablier** : ancêtres au-dessus, descendance en dessous.
- **Descendants** : enfants, petits-enfants… avec tous leurs conjoints.
- **Compact** : toute la descendance d'un ancêtre d'un coup, avec le lien de parenté de chacun ; la liste **Depuis** choisit l'ancêtre de départ.
- **Affichage complet** : tous les individus de l'arbre, chacun une fois : fratries, conjoints, leurs parents et leurs enfants. Les branches reliées à personne d'autre sont en dessous, les personnes sans aucun lien tout en bas. De loin, chacun est un rectangle de couleur : zoomez pour lire. Chaque union a sa couleur de trait, pour la suivre quand des traits se croisent ; un clic sur une personne épaissit les traits de ses unions et de ses parents. **Trouver quelqu'un dans l'arbre** amène la vue sur une personne.
- **Éventail** : les ancêtres en cercle, idéal pour 10 générations et plus ; l'ouverture se règle (180°, 240°, 360°).
- **Parenté** : le lien entre la personne au centre et une autre (« cousin issu de germain »), avec le schéma depuis l'ancêtre commun. **Voir dans l'arbre complet** montre le même chemin au milieu de toute la famille.
- **Frise** : la vie de la personne dans l'ordre, avec son âge et les événements de ses proches.

## Relier deux personnes
1. Dans l'**affichage complet**, cliquez sur **Relier deux personnes**. Depuis une fiche ouverte à côté de l'arbre, **Relier à…** prend cette personne comme personne 1.
2. Cliquez sur la personne 1, puis sur la personne 2, ou choisissez-les avec **Trouver quelqu'un dans l'arbre**.
3. La vue se cadre sur le chemin qui les relie, en traits épais ; le reste s'efface. Le bandeau dit le lien, par le sang ou par alliance.
4. Un clic sur un nom du bandeau change cette personne, les flèches inversent les deux. La **croix** ou la touche **Échap** quitte.

Pendant le choix, un clic n'ouvre pas la fiche. Une fois les deux personnes choisies, il l'ouvre de nouveau, et le chemin reste affiché. Si deux personnes sont parentes de plusieurs façons, seul le lien le plus proche est montré.

## Les repères
- **Plus on zoome, plus la vignette en dit** : dates complètes, lieux, profession, unions, enfants, parents.
- La **légende**, en haut à gauche du dessin, explique les couleurs et les traits de la vue ; un clic sur **Légende** la replie ou l'ouvre.
- **Trait double** entre deux conjoints : ils ont un ancêtre commun. **Tirets** : croisement, les deux conjoints sont de la famille de l'individu principal mais pas parents entre eux.
- **×2, ×3** : la personne figure plusieurs fois dans la vue ; au survol, toutes ses places s'éclairent. Dans l'affichage complet, où chacun n'est dessiné qu'une fois, le chiffre compte ses places dans l'ascendance de l'individu principal.
- Les **jumeaux** partent d'un même trait et portent le badge « Jumeaux ».
- On masque ces repères dans **Réglages → Affichage**.
- **Imprimer**, au-dessus de l'arbre, prépare la vue affichée pour l'impression, avec sa propre aide.

## Se déplacer
- **Glisser** (souris ou doigt) déplace l'arbre ; la **molette**, le pincement ou les boutons − et + zooment ; **Voir tout l'arbre**, à côté, montre tout.
- **Un clic** sur une carte ouvre sa fiche à côté, sans déplacer l'arbre ; **Centrer**, en haut de la fiche, met la personne au milieu. Le bouton **Centrage auto**, au-dessus de l'arbre, le fait à chaque clic ; le choix est retenu sur l'appareil.
- **Un double-clic** ouvre la fiche en grand, en mode Modifier. La **croix** de la fiche, ou un clic sur le **fond de l'arbre**, la referme.
- **Largeur de la fiche** : faites glisser la petite barre entre l'arbre et la fiche ; un double-clic dessus rend la largeur d'origine. Le choix est retenu sur l'appareil.
- **Personne précédente**, sous le nom, revient à la personne qui était au centre avant ; la flèche à côté repart dans l'autre sens. Les flèches tout en haut de l'écran, elles, changent d'écran.
- **Individu principal** recentre l'arbre sur vous ; **Définir comme individu principal** fait de la personne au centre le point de départ (Sosa 1).

## Ajouter des proches
- Passez d'abord en **mode édition** : bouton **Modifier l'arbre** (crayon) en haut, ou touche **E**. Le bouton devient **Mode édition**, en couleur, tant qu'il est actif ; le choix est retenu. Hors de ce mode, l'arbre se consulte sans risque de clic malheureux.
- Les cases **« + » en pointillés** sont les parents inconnus : un clic pour les créer ou les choisir dans l'arbre.
- Le petit **+** rond au coin d'une carte propose Père, Mère, Conjoint, Enfant, Frère ou sœur.
- Pour chacun : **une nouvelle personne** (nom, prénom, sexe, et si vous les connaissez date et lieu de naissance et de décès), ou **quelqu'un déjà dans l'arbre**, à chercher par son nom. Pour un enfant, le lien (biologique, adopté…) ; pour un conjoint, le type d'union et le mariage. L'ajout est enregistré aussitôt.
- Les boutons **Ajouter un enfant** et **Ajouter un conjoint** sont au-dessus de l'arbre ; la liste **Union** choisit le couple qui reçoit l'enfant.`,

  // ---------------------------------------------------------------------------
  "help.sources.title": "Les sources",
  "help.sources.body": `Toutes les sources de l'arbre : actes, registres, recensements, documents. Une source citée prouve un événement ou un fait.

## Trouver une source
- La zone de recherche porte sur le titre, la cote et le dépôt d'archives.
- **Aussi dans le texte des actes** : la recherche porte aussi sur les transcriptions et les notes des sources. Un extrait s'affiche sous chaque source trouvée, et les mots sont surlignés jusque dans la transcription.
- Tous les mots tapés doivent s'y trouver ; « entre guillemets », ils doivent se suivre. « labour » trouve laboureur et labourage.
- Un nom de famille trouve aussi ses **variantes** (Réglages → Dictionnaires → Noms de famille).
- **Orthographes proches** accepte en plus ce qui se prononce ou s'écrit presque pareil : DUPONT, DUPOND, DUPON.
- **Filtres**, sous la recherche : pour chaque critère, choisissez « avec » ou « sans » : **transcrites** ou **sans transcription**, **avec images** ou **sans image**, avec ou sans cote, citées ou non, privées ou non. **Type d'acte** ne garde que les naissances, les baptêmes, les décès… (plusieurs à la fois si vous voulez). Plusieurs filtres se combinent : par exemple **Avec images** et **Sans transcription** donnent les actes qui restent à transcrire. Le nombre à côté de chaque choix dit combien de sources on obtiendrait. Un second clic retire un filtre ; **Tout afficher** les retire tous.
- Sur chaque ligne, **T** signale une source transcrite et **M** une source avec images (repères réglables dans Réglages → Affichage).

## Créer une source
- Le plus simple : depuis la fiche d'une personne, **+ Citer une source** sous l'événement ; le titre et le type sont proposés.
- Ou ici : **+ Nouvelle source**, pour une source à citer plus tard.
- Collez le **lien** de l'acte en ligne : quand il contient la cote et la vue (souvent le cas), le formulaire les propose dessous ; **Reprendre** remplit les champs.

## Un article de presse
Choisissez le type **Presse** : le formulaire demande alors le **journal**, la **date du numéro**, le **genre d'article** (avis de décès, nécrologie, fait divers, annonce légale…), la **page** et la **colonne**. Le titre se compose seul : « Avis de décès - Le Petit Exemple - 14 juillet 1934 ».
Un lien Gallica ou RetroNews donne souvent la page, la date ou le journal : le formulaire les propose sous le lien ; **Reprendre** remplit les champs.

## Le titre des sources
Les titres suivent la forme « Acte de naissance - DUPONT Jean Pierre » et se mettent à jour tout seuls quand on corrige un nom. Pour garder un titre à soi, décochez **Titre automatique** dans le formulaire de la source.

Les images de l'acte sont renommées en même temps que le titre ; leur nom d'origine est gardé.

Si une source est citée par deux événements du même type pour des personnes différentes (deux mariages pour un seul acte), son titre garde les personnes de son titre d'origine, ou ne change plus. **Contrôle des données** la signale : retirez la citation erronée.`,

  // ---------------------------------------------------------------------------
  "help.actEntry.title": "Saisir un acte",
  "help.actEntry.body": `Remplir une seule page à côté de l'image d'un acte : naissance, baptême, mariage, décès, sépulture, ou un recensement par foyer.

- Ouvrez l'acte depuis **Sources**, **Médias** ou la fiche d'une personne, puis **Saisir cet acte** ; ou **Saisir un acte**, en haut de la liste des sources, pour partir d'un nouveau fichier.
- L'image s'agrandit à la molette ou à deux doigts. Tirez son bord pour lui donner plus ou moins de place.
- Dès qu'un nom est tapé, les personnes ressemblantes de l'arbre sont proposées avec la raison. Rien n'est relié sans votre clic : choisissez **C'est cette personne**, sinon une nouvelle fiche sera créée.
- Un témoin, un déclarant, un parrain ou une marraine sans fiche est cité par son nom dans la note de l'acte. S'il s'agit du père ou d'une autre personne de la page, dites-le dans la liste à côté de son rôle.
- **Vérifier avant d'enregistrer** montre tout ce qui sera créé ou modifié. Quand l'acte et l'arbre se contredisent, c'est vous qui choisissez. Rien n'est écrit avant **Enregistrer l'acte** (**Enregistrer le foyer** pour un recensement).
- Une naissance est estimée d'après l'âge quand l'arbre n'en a pas ; décochez-la pour la laisser vide.
- L'acte est cité comme source sur chaque fait. **Annuler toute la saisie** retire tout d'un coup ; plus tard, passez par Suivi → Historique.
- Votre page est gardée sur cet appareil tant qu'elle n'est pas enregistrée. L'image d'un nouveau fichier, elle, est à choisir à nouveau.

## Un recensement, foyer par foyer
1. Choisissez **Recensement**, puis l'année, la commune et l'adresse.
2. Une ligne par personne, dans l'ordre de la liste ; la première est le chef de ménage. Dans « Âge ou année de naissance », tapez **35 ans** ou **1866**.
3. Le chef et sa famille auront une fiche ; un domestique ou un pensionnaire est gardé par son nom, dans ce foyer. Chaque ligne peut être changée.
4. **Arbre du foyer**, au-dessus des lignes : cliquez pour l'ouvrir, chacun y est à sa place. Fond vert ✓ : fiche choisie ; bord vert ? : à confirmer ; + en tirets : sans fiche ; pâle : dans l'arbre mais pas dans la liste. Un lien en pointillés n'est donné que par la liste. Cliquez sur une personne pour aller à sa ligne. **Famille proche**, sous chaque fiche proposée, aide à reconnaître la bonne : elle est en orange plein, ses proches cités dans le foyer sont cochés, les autres sont pâles. Ces arbres ne relient personne.
5. **Le même foyer au recensement précédent** : choisissez-le pour voir les arrivées et les départs. Une raison n'est donnée que si l'arbre la connaît.
6. **Vérifier avant d'enregistrer** propose les liens de parenté, cases vides : seuls ceux que vous cochez sont créés.

- **Le foyer continue sur la page suivante** : cliquez sur **Ajouter la page suivante** au-dessus de l'image. Les images sont rangées ensemble, dans l'ordre. Quand l'IA annonce plusieurs pages, elles s'affichent d'elles-mêmes si Stemma84 les trouve ; sinon, il dit laquelle manque.
- Sur la fiche, dépliez l'événement Recensement puis **Voir le foyer**.
- **Un autre foyer sur la même page** : après l'enregistrement, **Autre foyer de cette page** garde l'image. Si le recensement a plusieurs images, cochez **Ce foyer est sur cette page** sur celles du foyer.
- Pour corriger un foyer enregistré, dépliez-le dans **Recensements** puis **Modifier ce foyer**.

## Vérifier les foyers lus par l'IA
1. Dans **Recensements**, cliquez sur **Commencer**. Les foyers s'enchaînent, famille par famille, de la plus ancienne année à la plus récente.
2. Comparez la liste à l'image. Les lignes sûres sont déjà cochées ; le crayon en corrige une.
3. Répondez aux questions en orange. Le petit arbre ne paraît que là. Au clavier, tapez le chiffre de la réponse.
4. **Conforme à l'image, suivant** (Ctrl + Entrée) enregistre et ouvre le foyer suivant. **Plus tard** passe sans enregistrer. **Annuler** retire le dernier foyer enregistré et le rouvre.

- Rien n'est créé ni relié sans votre clic. **Ce qui sera enregistré** en donne le détail.
- **L'image manque ?** Si vous l'avez déjà mise dans le dossier d'import, Stemma84 la reconnaît à son nom de fichier : **C'est ce fichier** l'affiche. Sinon, **Dossier d'import** montre tous ses fichiers. Si l'image n'est pas dans l'arbre, **Voir la page aux archives** l'ouvre ; téléchargez-la et déposez-la ici, ou copiez-la puis **Coller**, pour la garder à côté. Quand le lien mène à l'image elle-même, **Télécharger l'image** suffit. Vous pouvez aussi **Enregistrer sans image, suivant**.`,
  "help.deed.title": "Les actes notariés et les successions",
  "help.deed.body": `Un contrat de mariage, un testament, un inventaire ou un partage dit souvent plus que l'état civil : qui hérite, de quelle part, et de quoi vivait la famille. Stemma84 garde ces informations **sur la source**, telles que l'acte les écrit.

## Détailler un acte
1. Ouvrez l'acte dans **Sources**. Son type doit être **Acte notarié**.
2. Cliquez sur **Détailler l'acte**, puis choisissez le **genre d'acte** : contrat de mariage, testament, donation, inventaire après décès, partage, déclaration de succession, vente, bail, obligation ou rente, quittance, tutelle.
3. Notez le **notaire**, sa résidence, et le **contrôle ou l'enregistrement** : il aide à retrouver l'acte dans les tables.
4. **Personnes** : une ligne par nom, avec son rôle (défunt, héritier, vendeur, témoin…), la parenté écrite dans l'acte et sa part. Celles que la source concerne déjà sont proposées.
5. **Relier à une fiche** : l'acte paraît alors sur la fiche de cette personne, dans **Actes notariés et successions**. Un nom sans fiche reste noté.
6. **Biens** : une ligne par bien, avec sa valeur comme l'acte l'écrit.

La date de l'acte est celle de la source (**Date du document**).

## Les valeurs
- « 1 200 livres 10 sous 6 deniers », « 350 fr. 50 » ou « 20 000 euros » sont compris, et le **total** se calcule seul. Les dettes sont retirées.
- Livres, francs et euros ne sont jamais mélangés ni convertis.
- Une valeur que Stemma84 ne sait pas lire (« 3 écus ») reste écrite, et l'écran dit qu'elle n'est pas comptée.

## Des pistes, jamais des liens
- **Sans fiche** signale un héritier, un vendeur… que l'arbre ne connaît pas encore.
- **Enfants de l'arbre que l'acte ne nomme pas** : quand un défunt et ses héritiers sont notés, Stemma84 compare avec ses enfants connus. Un enfant mort avant l'acte n'est pas signalé.
- Rien de tout cela ne crée de parenté : c'est à vous de rattacher les personnes.

## Vie privée
Pour un lecteur ou un lien de partage, une personne masquée laisse une ligne vide, et les biens de l'acte sont cachés avec elle. Dans un acte récent, les noms sans fiche et les biens sont toujours cachés.`,

  "help.source.title": "La fiche d'une source",
  "help.source.body": `Tout ce que l'on sait d'une source : ses références, ses images, sa transcription, et qui la cite.

## Ajouter les images de l'acte
1. Remplissez d'abord le dépôt, la cote et la vue (crayon ✎) : ils servent à nommer le fichier.
2. Cliquez sur **Ajouter des images** et choisissez les photos ou scans (JPEG, PNG, WebP, TIFF, BMP ou PDF, 30 Mo au plus). Un TIFF ou un BMP est converti en JPEG au moment d'être rangé, en pleine résolution ; un TIFF de plusieurs pages donne une image par page.
   **Choisir dans les médias** prend plutôt une image déjà dans l'arbre (la même page qu'un autre acte, par exemple) : recherchez-la par nom de fichier, acte, personne ou vue, puis **Choisir**. Elle reste dans son acte, et une copie est rangée dans celui-ci sous son nom. **Dossier d'import** prend une image que vous avez copiée dans ce dossier du serveur ; elle le quitte une fois rangée. Les mêmes boutons existent sur un événement en mode Modifier et dans le formulaire d'un nouvel événement.
3. Les fichiers sont copiés, renommés et rangés automatiquement dans le dossier des médias.

Un clic sur une vignette ouvre la **visionneuse** : la loupe ou un double-clic passe en taille réelle, deux doigts agrandissent, Échap ferme. S'il y a plusieurs images, **faites glisser** l'image (doigt ou souris), ou utilisez les flèches posées dessus, celles du clavier ou les vignettes du bas ; un bouton de la barre masque ces vignettes. Une image agrandie se déplace au lieu de changer : passez alors par les flèches.

## Retirer une image
La corbeille d'une vignette, dans la source ou dans l'événement déplié de la fiche d'une personne (mode Modifier), retire l'image de cet acte seulement, après confirmation. L'acte, ses citations et sa transcription restent ; la même page rangée dans un autre acte aussi.
- **Retirer** garde le fichier. **Remettre l'image** annule aussitôt ; plus tard, passez par l'historique des modifications.
- **Retirer et effacer le fichier** : seule une sauvegarde pourrait rendre le fichier.

## Transcrire l'acte
1. Cliquez sur **Transcrire** : l'image s'affiche en grand, la zone de texte à côté.
2. Zoomez à la **molette**, à deux doigts, ou avec **−** et **+**, déplacez l'image en la faisant glisser.
3. Les boutons **[illisible]**, **[?]**, **[sic]**, **[…]** insèrent ces signes à l'endroit du curseur.
4. **Ctrl+S** ou **Enregistrer** enregistre.
5. La visionneuse ouverte depuis l'image de l'acte, dans un événement de la fiche, permet aussi de transcrire. Sur iPad, l'Apple Pencil écrit à la main dans la zone de texte.

## Annoter l'image
1. Dans la visionneuse, cliquez sur **Annoter** : stylo, surligneur, gomme et quatre couleurs apparaissent sous la barre.
2. Entourez, soulignez, surlignez. À l'Apple Pencil, le trait s'épaissit quand on appuie ; le doigt, lui, déplace l'image.
3. **Annuler** (Ctrl+Z) défait le dernier trait. Tout s'enregistre seul ; l'image d'origine n'est jamais modifiée.
4. **Terminer** pour quitter. L'œil de la barre masque ou montre les annotations.

## Citée par
La liste des événements et des personnes qui citent la source, avec un lien vers chaque fiche. Supprimer une source retire aussi toutes ses citations.

## Personnes nommées dans l'acte
Témoins, parrain, marraine, déclarant, parent cité : **Relier une personne nommée** relie à l'acte quelqu'un qui est dans l'arbre, avec son **rôle** et une précision. L'acte paraît alors sur sa fiche, sous **Nommé dans d'autres actes**. Quand l'acte est transcrit, les personnes qu'il semble nommer sont proposées : vérifiez qu'il ne s'agit pas d'un homonyme. Le même bouton existe dans l'événement déplié d'une fiche, en mode Modifier.

## Personnes nommées dans un article
Pour un article de presse, la liste s'appelle **Personnes nommées**. **Relier une personne nommée** choisit une personne de l'arbre, ou la crée (prénom, nom, sexe), et note son **rôle** comme l'article le dit (« le défunt », « sa veuve », « son gendre »). L'article s'ajoute aux sources de sa fiche et paraît sur sa chronologie, à la date du numéro. Une personne créée ici reste à rattacher à sa famille depuis sa fiche.`,

  // ---------------------------------------------------------------------------
  "help.media.title": "Les médias",
  "help.media.body": `Toutes les images de l'arbre en vignettes : les images d'actes (rangées dans leur source), les portraits et les images des lieux.

## Parcourir
- Les boutons **Tout**, **Actes**, **Portraits** et **Lieux** filtrent ; **Inutilisés** s'y ajoute s'il y a des images qui ne servent nulle part. La recherche porte sur les noms, le titre de la source, le lieu et le nom du fichier.
- **Type d'acte** ne garde que les naissances, les baptêmes, les mariages… d'après l'acte lié, un genre d'image de lieu (cadastre, carte postale…), ou ce qui est **sans acte**. Une page qui porte plusieurs actes apparaît sous chacun. **Trier par** : date d'ajout, type ou nom.
- La liste montre quatre lignes d'images ; les quatre suivantes viennent quand on descend. Les vignettes sont de petites copies ; l'original n'est jamais modifié et s'ouvre en pleine qualité.
- Sous chaque vignette, le titre ouvre la source et les noms ouvrent les fiches.
- Une page qui porte plusieurs actes est marquée **2 actes** (ou plus), avec les autres actes sous la vignette.
- Un clic sur l'image l'agrandit ; faites-la glisser, ou utilisez les flèches, pour passer à la suivante. Échap ferme.

## Supprimer une image
La corbeille d'une vignette demande **Supprimer aussi le fichier sur le serveur ?** « Non » retire l'image de l'arbre et garde son fichier ; « Oui » efface le fichier, que seule une sauvegarde pourrait rendre. Pour faire le tri en une fois : Outils → Ménage.

## Rangement des fichiers
Les actes sont rangés par type, puis par numéro de département : **naissances/30**, **mariages/84**… À l'étranger, par pays : **naissances/Autriche**. Sans lieu connu : **naissances/sans-departement**. S'il reste des images à ranger, le propriétaire voit la liste en haut de l'écran et décide ; rien ne bouge avant.

## Rattacher un dossier d'images déjà nommées
Pour qui a déjà un dossier d'actes bien nommés (par exemple « AD30_5E1234_0071_naissance_DUPONT_Jean.jpg ») :
1. Cliquez sur **Rattacher un dossier**, puis **Choisir le dossier…**. Rien n'est envoyé à ce stade : seuls les noms des fichiers sont lus.
2. Stemma84 lit dans chaque nom le département, la cote, la vue, le type d'acte et la personne, et propose la source qui correspond (ou une source à créer).
3. Vérifiez le tableau : décochez ce qui ne convient pas, choisissez quand plusieurs sources sont possibles. **Déjà dans l'arbre ?** : l'acte existe peut-être déjà ; dites s'il faut l'utiliser ou en créer un nouveau, pour éviter un doublon.
4. Cliquez sur **Rattacher les … fichiers cochés** : les fichiers sont envoyés un par un et rangés. L'ordre des images de chaque acte est vérifié à la fin.

## L'ordre des images d'un acte
- Recto, verso, vues successives : chaque image se range d'après le nom de son fichier (vue 0071 avant 0072, recto avant verso).
- Pour changer l'ordre, faites **glisser** une vignette dans la source (ou dans l'événement, en mode Modifier), ou utilisez les flèches ‹ › sous la vignette. Le bouton ✥ la déplace vers une autre source.
- **Une page qui porte plusieurs actes** (un baptême et une sépulture sur la même vue) : le bouton ⧉ sous la vignette rattache aussi la page à un autre acte, en proposant d'abord les sources de la même cote. Chaque acte a sa copie, à son nom. Sous la vignette, **Même page que :** donne les autres actes de la page. Quand une source a une cote et une vue déjà rangées pour un autre acte, sa fiche propose la page : **Rattacher à cet acte**.
- **Ordre des images à vérifier**, en haut de cet écran, liste les actes dont l'ordre ne suit pas les noms des fichiers ; **Remettre dans l'ordre des noms** le rétablit.`,

  // ---------------------------------------------------------------------------
  "help.places.title": "Les lieux et la carte",
  "help.places.body": `Deux onglets : **Carte** et **Index des lieux**.

**Index des lieux** (comme dans Heredis) : tous les lieux en tableau, triables d'un clic sur le titre d'une colonne. La colonne **S** montre les subdivisions (point jaune : au moins une est placée). Choisissez un lieu (Ctrl ou Maj pour plusieurs), puis **Modifier**, **Remplacer par…** (fusionner des doublons : les événements et les images passent à l'autre lieu), **Voir sur la carte**, ou **Supprimer les lieux inutilisés**. Un seul lieu choisi montre ses **subdivisions** (adresse, hameau, lieu-dit) : le crayon les renomme ou les place, pour tous leurs événements.

**La fiche du lieu** : **Chercher sur OpenStreetMap ou à l'IGN** puis **Compléter** (seulement ce qui manque) ou **Remplacer** (tout) ; **Respecter la saisie** ; une note ; les **variantes** (ancien nom, autre orthographe).

**Carte** : à gauche, la liste des lieux de l'arbre ; à droite, la carte.

## Explorer la carte
- **Afficher** : tout l'arbre, les ancêtres ou les descendants d'une personne, ou le **parcours** d'une personne (ses lieux reliés dans l'ordre des dates).
- **Événements** et **Années** limitent ce qui est montré.
- **Points** ou **Densité** : les points se regroupent quand on dézoome ; la densité colore les zones les plus présentes.
- **Fond de carte** : OpenStreetMap, plan IGN, carte de l'état-major (1820-1866) ou de Cassini (XVIIIe siècle), pratiques pour retrouver un hameau disparu.
- Un clic sur un point ou un lieu de la liste ouvre sa fiche : ses images, et tout ce qui s'y est passé, avec un lien vers chaque personne.

## Les images d'un lieu
Cadastre, carte ancienne, carte postale, photo… : sur la fiche du lieu, **Ajouter des images** (ou déposez les fichiers dessus). **Choisir dans les médias** reprend une image déjà dans l'arbre, sans la copier.
- Tout est facultatif : **genre** (choisissez dans la liste ou tapez le vôtre), titre, date, lieu-dit et **provenance**. Genre et année sont proposés d'après le nom du fichier.
- Un clic sur la vignette ouvre l'image en grand ; un PDF s'ouvre dans un nouvel onglet.
- Le crayon modifie, la corbeille retire l'image du lieu (**Remettre l'image** annule).
- **Image privée** : les lecteurs et les liens de partage ne la voient pas, sauf si vous leur montrez les actes privés.
- Un lieu qui a des images n'est pas « inutilisé » et ne se supprime pas : retirez-les d'abord, ou remplacez-le par un autre lieu, qui les reprend.

## Placer les lieux sur la carte
1. **Placer les communes connues** donne d'un coup leurs coordonnées aux communes françaises reconnues sans ambiguïté.
2. Pour les autres (homonymes, lieux-dits, étranger) : ouvrez le lieu, **Modifier**, puis **Cliquer sur la carte** à l'endroit voulu.
3. **Ajouter un lieu** : cherchez la commune dans le catalogue (communes actuelles et disparues), ou saisissez-la à la main.
4. Un lieu étranger pris pour une commune française (Vienne en Autriche placée en Isère) : **Modifier**, **Ce lieu n'est pas en France**, tapez le pays, puis **Cliquer sur la carte**. Tous ses événements suivent.

En saisissant un événement, le champ **Lieu** propose sous lui les lieux possibles du nom tapé : ceux de l'arbre, les communes du catalogue, et « dans un autre pays ».

Les fonds de carte viennent d'Internet : ces services voient la zone affichée, jamais les noms de l'arbre.`,

  // ---------------------------------------------------------------------------
  "help.census.title": "Les recensements",
  "help.census.body": `Tous les foyers recensés de votre arbre, qu'ils aient été saisis d'un bloc ou fiche par fiche.

- **Chercher** : tapez un nom, une commune ou une adresse.
- **Filtrer** : choisissez une commune, une année, ou les deux. Le nombre de foyers est écrit à côté de chaque commune. **Effacer les filtres** remontre tout.
- **Trier par** commune (les foyers sont alors réunis sous son nom), année (la plus ancienne ou la plus récente d'abord) ou nom du chef de foyer. Votre choix est gardé sur cet appareil.
- Cliquez sur un foyer pour voir ses membres, et ce qui a changé depuis le recensement précédent quand vous l'avez choisi. Un nom souligné ouvre la fiche.
- **Modifier ce foyer**, sous un foyer déplié, le rouvre à côté de son image. Le crayon corrige une ligne ; **Choisir une autre fiche** montre à nouveau les personnes ressemblantes ; **Choisir une fiche** relie un nom gardé sans fiche. Les fiches suivent la correction, et **Annuler la modification** remet tout comme avant.
- **Ajouter un lien de parenté**, sous le crayon, relie deux personnes du foyer, même si la liste n'écrit aucun lien. Chacune doit avoir une fiche, choisie ou à créer.
- **Compléter ce foyer** : pour un recensement saisi fiche par fiche, qui devient alors un foyer.
- **Supprimer ce foyer**, sous un foyer déplié, retire un foyer saisi en double. Les personnes, leurs événements, la source et les images restent ; **Annuler** le rétablit.
- **Foyers à saisir** : le recensement est rangé dans les sources, mais pas encore le foyer. **Saisir le foyer** ouvre la page à remplir à côté de l'image.
- **Saisir un recensement** part d'une page vide : déposez ou collez l'image.
- **Commencer** : les foyers lus par l'IA s'ouvrent l'un après l'autre pour que vous les vérifiiez. Seules les vraies questions ressortent, en orange.`,
  "help.searchLog.title": "Le journal des dépouillements",
  "help.searchLog.body": `Ce que vous avez déjà parcouru aux archives, avec ou sans résultat, pour ne pas relire deux fois le même registre.

## Noter un dépouillement
1. Cliquez sur **Nouveau dépouillement**.
2. Indiquez la **commune**, les **années** et les **types d'actes** parcourus. Une seule année : laissez « À l'année » vide.
3. Choisissez le **résultat** : **Trouvé**, **Rien trouvé** ou **À reprendre** (registre pas terminé).
4. Au besoin, ajoutez ce que vous cherchiez, la cote et les vues, le lien vers le registre, les lacunes constatées.

## Ai-je déjà regardé ?
Tapez la commune ou le nom cherché, puis choisissez un type d'acte et une **année** : seules les lignes qui couvrent cette année restent.

## Différence avec les Recherches
Les **Recherches** disent ce qu'il reste à trouver pour une personne. Le journal dit ce qui a été lu, registre par registre. Il n'est rattaché à aucune personne, ne passe pas dans l'export GEDCOM et n'est pas montré aux lecteurs ni aux comptes limités à une branche.

## Avec Claude
Si vous avez branché un assistant, il lit ce journal avant de vous conseiller un registre, et peut proposer d'y ajouter ou d'y compléter une ligne : elle attend votre accord dans **Propositions de l'IA**.

## Les recherches de l'IA
L'onglet **Par l'IA** montre ce que l'assistant a cherché lui-même : pour qui, où, avec quels mots, et le résultat. Il le note seul, sans vous demander d'accord, car rien n'entre dans l'arbre.
- Avant de chercher, il relit ce journal et ne refait pas la même recherche.
- **Du nouveau depuis** : ce que l'arbre a appris ensuite sur la personne et ses proches (date, parent, acte…). Si cela change la recherche, il peut la recommencer, et dit pourquoi.
- Pour qu'il en refasse une, demandez-le-lui, ou effacez la ligne avec la corbeille.

Son accès doit permettre les propositions ; avec un accès en lecture seule, il lit ce journal sans pouvoir y écrire.`,
  "help.roadmap.title": "La feuille de route",
  "help.roadmap.body": `Vos recherches **à faire** et **en cours**, rangées pour une visite aux archives : par **dépôt**, puis par **commune** et par **registre**.

## Avant la visite
1. Dans **Recherches**, indiquez la commune, le département, le registre et au besoin le **dépôt d'archives**. Sans dépôt choisi, la recherche va aux Archives départementales de son département.
2. Choisissez un dépôt dans la liste pour n'avoir que celui-là.
3. Cliquez sur **Imprimer** (la case devant chaque ligne se coche au crayon), ou gardez l'écran ouvert sur la tablette.

## Déjà dépouillé
Chaque recherche est comparée au **journal des dépouillements** : même commune, même type d'acte, année attendue comprise dans les années parcourues. La mention dit aussi si le registre est à reprendre, si seules les tables décennales ont été vues, ou pour quelles autres années il a été vu. **Masquer ce qui est déjà dépouillé** retire les registres lus en entier.

La comparaison se fait sur le **nom de la commune** : écrivez-le de la même façon (les accents et les traits d'union ne comptent pas).`,
  "help.entourage.title": "L'entourage qui revient",
  "help.entourage.body": `Les personnes qui reviennent autour d'une famille : des **pistes** à vérifier dans les actes, jamais une preuve de parenté.

## Témoins, parrains et marraines
Une personne témoin, parrain, marraine ou déclarant dans **au moins deux actes** d'un même foyer (un couple et ses enfants), sans en faire partie. **Un seul acte** suffit si cette personne porte le nom d'un des conjoints, ou une de ses variantes, sans lien connu : c'est souvent un parent à retrouver. L'officiant est écarté : le maire ou le curé reviendraient partout.

## À la même adresse
Des personnes de foyers différents avec la même commune et la même **subdivision du lieu** (hameau, rue, maison), dans les naissances, décès, recensements et résidences. Les mariages, les baptêmes et les lieux publics (mairie, hôpital, église…) sont écartés.

## Ce qu'il faut pour que cela marche
- Les témoins doivent être **reliés aux actes** (sur la source : les personnes nommées). Un nom seulement écrit dans une transcription n'est pas compté.
- Les adresses doivent être saisies de la même façon, dans **Subdivision du lieu**.

**Déjà liés dans l'arbre** signale un lien que vous avez vous-même établi.

Un assistant branché sur Stemma84 peut lire ces pistes.`,
  "help.research.title": "Les recherches à faire",
  "help.research.body": `Un tableau, comme un tableur, des actes à trouver aux archives : quoi chercher, où, et où vous en êtes.

## Préparer la liste
1. Cliquez sur **Actualiser** : Stemma84 propose une recherche « à faire » pour chaque acte de l'arbre qui n'a **aucune source** (naissance, mariage, décès, recensement…). Le nombre est annoncé avant de créer.
2. Ou **+ Nouvelle recherche** pour en ajouter une à la main : personne, acte, commune, registre, vue estimée, lien vers les archives en ligne.

## Travailler
- **Liste** ou **Tableau** (en haut à droite) : le tableau range les recherches en une colonne par statut ; glissez une carte dans une autre colonne pour changer son statut. Le choix est retenu par votre navigateur.
- Par défaut, l'ordre est celui du travail : statut, puis priorité. Un clic sur le **titre d'une colonne** trie autrement (un second clic inverse l'ordre).
- Au départ, seules les recherches à faire et en cours sont montrées. **Terminées** ajoute les « Trouvé » et les « Introuvable ».
- Les **pastilles de statut** (À faire, En cours, Trouvé, Introuvable) filtrent et donnent le nombre de chacun ; les listes filtrent par acte et par département.
- **Où chercher** : **À chercher en ligne**, **Sans date ni lieu** (rien ne dit où chercher), ou **Trop récent pour être en ligne** (naissance de moins de 100 ans, mariage de moins de 75 ans, décès de moins de 25 ans : les archives ne publient pas encore ces registres). Les seuils se changent à côté de la liste et sont retenus par votre navigateur.
- Le total en haut ne compte pas les recherches **sans date ni lieu** : leur nombre est donné à part.
- Le **statut se change directement dans le tableau** ; le crayon ouvre la ligne entière, la corbeille la supprime.
- Le nom de la personne ouvre sa fiche.

## Plusieurs lignes d'un coup
1. Cochez les lignes (la case du titre coche toutes celles qui sont affichées, par exemple après un filtre par département).
2. Dans la barre qui apparaît sous le tableau, donnez-leur le même statut ou la même priorité, ou supprimez-les.

## Supprimer les recherches terminées
- **Supprimer les recherches trouvées** supprime toutes les « Trouvé ». Le nombre s'affiche avant de confirmer.
- Les « Introuvable » sont gardées : leurs notes disent où vous avez déjà cherché. Pour en supprimer, cochez-les.
- L'événement, sa source et ses citations restent, et **Actualiser** ne recrée pas la recherche d'un acte qui a une source.
- **Annuler la suppression** s'affiche aussitôt ; plus tard, passez par l'historique des modifications.

## Quand l'acte est trouvé
- Citez la source sur l'événement (à la main, ou en acceptant une proposition de Claude) : la recherche de cet acte passe **seule** à « Trouvé », avec la source et ce qui la situe (« cote 5 E 12, vue 71, acte n° 34 »), et l'événement passe à « recherches terminées ».
- La recherche est rattachée à l'acte de la même personne (ou du même couple) et du même type. Si la personne en a plusieurs (deux mariages), c'est la **date attendue** qui choisit ; au moindre doute, rien ne se ferme.
- Si la citation est retirée et que l'acte n'a plus de source, la recherche revient « À faire ».
- **Rattraper** fait la même chose, une fois, pour les recherches plus anciennes : la liste de ce qui sera fermé s'affiche d'abord, décochez celles à garder ouvertes, rien ne change avant **Fermer ces recherches** ; une sauvegarde est faite juste avant.

Une recherche n'est jamais supprimée toute seule : seuls **Supprimer les recherches trouvées**, **Supprimer** et la corbeille le font, à votre demande.`,

  // ---------------------------------------------------------------------------
  "help.corrections.title": "Les corrections",
  "help.corrections.body": `La liste des erreurs et des doutes déjà dans l'arbre, à vérifier puis à corriger.

## Noter une correction
- **+ Nouvelle correction** : la personne, ce qui est en cause, le problème, la correction proposée et la référence qui l'appuie.
- Ou depuis **Contrôle des données** (bouton en haut) : chaque problème trouvé se note ici d'un clic, avec son explication.

## Décès et naissances à ajouter
- **Décès à ajouter** : une date de plus de 100 ans concerne la personne (la sienne, celle d'une union, d'un enfant ou d'un descendant), mais sa fiche n'a pas de décès.
- **Naissances à ajouter** : la fiche n'a ni naissance ni baptême.
- **Ajouter** ou **Tout ajouter** crée l'événement sans date, à compléter ; **Écarter** ne le propose plus.

## Suivre
1. Le statut va de **À corriger** à **En cours**, puis **Corrigée** ou **Sans suite** ; il se change directement dans le tableau, ou en glissant la carte dans la vue **Tableau**.
2. Le **problème** et la **correction proposée** se modifient sur place : un clic, la saisie, Entrée (Échap annule).
3. Corrigez la fiche (le nom de la personne l'ouvre), puis notez comment vous avez vérifié (le crayon ouvre la ligne entière, avec sa **Note**) et passez la correction à « Corrigée ».
4. Tri, filtres, liste ou tableau et cases à cocher fonctionnent comme dans les recherches. Les corrections terminées sont masquées après 14 jours : **Terminées :** change ce délai, et un lien montre les plus anciennes.
5. **Purger…** supprime les corrections « Corrigée » ou « Sans suite », toutes ou les plus anciennes ; **Choisir dans le tableau** permet de n'en supprimer que certaines.

## Closes par l'IA
Claude peut clore une correction lui-même, après avoir relu la fiche ou l'acte : **Corrigée par Claude le …** ou **Sans suite, par Claude le …** s'affiche sous le statut, avec ce qu'il a vérifié. Il ne touche ni à la fiche, ni au problème noté. Le nom affiché est celui de son accès, qui doit permettre les propositions.
- Close par erreur, une correction peut être remise à faire par l'IA, si vous le lui demandez : **Remise à faire par … le …** s'affiche alors.
- **Annuler**, sous la note, rend à cette correction son état d'avant.
- Tout un lot s'annule d'un coup dans **Suivi → Historique des modifications**.

Les corrections ouvertes comptent dans la pastille orange de la fiche.`,

  // ---------------------------------------------------------------------------
  "help.treePrint.title": "Imprimer l'arbre",
  "help.treePrint.body": `Le bouton **Imprimer** de l'arbre part de la personne affichée en titre et prépare une feuille du A4 au A0, à imprimer ou à enregistrer en PDF pour un imprimeur. L'aperçu suit chaque réglage.

## Le dessin
- **Éventail** : celui de l'écran, ouvert à 180, 240 ou 360 degrés.
- **Ascendants** : de gauche à droite, le père au-dessus de la mère.
- **Sablier** : les ancêtres au-dessus, les descendants et leurs conjoints en dessous.
- Dans les ascendants et le sablier, une branche inconnue ne prend pas de place. Les noms ne sont jamais coupés : l'écriture rétrécit pour tenir.
- Au choix : années ou dates complètes, lieux de naissance et de décès, numéros Sosa, couleurs, légende, titre. Les photos ne sont pas imprimées.

## Remonter plus loin : une feuille par branche
- L'écran donne la taille de la **plus petite écriture**. En dessous de 5 points elle ne se lit plus, et il propose **Découper par branche**.
- La première feuille montre les générations proches. Au bord, « →3 » veut dire : suite sur la feuille 3. Chaque feuille dit de laquelle elle est la suite.
- On remonte ainsi jusqu'aux derniers ancêtres connus. Les branches qui s'arrêtent n'ont pas de feuille, et un ancêtre présent plusieurs fois n'en a qu'une. Les petites branches se partagent une feuille, à 2, 4 ou 6.
- **Générations par feuille** : « Automatique » en met sur chaque feuille autant qu'il en reste de lisibles ; une branche étroite remonte donc plus loin.

## Personnes vivantes
**Masquer les personnes vivantes et privées** est coché à chaque ouverture : leur case reste, sans nom ni date. Le titre que vous écrivez est imprimé tel quel.

## Imprimer
- **Imprimer ou PDF** ouvre la fenêtre d'impression du navigateur. Gardez l'échelle à 100 % et le papier indiqué.
- **Découper en feuilles A4 à coller** : un grand format sur une imprimante ordinaire. Les pointillés orange de l'aperçu montrent les coupes ; les feuilles se recouvrent de 8 mm, jusqu'au trait pointillé. En bas de chacune, sa rangée et sa colonne.`,

  "help.chronology.title": "La chronologie",
  "help.chronology.body": `Tous les événements datés de l'arbre (naissances, mariages, décès…) sur une ligne de temps horizontale, du plus ancien à gauche au plus récent à droite. Au départ, elle montre les dix derniers événements.

## Lire la frise
- Chaque événement est un **point** sur la ligne, de la couleur de son type : bleu pour une naissance, orange pour un décès, vert pour un mariage, jaune pour un baptême, rose pour une inhumation, violet pour un article de presse, gris pour le reste.
- Sa forme dit la précision de la date : un **rond plein** pour une date sûre, un **rond vide** pour une date approximative (vers, estimée, calculée), un **triangle vers la gauche** pour « avant », **vers la droite** pour « après » ou « entre ».
- La **zone ombrée** au-dessus de la ligne montre où les événements se concentrent dans la période affichée.
- Quand il reste assez peu d'événements à l'écran, leurs **étiquettes** apparaissent (« Naissance de … » et la date), reliées à leur point par un trait fin. Sinon, zoomez : « Zoomez pour voir le détail des événements » le rappelle en bas.
- Le survol d'un point donne son résumé et son lieu.

## Se déplacer
- **Glisser** (souris ou doigt), ou les **flèches** du clavier, déplace la frise.
- La **molette**, un **pincement**, les touches **+** et **−** ou les boutons en bas à droite zooment ; le bouton du milieu revient à la vue de départ. Les graduations passent des années aux mois puis aux jours.
- Un **clic sur un point** affiche son étiquette et celles de la même date, même de loin ; un clic sur le fond les retire.
- Un **clic sur une étiquette** ouvre le détail, sous la frise : les événements de cette date, leur lieu, et un lien vers chaque personne.

## Filtrer
- **Filtrer sur une personne** : ses seuls événements (ceux de ses unions compris), ou ceux de tous ses **ancêtres** ou de tous ses **descendants**.
- **Filtrer sur un lieu** : tout ce qui s'y est passé.
- La pastille montre le filtre ; sa croix revient à tout l'arbre.
- Le bouton **Chronologie** de la fiche d'une personne, ou **Afficher sur la chronologie** sur la fiche d'un lieu, ouvre la frise déjà filtrée.

## Le contexte historique
En bas de la chronologie, les grands faits de l'histoire de France situent la famille dans son époque : régimes politiques, guerres, épidémies et disettes, lois qui ont changé la vie des familles ou leurs actes, et grandes inventions (train, photographie, téléphone, électricité, automobile, cinéma, radio, télévision…). Une invention est datée de son brevet ou de sa première publique : elle n'arrive souvent dans les foyers que bien plus tard.
- **Contexte historique** règle l'affichage : **L'essentiel**, **Tout**, ou **Masqué**. Le choix vaut aussi pour la **Frise** de l'arbre, et cet appareil le retient.
- Un **clic sur un fait** l'éclaire sur toute la hauteur et ouvre son détail, avec sa **référence** (loi, traité ou ouvrage). Quand la place manque, un message dit combien de faits apparaîtront en zoomant.
- Un fait **régional** (peste de Provence, Alsace-Moselle allemande, révolte des vignerons…) ne se montre que si un événement de l'arbre, ou de la personne choisie, a eu lieu dans un de ces départements.
- C'est du **contexte** : Stemma84 ne dit jamais que la personne y a pris part.
- **Ajouter un fait local** : une crue, une mine qui ouvre, un incendie. Avec une commune, il se montre à ceux qui y ont un événement ; avec un département seul, à ceux du département ; sans lieu, à tout l'arbre. Un fait **privé** reste caché dans les partages et le récit. Un clic sur le fait permet de le modifier ou de le supprimer (annulable dans l'historique).

Seuls les événements datés y figurent ; une année seule (« 1790 ») est placée au milieu de l'année.`,

  "help.contributions.title": "Les messages de la famille",
  "help.contributions.body": `Un cousin qui consulte l'arbre par un lien peut vous écrire ce qu'il sait : une date, un souvenir, une erreur, une photo qu'il possède. Rien n'entre dans l'arbre sans votre accord.

## Ouvrir la porte
1. **Réglages → Comptes et partage** : cochez **Peut m'écrire ce qu'il sait** sur un lien de partage ou un compte lecteur. La case est vide au départ.
2. Le visiteur voit alors **Je sais quelque chose** sur chaque fiche et sur l'accueil.
3. Il écrit son message, son nom et, s'il veut, comment lui répondre.

Un lien déjà envoyé suit votre choix : inutile d'en créer un autre.

## Lire et décider
Les messages vous attendent dans **Suivi → Messages**, avec leur nombre dans le menu. Pour chacun :
- **Garder en note** : ajoute une note à la fiche, avec le nom et la date. Vous pouvez reprendre le texte avant. La note est privée, sauf si vous décochez la case.
- **À vérifier : créer une recherche** : un souvenir de famille est une piste. Il va dans vos recherches, à confirmer par un acte. Cette recherche est privée : les visiteurs ne la voient pas.
- **Déjà traité** : vous avez corrigé la fiche vous-même.
- **Refuser** : le message est écarté. L'expéditeur n'en est pas averti.

Les messages traités restent en bas de la page. **Remettre à lire** les fait revenir (la note ou la recherche déjà créée reste) ; **Effacer** les supprime pour de bon, avec le nom et le contact.

## Ce qui protège l'arbre
- **Du texte seulement** : aucun fichier ne peut être envoyé. Pour une photo, la personne la décrit et vous lui répondez.
- **Un nombre limité** de messages, pour éviter les envois en masse.
- **Vous seul les lisez** : ni les lecteurs, ni les éditeurs, ni l'IA.
- Le nom indiqué n'est **pas vérifié** : toute personne qui a le lien peut écrire. En cas d'abus, décochez la case ou suspendez le lien.

Les messages restent sur le serveur : l'application Windows ne les montre pas.`,

  "help.history.title": "L'historique des modifications",
  "help.history.body": `Chaque enregistrement fait dans l'arbre devient une **révision** : qui l'a fait, quand, d'où (saisie, proposition de l'IA acceptée, annulation, synchronisation avec l'application Windows), et les fiches touchées.

## Consulter
1. **Suivi → Historique des modifications** liste les révisions, les plus récentes d'abord. Filtrez par période, et par personne quand plusieurs comptes modifient l'arbre.
2. Un clic sur une révision montre chaque fiche **ajoutée**, **modifiée**, **supprimée** ou **remise**, champ par champ : avant (barré) et après.
3. La fiche d'une personne a aussi son historique, limité à ses changements (ses noms, ses événements, ses notes, ses recherches).

## Annuler
- **Annuler cette modification** défait la révision : ce qu'elle a ajouté est retiré, ce qu'elle a supprimé est remis, les champs reprennent leur valeur d'avant.
- Si une fiche a été modifiée depuis, l'annulation propre n'est pas possible : **Forcer l'annulation** écrase ces changements plus récents. À faire en connaissance de cause.
- Une annulation est une révision comme une autre : l'annuler rétablit la modification de départ.
- Annuler un foyer de recensement proposé par l'IA le remet parmi les propositions à vérifier.

L'historique commence avec la version 0.22 : les changements d'avant, et ceux d'un import GEDCOM, n'y figurent pas. Les fichiers des images ne sont jamais effacés par une annulation.`,

  "help.proposals.title": "Les propositions de l'IA",
  "help.proposals.body": `Quand un assistant comme Claude est branché sur Stemma84, il ne modifie jamais l'arbre lui-même : il **propose**, et vous décidez ici. Seul le statut des **corrections** change sans passer par ici ; cela s'annule depuis l'écran Corrections.

## Décider
1. Lisez la proposition : ce qu'elle fait, **pourquoi** (l'acte, la cote, la vue, le raisonnement), et le détail des champs.
   Sous la raison, l'**acte** d'où vient la proposition : son titre, sa cote et sa vue, la vignette de son image, et **L'acte en ligne** quand il a un lien. **Voir l'acte** l'ouvre en grand, zoomable, avec sa transcription à côté : comparez la lecture de l'IA à l'acte.
   Quand l'IA n'a pas pu lire un mot, un chiffre ou un nom avec certitude, un encadré orange **Lecture à vérifier** le dit, et l'image de l'acte est montrée en grand.
2. **Aperçu** montre, avant de décider, ce qui changerait dans l'arbre : chaque fiche touchée, champ par champ, avant et après (changements automatiques compris, comme un lieu créé ou un titre de source recalculé). Rien n'est enregistré. Si la proposition échouait, l'aperçu le dit d'avance.
3. **Accepter** l'applique avec votre compte, exactement comme une saisie à la main (mêmes contrôles, inscrite au journal).
4. **Refuser** l'écarte ; elle reste visible dans les propositions déjà traitées, et l'assistant le voit.
5. Si Stemma84 refuse la saisie (une date illisible, par exemple), la proposition passe **à revoir** avec la raison : corrigez puis réessayez, ou refusez-la.

## Un acte peut-être déjà dans l'arbre
Quand une image proposée créerait un acte qui existe peut-être déjà, la carte montre les actes possibles. Choisissez celui à utiliser, ou **créer un nouvel acte**, puis acceptez.

## Supprimer un acte en double
Quand un acte existe deux fois et que l'un est vide, l'IA peut proposer de le supprimer. Il faut confirmer deux fois : **Accepter** montre les deux actes côte à côte, puis **Oui, supprimer ce doublon** le supprime. Un acte qui contient encore quelque chose n'est jamais supprimé. La suppression s'annule dans **Suivi → Historique des modifications**.

## Plusieurs à la fois
**Dans l'ordre** : les propositions s'acceptent de haut en bas, dans l'ordre où l'IA les a pensées. Quand l'une en demande une autre, elle dit laquelle (« À décider avant ») et ne s'accepte pas tant que l'autre attend.

Au-dessus de la liste, des boutons ne montrent qu'un genre de propositions : **Recensements** (foyers à saisir, et ce qui touche un recensement, sauf les suppressions), **Images**, **Événements**… avec leur nombre. **Tout cocher** ne prend alors que celles qui sont affichées.

Cochez les propositions voulues, ou **Tout cocher**, puis **Accepter la sélection** ou **Refuser la sélection**. Elles sont appliquées l'une après l'autre ; celles qui échouent passent **à revoir** sans arrêter les autres. Vous pouvez changer d'écran pendant ce temps : le menu montre l'avancement (« 3/10 »). Ne fermez pas l'onglet avant la fin.

**Accepter la sélection** laisse de côté ce qui se décide à part, sur sa carte : la suppression d'un acte en double ou d'un foyer, un foyer de recensement à vérifier, un acte peut-être déjà dans l'arbre. Pour vérifier les foyers à la suite, allez dans **Recensements**, puis **Commencer**.

## Purger l'historique
**Purger…**, à côté des propositions déjà traitées, supprime les propositions acceptées ou refusées, toutes ou les plus anciennes. Pour n'en supprimer que certaines, utilisez le bouton **Supprimer** de chacune. L'arbre ne change pas.

## Images trouvées en ligne
Demandez à Claude de récupérer l'image d'un acte trouvé sur un site d'archives : **Voir l'image sur…** l'ouvre sur le site, et votre serveur la télécharge et la range quand vous acceptez. Certains sites refusent les téléchargements automatiques : la proposition passe alors « à revoir », et il faut télécharger l'image vous-même et la déposer sur l'acte.

## Images du dossier d'import
Copiez vos images d'actes dans le dossier **import** du dossier de données sur le serveur (par exemple docker/stemma84/data/import sur un Synology), puis demandez à Claude de les rattacher. Pour chaque image, il propose la source où la ranger, ou l'événement dont la source sera créée. **Voir l'image** montre le fichier avant de décider. Une fois acceptée, l'image est rangée dans les médias et retirée du dossier d'import. Si le fichier a disparu ou si une image identique est déjà dans l'arbre, rien n'est ajouté.

Le nombre de propositions en attente s'affiche à côté du menu. Pour brancher Claude, voir **Réglages → Accès de l'IA** et son « ? ».`,

  // ---------------------------------------------------------------------------
  "help.checks.title": "Le contrôle des données",
  "help.checks.body": `Stemma84 relit tout l'arbre à chaque ouverture de cet écran et liste ce qui semble faux, chaque fois avec **pourquoi** c'est un problème. Rien n'est modifié automatiquement : il signale, vous décidez.

## Les onglets
- **Doublons** : même personne saisie deux fois, couple ou événement en double. Pour deux personnes, **Fusionner** ouvre la fusion : on choisit détail par détail ce qu'on garde, puis on confirme deux fois. Pour un couple saisi deux fois, **Réunir** n'en fait plus qu'un, avec les enfants et les événements des deux. Pour un acte peut-être en double, ouvrez les deux sources : une page porte souvent plusieurs actes.
- **Liens de famille** : personnes ou branches isolées, parents de même sexe, liens impossibles, unions vides (**Supprimer cette union** les retire une par une).
- **Dates incohérentes** : décès avant la naissance, parent trop jeune, enfant né après la mort de sa mère…
- **Rubriques** : fiche sans nom, sexe inconnu, date illisible, événement vide.
- **Ignorés** : les problèmes que vous avez jugés normaux.

Chaque point est une **erreur** (impossible), **à vérifier** (improbable) ou une **remarque** (cachée tant qu'on ne coche pas « Montrer aussi les simples remarques »).

## Pour chaque problème
1. Cliquez sur le nom pour ouvrir la fiche et corriger ; le problème disparaît au prochain **Actualiser**.
2. Ou **Noter dans les corrections**, pour vous en occuper plus tard.
3. Ou **C'est normal, ignorer** (un vrai remariage, un enfant posthume…) : une confirmation est demandée, et **Annuler** le remet aussitôt si vous vous êtes trompé.
4. Dans l'onglet **Ignorés**, **Ne plus ignorer** remet un problème dans la liste.`,

  // ---------------------------------------------------------------------------
  "help.givenNames.title": "Les prénoms",
  "help.givenNames.body": `Cette page liste tous les prénoms de l'arbre, avec leur fête et ce que la France en a donné depuis 1900. On l'ouvre par **Outils → Prénoms**, ou depuis le tableau de bord par **Voir tous les prénoms**.

## Trier et filtrer
- **Plus rares d'abord** ou **Plus donnés d'abord** : d'après le nombre de naissances en France depuis 1900 (fichier de l'Insee).
- Un clic sur le titre d'une colonne trie par cette colonne ; un second clic inverse l'ordre.
- **Hommes** ou **Femmes** ne garde que leurs prénoms, et tous les chiffres sont alors les leurs.
- Un clic sur un prénom ouvre la liste des personnes qui le portent.

## Bon à savoir
- Tous les prénoms d'une personne comptent, et un prénom composé est lu morceau par morceau : « Jean-Baptiste » compte pour Jean et pour Baptiste.
- **Absent** : prénom jamais ou presque jamais donné depuis 1900.
- **Faute de frappe ?** : prénom absent du fichier, à une lettre d'un prénom courant. C'est parfois une ancienne orthographe. Pour corriger : **Réglages → Dictionnaires**.
- **Fête** : d'après le calendrier français usuel. Un prénom peut avoir d'autres fêtes selon les régions et les époques ; la case reste vide quand la fête n'est pas connue de Stemma84.`,

  "help.cleanup.title": "Le ménage",
  "help.cleanup.body": `Cet écran montre ce qui est en double ou ne sert à rien dans l'arbre. **Rien n'est changé tout seul.**

## Les listes
- **Naissances et décès en double** : la même personne a deux naissances, ou deux décès, et l'un des deux n'a pas de source.
- **Sources citées nulle part** : aucune personne, aucun couple ni événement ne les cite, et aucune recherche ne les a trouvées.
- **Images rattachées à rien** : ni acte, ni portrait.
- **Fichiers inconnus de l'arbre** (propriétaire seulement) : fichiers du dossier des médias qui n'appartiennent à aucune image.

## Réunir deux naissances ou deux décès
Cochez, puis **Réunir** : l'événement qui a la source est gardé. Il reçoit de l'autre ce qui lui manque (date, lieu), ses notes, ses images et ses témoins. La colonne **Comparaison** prévient quand la date ou le lieu diffèrent : seuls ceux de l'événement sourcé sont alors gardés, vérifiez avant. Si aucun des deux n'a de source, ou si les deux en ont, c'est à vous de choisir : voyez **Outils → Contrôle des données**.

## Faire le tri
1. Cliquez sur un titre de colonne pour trier ; la recherche réduit la liste.
2. Cochez ce qui doit partir (la case du haut coche toute la liste affichée).
3. **Supprimer** demande une confirmation et, s'il y a des images, une seule question pour toute la sélection : **Supprimer aussi le fichier sur le serveur ?**

Une source ou une image supprimée se retrouve par l'historique ; un fichier effacé, seulement dans une sauvegarde.`,

  "help.gedcom.title": "Import et export GEDCOM",
  "help.gedcom.body": `Le GEDCOM est le format d'échange de tous les logiciels de généalogie (Heredis, Geneatique, Gramps…).

## Importer un fichier
1. Dans votre ancien logiciel, exportez l'arbre en GEDCOM : un fichier .ged, ou une archive .gdz ou .zip avec les images.
2. Ici, choisissez le fichier. Il est d'abord lu sans rien changer : le compte rendu dit ce qu'il contient et signale ce qui n'a pas pu être lu.
3. Cliquez sur **Importer**. L'import **remplace tout l'arbre actuel** : s'il contient déjà des personnes, cochez **Remplacer l'arbre actuel**. Une sauvegarde est faite juste avant.
4. Avec une archive, les images sont rangées ensuite : gardez la page ouverte pour suivre l'avancement. Si elle se ferme, le serveur continue seul.

Les versions 5.5.1 et 7.0 sont lues. Ce que Heredis ajoute (coordonnées GPS des subdivisions de lieu, étiquettes, recherches…) est aussi repris.

## Exporter l'arbre
1. Choisissez la **version** : 5.5.1 pour Heredis, un site en ligne ou dans le doute ; 7.0 si l'autre logiciel la lit.
2. Décochez ce que le fichier ne doit pas contenir : personnes vivantes, données privées, sources, notes, recherches, médias.
3. Pour les médias, choisissez **le GEDCOM seul, avec le nom des images**, ou **une archive** avec le GEDCOM et les images, celles des lieux comprises (ZIP en 5.5.1, .gdz en 7.0).
4. Cliquez sur **Télécharger**.

Pour un fichier destiné à quelqu'un d'autre, décochez au moins les personnes vivantes et les données privées. Pour tout garder, utilisez les sauvegardes (Réglages → Sauvegardes).`,

  // ---------------------------------------------------------------------------
  "help.story.title": "Le récit de famille",
  "help.story.body": `Le récit raconte une partie de l'arbre en phrases, comme le ferait un généalogiste : naissance, parents, métiers, mariage, enfants, décès. Il est fait pour être lu et donné à la famille.

## Écrire un récit
1. Choisissez la **personne de départ** (l'individu principal est proposé).
2. Choisissez **quoi raconter** : ses ancêtres, un seul côté (père ou mère), ses descendants, **ses parents, ses frères et sœurs et leurs enfants**, ou cette personne seulement. Pour des ancêtres ou des descendants, choisissez aussi le nombre de **générations**. La fratrie réunit les enfants des deux mêmes parents : les demi-frères et demi-sœurs sont seulement nommés avec leur parent.
3. Cochez ce que vous voulez y trouver : photos, images des actes, **repères historiques**, notes, questions ouvertes, index.
4. Cliquez sur **Écrire le récit**.

## Lire le récit
- **Un chapitre par génération**, avec les numéros habituels : Sosa pour des ancêtres, d'Aboville pour des descendants (1.2 est le deuxième enfant connu de 1).
- **Les petits chiffres** renvoient aux sources, réunies à la fin. Le signe **°** suit ce qui n'a pas encore de source : à vérifier.
- **Les actes aussi sont racontés** : le foyer de chaque recensement (qui vivait là, avec son âge), les actes notariés détaillés (rôle, part, biens et valeurs), les articles de presse, l'heure d'une naissance ou d'un décès, les jumeaux, les témoins sans fiche. Un foyer ou un acte commun à plusieurs personnes n'est détaillé qu'une fois. Le texte d'un article n'est repris que si vous cochez les notes.
- **Rien n'est inventé** : chaque phrase vient d'une fiche. Une naissance déduite d'un âge est écrite « serait né vers… ». Plus vos fiches sont remplies, plus le récit est riche.
- **Questions ouvertes** : ce qui manque encore, et les recherches prévues.

## Imprimer, retoucher, copier
- **Imprimer ou enregistrer en PDF** ouvre la fenêtre d'impression : choisissez votre imprimante, ou « Enregistrer au format PDF » (« Microsoft Print to PDF » dans l'application Windows). Sur iPad, touchez Partager dans l'aperçu.
- **Retoucher le texte** permet d'écrire dans le récit. L'arbre ne change pas.
- **Copier** met tout le texte dans le presse-papiers, à coller dans Word par exemple.

## Garder un récit et le reprendre
- **Enregistrer** garde le récit avec vos retouches, sous le nom que vous choisissez. Il apparaît en haut de l'écran, dans **Récits enregistrés** : cliquez sur son nom pour le rouvrir. Vous pouvez en garder plusieurs, et **Enregistrer une copie** pour une autre version.
- **Si l'arbre a changé depuis**, l'écran nomme chaque personne concernée et montre le nouveau texte. Vous choisissez : le **prendre**, ou **garder le vôtre**. Un passage que vous avez retouché est signalé, et n'est jamais remplacé sans votre accord.
- **Sources** : les numéros déjà donnés ne bougent pas ; une source nouvelle prend le numéro suivant. L'introduction, les questions ouvertes, les images d'actes et les index restent ceux du premier jour : pour les refaire, écrivez un nouveau récit.
- **Pas encore enregistré** s'affiche tant qu'il reste des retouches à garder. Vous pouvez aller voir une fiche et revenir : le texte vous attend, tant que Stemma84 reste ouvert.
- **Qui les voit** : le propriétaire et les éditeurs de tout l'arbre. Ni les lecteurs, ni les liens de partage, ni l'IA. Un récit supprimé se retrouve par l'historique des modifications.

## Vie privée
Les personnes vivantes et ce qui est marqué privé sont **absents** au départ. Cochez les cases pour les ajouter, avec l'accord des personnes vivantes. Les témoins d'un acte récent et les personnes sans fiche d'un recensement récent sont tus de même. Les notes et les articles de presse peuvent nommer quelqu'un : relisez avant de donner le récit.

Le récit est écrit par votre serveur, sans IA ni Internet. Il s'arrête à 400 personnes et 80 images d'actes ; les actes en PDF sont cités, sans leur image.`,

  "help.calendar.title": "Le calendrier républicain",
  "help.calendar.body": `Convertit les dates entre le calendrier républicain (1792-1805) et le calendrier grégorien.

1. Tapez une date dans le champ **Date grégorienne** (« 3 décembre 1793 ») ou **Date républicaine** (« 13 frimaire an II »).
2. L'équivalent s'affiche aussitôt dans l'autre calendrier.

Dans les fiches, vous pouvez taper directement une date républicaine : elle est enregistrée telle quelle et affichée avec son équivalent grégorien.`,

  // ---------------------------------------------------------------------------
  "help.settings.backups.title": "Les sauvegardes",
  "help.settings.backups.body": `Stemma84 sauvegarde l'arbre et les médias **chaque nuit**, et avant chaque opération risquée (import, restauration, mise à jour, fusion, remplacement, suppression en masse). Les plus anciennes sauvegardes sont effacées automatiquement (on garde 7 quotidiennes, 4 hebdomadaires, 12 mensuelles, les 10 dernières avant une opération et les 3 dernières avant une restauration). Celles faites à la demande et les archives importées restent.

## Sauvegarder maintenant
Cliquez sur **Sauvegarder maintenant** avant une grosse modification.

## Complète ou légère
L'interrupteur **Sauvegarde complète** choisit ce qui est fait des images :
- **Activé** : chaque image a une copie dans les sauvegardes. Une image abîmée peut être remplacée par sa copie.
- **Désactivé** (sauvegarde légère) : les images ne sont pas recopiées, et prennent environ moitié moins de place. Une image effacée dans Stemma84 est mise de côté tant qu'une sauvegarde en a besoin.

En sauvegarde légère, si le disque tombe en panne, ou si une image est effacée directement dans le dossier du serveur, elle ne se retrouve que dans une sauvegarde complète téléchargée. Passer en sauvegarde légère efface les copies déjà faites : téléchargez d'abord une sauvegarde complète.

## Garder une sauvegarde pour de bon
Cliquez sur **Verrouiller** : elle n'est plus jamais effacée automatiquement, et ne peut pas être supprimée par erreur. Le bouton devient **Verrouillée** ; un nouveau clic la déverrouille.

## Revenir en arrière
1. Dans la liste, repérez la sauvegarde voulue (date, nombre de personnes).
2. **Vérifier** relit la sauvegarde sans rien changer.
3. **Restaurer** remet l'arbre dans cet état. L'état actuel est d'abord sauvegardé : une restauration peut toujours être annulée.
4. Les comptes, mots de passe et liens de partage restent ceux d'aujourd'hui. Seule l'archive d'un autre arbre ou d'un autre serveur apporte les siens.
5. Si des images étaient abîmées dans la sauvegarde, l'arbre revient quand même, et l'application les nomme.

## Garder une copie ailleurs
1. **Télécharger une sauvegarde complète** donne une archive avec la base et toutes les images, à garder sur une clé USB ou un disque. Elle contient toujours les images, même en sauvegarde légère.
2. Au besoin, donnez un mot de passe pour la chiffrer (12 caractères au moins ; indispensable sur un cloud), puis **Préparer le téléchargement**. Sans ce mot de passe, l'archive est illisible : notez-le.
3. **Me le rappeler sur l'accueil** : tous les mois, tous les 3 mois ou jamais. Sur l'accueil, **Plus tard** repousse le rappel d'une semaine, **Passer cette fois** jusqu'à l'échéance suivante. Choisissez « jamais » si votre serveur est déjà copié ailleurs autrement.

## Changer de serveur ou de NAS
1. Sur l'ancien serveur, téléchargez une sauvegarde complète.
2. Sur le nouveau, **Importer une archive** : le fichier est envoyé et vérifié, sans rien changer.
3. Puis **Restaurer** cette archive dans la liste.

Si une sauvegarde échoue, un bandeau rouge s'affiche en haut de l'application. Un message d'erreur se termine par son code : notez-le pour le dépannage.`,

  // ---------------------------------------------------------------------------
  "help.settings.storage.title": "L'espace disque",
  "help.settings.storage.body": `La place qui reste sur le disque où Stemma84 est installé, en Go et en pourcentage. Si les sauvegardes sont sur un autre disque, il a sa propre jauge.

- La jauge distingue ce que Stemma84 occupe, tous arbres compris, et les autres fichiers du disque.
- **Alerte orange** : moins de 10 % et moins de 50 Go libres.
- **Alerte rouge** : moins de 5 % et moins de 10 Go libres. Les prochaines sauvegardes risquent d'échouer.

L'alerte s'affiche en haut de tous les écrans, pour le propriétaire seulement.

## Faire de la place
1. Supprimez les autres fichiers inutiles du disque : ce sont souvent les plus gros.
2. Dans **Réglages → Sauvegardes**, supprimez les sauvegardes faites à la demande dont vous n'avez plus besoin. Une image présente dans plusieurs sauvegardes n'y est rangée qu'une fois : le gain peut être faible.
3. Dans ce même écran, désactivez **Sauvegarde complète** : les images ne sont plus gardées en double.
4. Dans **Outils → Ménage**, effacez les images qui ne servent plus.`,

  // ---------------------------------------------------------------------------
  "help.settings.accounts.title": "Comptes et partage",
  "help.settings.accounts.body": `Pour faire participer ou consulter votre famille, sans jamais donner votre propre mot de passe.

## Donner un compte à quelqu'un
1. **Ajouter un compte** : nom affiché, identifiant, et le rôle :
- **éditeur** : saisit et modifie l'arbre, et voit tout (ou une branche seulement, voir plus bas) ;
- **lecteur** : consulte sans rien modifier ; vous choisissez ce qu'il voit.
2. Stemma84 affiche un **mot de passe provisoire**, montré une seule fois : transmettez-le à la personne.
3. Elle se connecte avec, puis choisit son propre mot de passe.
4. Si elle l'oublie : **Nouveau mot de passe** en donne un autre. L'IA qu'elle a branchée, s'il y en a une, est alors coupée.

## Partager par un lien, sans compte
1. **Créer un lien** : pour qui (« Cousins de la branche maternelle ») et pour combien de temps (7 jours, 30 jours, un an, sans limite).
2. Copiez l'adresse affichée et envoyez-la (courriel, message).
3. En l'ouvrant, on consulte l'arbre comme un lecteur, sans rien pouvoir modifier.
4. Toute personne qui a l'adresse peut l'ouvrir : **Suspendre** ou **Supprimer** le lien quand il ne sert plus.

Pour l'essayer vous-même, ouvrez-le dans une fenêtre de **navigation privée**. Dans votre navigateur habituel, Stemma84 vous prévient d'abord : ouvrir le lien vous déconnecte. Pour revenir, cliquez sur **Se connecter à mon compte**, en haut de l'écran.

## Choisir ce qui est montré
Au départ, un lecteur ou un lien ne montre que les personnes décédées, sans ce qui est privé : **vous n'y apparaissez donc pas vous-même**. Trois cases, à la création ou plus tard avec **Ce qui est montré**, permettent d'ajouter :
- **les personnes vivantes** ;
- **les fiches marquées privées** ;
- **les actes et notes privés** (événements, sources, images et notes).

Pour tout partager sauf les actes et notes privés, cochez les deux premières cases. Pour tout partager, cochez les trois. Un lien déjà envoyé suit le nouveau choix : inutile d'en créer un autre.

Avant de montrer les personnes vivantes, demandez leur accord : toute personne qui a le lien verra leurs dates, leurs lieux et leurs photos.

## Limiter un accès à une branche
Un compte ou un lien peut n'ouvrir qu'une partie de l'arbre : choisissez **Une branche seulement** à la création, ou plus tard avec le bouton **Branche**. Indiquez la personne de départ, puis ce qu'on prend autour d'elle :
- **tout son côté** : ses ancêtres et tous leurs descendants (oncles, cousins…), avec les conjoints ;
- **ses ancêtres** : avec les frères et sœurs de chacun ;
- **ses descendants** : avec les conjoints.

Le reste est invisible et interdit. Un éditeur limité modifie les fiches, les événements, les sources et les images de sa branche, et y ajoute des parents, conjoints et enfants, qui entrent d'eux-mêmes dans la branche. Il n'a pas l'import GEDCOM, l'historique, les fusions, ni les réglages communs (lieux, dictionnaires). Vous retrouvez et annulez ses modifications dans **Suivi → Historique des modifications**.

À savoir : un acte commun à deux branches se lit en entier (image et transcription), avec les noms qu'il contient ; son titre et ses noms de fichiers ne nomment que les personnes montrées. Si la personne de départ est supprimée de l'arbre, ou si vous remplacez tout l'arbre par un import GEDCOM, l'accès ne montre plus rien : choisissez de nouveau une personne. Un éditeur limité travaille dans le navigateur : l'application Windows reliée au serveur recopie tout l'arbre, elle lui est donc fermée.

## Laisser un éditeur brancher son IA
La case **Peut brancher son IA**, décochée au départ, ouvre à un éditeur l'onglet **Accès de l'IA** de ses réglages. Son assistant a les mêmes limites que son compte, et ses propositions portent son nom dans votre liste. Décochez la case : l'accès s'arrête aussitôt.

## Qui est tenu pour vivant
Est tenue pour vivante une personne sans aucun indice de décès (ni décès, ni naissance il y a plus de 100 ans, ni mariage ou enfant il y a plus de 80 ans). « Après 1920 » ne prouve rien, et « entre 1920 et 1960 » compte comme 1960. Le cadre **Règles de confidentialité** permet de changer ces durées, de ne plus tenir pour vivantes les personnes sans aucune date, et de choisir les cases cochées d'avance pour un nouvel accès. Ces règles valent aussi pour l'export GEDCOM et les anniversaires.

Pour masquer une personne décédée, une source ou un événement, cochez **Privé**.`,

  // ---------------------------------------------------------------------------
  "help.settings.tokens.title": "Brancher Claude (accès de l'IA)",
  "help.settings.tokens.body": `Vous pouvez demander à Claude, l'assistant d'Anthropic, de lire votre arbre et de vous proposer des ajouts (« voici la transcription de l'acte : propose les événements »). Il passe par le **serveur MCP** de Stemma84. Stemma84 n'a besoin d'aucun abonnement ni clé d'API. Deux façons de le brancher :

- **Le connecteur** (premier cadre), le plus simple : il marche dans le navigateur, sur tablette et téléphone, et dans l'application pour ordinateur. Il faut que Stemma84 soit **en ligne en https**.
- **Un jeton** (second cadre) : pour l'application Claude sur un ordinateur, même si Stemma84 n'est joignable que sur le réseau de la maison.

## Le connecteur, étape par étape
1. Mettez Stemma84 en ligne en https (hébergeur, ou reverse proxy du NAS), puis ouvrez-le à cette adresse : un bandeau demande si c'est bien celle du site. Répondez **Oui, c'est elle** (la double authentification vous sera ensuite demandée : gardez votre téléphone à portée). Le cadre affiche alors l'adresse du connecteur, en https.
2. Sur **claude.ai** : **Paramètres → Connecteurs → Ajouter un connecteur personnalisé**. Nom « Stemma84 », adresse copiée depuis le cadre, puis **Ajouter**.
3. Cliquez sur **Connecter** : la page de Stemma84 s'ouvre. Connectez-vous avec le compte du propriétaire (ou celui d'un éditeur à qui il a permis de brancher son IA), choisissez **lecture et propositions** ou **lecture seule**, puis **Autoriser**.
4. Le connecteur apparaît dans la liste **Connecteurs autorisés**. **Retirer** lui coupe l'accès aussitôt.

## Le jeton, étape par étape
Ce qu'il faut :
- L'application **Claude** pour Windows ou Mac (claude.ai/download), connectée à votre compte.
- Que l'ordinateur où tourne Claude puisse ouvrir l'adresse de Stemma84 (testez-la dans son navigateur).
- Pour l'onglet Discussion de Claude : **Node.js** installé sur cet ordinateur (nodejs.org, version « LTS », installation avec les choix par défaut).

Puis :
1. Ici, tapez un **nom** pour le jeton (« Claude sur le PC du bureau ») et choisissez **lecture seule** ou **lecture et propositions**.
2. Cliquez sur **Créer un jeton**.
3. Plus bas, le cadre **Brancher Claude** affiche alors le texte de configuration **déjà rempli** avec l'adresse et le jeton. Choisissez l'onglet qui correspond à votre usage de Claude et suivez ses étapes numérotées.
4. Le jeton n'est montré qu'une fois : faites la configuration tout de suite. Si vous le perdez, retirez-le et créez-en un autre.

## Bien utiliser l'IA
Écrivez **bonjour stemma84** à Claude, ou ouvrez **Bien utiliser l'IA** en haut de cet écran : quelles discussions ouvrir, avec quel modèle, les demandes à copier, et par où commencer dans votre arbre pour dépenser peu.

## Recherches et corrections proposées
Demandez « Propose-moi des recherches et des corrections ». Claude part des pistes que Stemma84 repère, les vérifie dans les actes, puis propose :
- des **recherches** : un acte manquant, ou un parent ou un enfant nommé dans un acte mais absent de l'arbre ;
- des **corrections** : une source sans image de l'acte, un lien manquant, une faute de saisie.

Pour un cas difficile, demandez « Propose une conclusion : qui est le père de … ? ». La proposition montre la question, les preuves pour et contre avec leurs actes, la conclusion et son degré. Chacune s'accepte à part, jamais dans une sélection.

Vos notes, notes de recherche comprises, restent des notes : Claude s'en sert comme pistes sans les transformer.

## Lire et transcrire les actes
Claude ouvre lui-même les images des actes, sans que vous ayez à les afficher : celles de l'arbre (médiathèque, images des sources) et celles du dossier d'import. Demandez par exemple « Transcris l'acte de baptême de … » ou « Liste les actes qui ont une image mais pas de transcription ». Il regarde la page entière, puis l'agrandit partie par partie pour lire l'écriture, et propose la transcription : elle n'est enregistrée qu'après votre accord. Les images rangées sont en JPEG ou en PNG (les TIFF et BMP sont convertis au classement) ; Claude lit aussi un TIFF ou un BMP du dossier d'import. Le PDF ne se lit pas.

## Sécurité
- Un jeton ne modifie jamais une fiche directement : ses propositions attendent votre accord dans **Suivi → Propositions de l'IA**. Avec « lecture et propositions », l'IA tient seule son journal de recherches et change le statut des corrections, ce qui s'annule.
- Il n'atteint que l'arbre : ni les comptes, ni les sauvegardes, ni l'historique, ni les réglages.
- Ce que Claude lit (personnes vivantes comprises, et les images des actes qu'il ouvre) part dans la conversation, chez Anthropic.
- **Retirer** coupe l'accès aussitôt. Créez un jeton par ordinateur, pour pouvoir en retirer un seul.`,

  // ---------------------------------------------------------------------------
  "help.settings.dictionaries.title": "Les dictionnaires",
  "help.settings.dictionaries.body": `Les noms de famille, les prénoms, les professions et les dépôts d'archives de l'arbre. Choisissez la liste en haut ; la recherche filtre ce qui s'affiche.

## Noms de famille
Un même nom s'écrit de plusieurs façons d'un acte à l'autre : DUPONT, DUPOND, DUPON. Dites ici lesquelles sont un seul nom.
- En haut, les noms qui **se ressemblent** : **Même nom** ou **Noms différents**. La question n'est plus posée ensuite.
- Le **+** à côté d'un nom ajoute une variante, même absente de l'arbre ou très différente (FABRE et LEFEBVRE). La **croix** en retire une.
- La recherche d'une personne ou dans les actes, les doublons, l'entourage et la saisie d'un acte en tiennent compte.
- **Aucune fiche n'est modifiée** : chacune garde le nom tel que l'acte l'écrit.

## Prénoms
Chaque prénom employé, avec le nombre de personnes qui le portent (dont hommes et femmes) et ses autres orthographes (« Baptiste », aussi écrit « baptiste »).
- Le crayon ouvre la correction : tapez la bonne orthographe, puis **Remplacer partout**. Le prénom change dans tous les noms où il figure, sans toucher aux autres prénoms (« Jean Batiste » devient « Jean Baptiste »).
- Vers un prénom déjà employé, les deux n'en font plus qu'un (une faute de frappe, un doublon).
- Un prénom féminin porté par un homme (ou l'inverse), d'après le catalogue des prénoms, est signalé en orange : c'est souvent le sexe de la personne qu'il faut corriger.

## Professions
Chaque profession employée, dans les événements **Profession** et la profession de la fiche, avec la définition des métiers anciens (brassier, ménager…). Le crayon la corrige partout de la même façon. Un métier par ligne : « Menuisier, Cultivateur » compte pour deux professions.

## Dépôts d'archives
Chaque dépôt avec son type, son département et son nombre de sources.
- Le crayon modifie le nom, le type, le département, le site internet et l'adresse électronique.
- **Fusionner** fait passer toutes ses sources dans un autre dépôt, puis le supprime : pour deux fiches des mêmes archives.
- La corbeille supprime un dépôt qui n'a plus de source.
- **Nouveau dépôt** en crée un.

Chaque correction est inscrite à l'historique : **Suivi → Historique des modifications** la défait.`,

  "help.settings.places.title": "Les pays",
  "help.settings.places.body": `Les **communes de France** (actuelles et anciennes) sont livrées avec Stemma84 et proposées dès qu'on tape un nom de lieu.

Pour un **autre pays** (Algérie, Italie, Belgique…), choisissez-le dans la liste puis cliquez sur **Télécharger** : ses villes, villages et hameaux sont ensuite proposés de la même façon, avec leur région et leurs coordonnées. Il faut Internet le temps du téléchargement (quelques secondes à quelques minutes selon le pays), plus ensuite.

- **Mettre à jour** retélécharge le pays.
- **Retirer** l'enlève des propositions ; les lieux déjà dans l'arbre restent.

Chaque appareil a ses pays : ils ne sont ni sauvegardés ni synchronisés. Un lieu introuvable se cherche aussi sur **OpenStreetMap** ou à l'**IGN**, depuis la saisie ou la fiche du lieu. Source : GeoNames, licence CC BY 4.0.`,
  "help.settings.display.title": "L'affichage",
  "help.settings.display.body": `Des réglages de confort, propres à **cet appareil** (le téléphone et l'ordinateur peuvent être réglés différemment).

- **Langue** : français ou anglais. Seule l'interface change ; les noms, lieux, sources et notes restent tels qu'ils ont été saisis.
- **Mode clair ou sombre** : **Automatique** suit le réglage de l'appareil ; **Clair** ou **Sombre** garde toujours le même.
- **Repères de la liste des sources** : les signes qui marquent, dans la liste des sources, une source transcrite (T) et une source avec images (M). Lettres, émojis (📝 🖼️) ou les signes de votre choix.
- **Sigles de l'arbre** : les signes devant les dates dans l'arbre : sigles généalogiques (* naissance, ⚭ union, † décès), lettres (N, M, D), émojis, ou les vôtres.
- **Repères de parenté** : montre ou masque les badges et les traits des couples apparentés, des croisements et des naissances multiples.`,

  // ---------------------------------------------------------------------------
  "help.settings.security.title": "La sécurité du compte",
  "help.settings.security.body": `## Changer de mot de passe
1. Tapez le mot de passe actuel, puis le nouveau deux fois (12 caractères au moins ; une phrase de quelques mots est plus sûre et plus facile à retenir).
2. Vous craignez que quelqu'un soit entré ? Cochez **Couper aussi les accès de l'IA et les portables reliés** : ils n'emploient pas le mot de passe, et marcheraient encore. Synchronisez d'abord vos portables ; il faudra ensuite les relier de nouveau, et rebrancher Claude.
3. Enregistrez. Les autres appareils sont déconnectés.

## Prévoir un mot de passe oublié
1. Cliquez sur **Créer ma clé de secours** et tapez votre mot de passe actuel.
2. **Notez la clé** sur papier ou dans un gestionnaire de mots de passe : elle n'est affichée qu'une fois.

Le jour où vous oubliez le mot de passe, cliquez sur **Mot de passe oublié ?** à la connexion, tapez la clé et choisissez-en un nouveau. La clé ne sert qu'une fois : créez-en ensuite une autre. Le code du téléphone, s'il est activé, reste demandé.

## Activer la double authentification
En plus du mot de passe, un code à 6 chiffres donné par une application de votre téléphone. Indispensable si Stemma84 est accessible depuis Internet.
1. Installez sur le téléphone une application d'authentification (Google Authenticator, Microsoft Authenticator, ou celle de votre gestionnaire de mots de passe).
2. Cliquez sur **Activer la double authentification**, puis scannez le QR code avec cette application.
3. Tapez le code à 6 chiffres qu'elle affiche, puis **Confirmer**.
4. **Notez les codes de secours** et rangez-les à l'abri : ils servent si vous perdez le téléphone.

À chaque connexion, Stemma84 demandera ensuite le code du moment.`,

  // ---------------------------------------------------------------------------
  "help.settings.trees.title": "Plusieurs arbres",
  "help.settings.trees.body": `Stemma84 peut contenir plusieurs arbres sans rapport entre eux, sur le serveur comme dans l'application Windows. Par exemple le vôtre et celui d'une belle-famille.

## Ajouter un arbre
1. Écrivez son nom dans **Ajouter un arbre**, puis **Créer l'arbre**.
2. **Ouvrir** : l'arbre est vide, prêt pour la saisie ou l'import d'un fichier GEDCOM.
3. Dès qu'il y a deux arbres, une liste en haut de l'écran permet de passer de l'un à l'autre.

## Ce qui est séparé
Rien ne passe d'un arbre à l'autre :
- les personnes, les actes, les images, les lieux et les recherches ;
- les comptes de la famille et les liens de partage : un cousin invité dans un arbre ne voit pas les autres ;
- l'accès de l'IA : un connecteur ou un jeton par arbre ;
- les réglages, les sauvegardes et la synchronisation d'un portable.

Seul **votre compte de propriétaire** est le même partout, avec le même mot de passe. Les pays téléchargés sont partagés aussi, pour ne pas les télécharger deux fois.

## Supprimer un arbre
**Supprimer** demande de taper le nom de l'arbre, puis le met de côté : **Remettre** le fait revenir. **Effacer pour de bon** l'enlève du disque, avec ses images ; seules ses sauvegardes restent. L'arbre principal ne se supprime pas.

Les arbres se gèrent avec le compte propriétaire de l'arbre principal.`,
  "help.settings.about.title": "À propos",
  "help.settings.about.body": `La version installée, la documentation et le code source de Stemma84.

Dans l'application Windows, **Rechercher une mise à jour** dit si une version plus récente existe. L'application le vérifie aussi une fois par jour ; cela se coupe dans le menu **Aide → Vérifier chaque jour**.

Stemma84 est libre et gratuit. Pour participer :
- **Signaler un problème, proposer une idée** ouvre la page des demandes sur GitHub. N'y mettez aucune donnée réelle (noms, actes, fichier GEDCOM).
- **Faire un don sur Ko-fi**, ou **Soutenir** en haut de l'écran, ouvre la page de don du projet. Rien n'est jamais demandé pour utiliser Stemma84.`,
  "help.settings.sync.title": "Synchroniser un portable (travail hors ligne)",
  "help.settings.sync.body": `L'**application Windows** garde sur un portable une copie complète de l'arbre et des images, pour travailler sans connexion (en salle d'archives), puis tout renvoyer au serveur.

Le mode se choisit à l'installation, puis dans le menu **Fichier → Mode de travail** :
- **Relié à mon serveur** : vous vous connectez avec l'identifiant et le mot de passe du navigateur, et vous travaillez sur le serveur. Sans connexion, l'application propose de continuer sur la copie du PC, puis envoie vos modifications au retour. Il n'y a rien d'autre à faire.
- **Seul sur ce PC** : l'arbre est sur le PC. Vous pouvez aussi le relier à un serveur et synchroniser à la main, comme ci-dessous.

La synchronisation est **facultative** : sans serveur, l'application Windows fonctionne seule, avec son propre arbre (créé à la main ou importé d'un fichier GEDCOM) et ses sauvegardes.

**Synchroniser à la main, avec une clé.** Sur le serveur (propriétaire) :
1. Dans **Portables**, donnez un nom au portable et cliquez sur **Ajouter un portable**.
2. Copiez la **clé** affichée : elle n'est montrée qu'une fois.

**Dans l'application Windows** :
1. Créez votre compte local au premier lancement (il protège le portable s'il est perdu).
2. Réglages → **Synchronisation** : **Relier avec une clé**, collez l'adresse du serveur et la clé, puis **Relier et copier l'arbre**. L'arbre et toutes les images sont copiés.
3. Travaillez, même hors ligne. De retour en ligne, cliquez sur **Synchroniser** : vos modifications partent, celles du serveur arrivent.

**Conflits** : si un même champ a été modifié des deux côtés entre deux synchronisations, la modification la plus récente l'emporte, et l'autre est rangée dans **Conflits** (sur le serveur), où **Rétablir** la remet. Une fiche supprimée d'un côté et modifiée de l'autre s'y trouve aussi.

**Plusieurs arbres** : chaque arbre se relie à part. Utilisez l'adresse affichée avec la clé, elle désigne le bon arbre.

Si l'arbre du serveur est remplacé (restauration, import GEDCOM), le portable propose de **recopier** l'arbre.`,

  "help.settings.devices.title": "Les appareils connectés",
  "help.settings.devices.body": `La liste des appareils et navigateurs connectés à votre compte, avec leur dernière activité.

- Vous ne reconnaissez pas un appareil, ou vous avez perdu un téléphone : **Déconnecter** ferme sa session à distance.
- Par prudence, changez aussi votre mot de passe (onglet Sécurité) : tous les autres appareils sont alors déconnectés. Une case permet de couper aussi l'IA et les portables reliés.`,

  // ---------------------------------------------------------------------------
  "help.settings.activity.title": "Le journal d'activité",
  "help.settings.activity.body": `Tout ce qui touche à la sécurité, dans l'ordre : connexions (y compris par lien de partage), échecs de connexion, comptes, liens et jetons créés ou retirés, sauvegardes et restaurations, exports.

- Plusieurs échecs de connexion d'affilée depuis une adresse inconnue : quelqu'un essaie des mots de passe. Stemma84 le ralentit déjà ; activez la double authentification si ce n'est pas fait.
- Une sauvegarde en échec y figure avec son message ; le message d'erreur se termine par un code utile au dépannage.`,

  // ---------------------------------------------------------------------------
  // Réglages → Accès de l'IA : le mode d'emploi rempli avec l'adresse et le jeton.
  "mcp.title": "Brancher Claude, étape par étape",
  "mcp.intro": "Adresse du serveur MCP de Stemma84 : `{url}`. Avant de commencer, ouvrez cette adresse (sans `/api/mcp`) dans le navigateur de l'ordinateur où tourne Claude : Stemma84 doit s'afficher.",
  "mcp.filled": "Les textes ci-dessous contiennent le jeton que vous venez de créer : copiez-les maintenant, le jeton ne sera plus montré.",
  "mcp.placeholder": "Créez d'abord un jeton ci-dessus : les textes ci-dessous seront remplis avec. Sinon, remplacez {placeholder} par votre jeton.",
  "mcp.tab.chat": "Claude, onglet Discussion",
  "mcp.tab.code": "Claude, onglet Code",
  "mcp.chat.before": `1. Vérifiez que **Node.js** est installé : touche Windows, tapez « PowerShell », Entrée, puis tapez \`node -v\` et Entrée. Un numéro comme « v24.11.0 » doit s'afficher. Sinon, installez Node.js depuis nodejs.org (version LTS, choix par défaut), puis redémarrez l'ordinateur.
2. Ouvrez l'application **Claude**. Allez dans les **Paramètres** (en bas à gauche, cliquez sur votre nom, puis Paramètres ; ou Ctrl+virgule), onglet **Développeur**, bouton **Modifier la configuration**.
3. Un dossier s'ouvre, avec le fichier \`claude_desktop_config.json\`. Clic droit dessus, **Ouvrir avec**, **Bloc-notes**.
4. Cliquez sur **Copier** ci-dessous. Dans le Bloc-notes, effacez tout (Ctrl+A puis Suppr) et collez (Ctrl+V). Si le fichier contenait déjà d'autres serveurs dans « mcpServers », ne collez que le bloc « stemma84 » à côté des autres.`,
  "mcp.chat.after": `5. Enregistrez (Ctrl+S) et fermez le Bloc-notes.
6. **Quittez complètement Claude** : clic droit sur son icône près de l'horloge, en bas à droite, puis **Quitter** (fermer la fenêtre ne suffit pas). Relancez-le.
7. Vérifiez : dans **Paramètres → Développeur**, « stemma84 » apparaît avec l'état « running ». Dans une nouvelle discussion, demandez « Avec Stemma84, fais-moi un résumé de mon arbre ». Claude demande la permission d'utiliser l'outil : acceptez.`,
  "mcp.code.before": `1. Choisissez le dossier où vous ouvrez vos sessions Code pour la généalogie (par exemple Documents\\Genealogie), ou créez-le.
2. Ouvrez le **Bloc-notes**. Cliquez sur **Copier** ci-dessous et collez le texte (Ctrl+V).`,
  "mcp.code.after": `3. **Fichier → Enregistrer sous**, dans ce dossier. En bas, Type : **Tous les fichiers**, et nom : \`.mcp.json\` (avec le point au début). Enregistrez.
4. Dans Claude, onglet **Code**, ouvrez une nouvelle session sur ce dossier.
5. Claude signale le serveur « stemma84 » trouvé dans .mcp.json et demande si vous lui faites confiance : acceptez.
6. Vérifiez : demandez « Avec Stemma84, fais-moi un résumé de mon arbre ».

Le jeton est écrit en clair dans ce fichier : ne mettez pas ce dossier sur un dépôt public ni dans un partage.`,
  "mcp.trouble": `## Si ça ne marche pas
- **« stemma84 » n'apparaît pas** dans Paramètres → Développeur : le texte collé est mal formé. Recopiez-le en entier avec le bouton Copier.
- **État « failed » ou erreur de connexion** : l'ordinateur n'arrive pas à joindre l'adresse. Ouvrez-la dans son navigateur ; hors de la maison, il faut l'adresse publique (https://…), pas l'adresse du réseau local.
- **Erreur 401** : le jeton est faux ou a été retiré. Créez-en un nouveau et remplacez-le dans la configuration.
- **Node.js introuvable** (onglet Discussion) : installez-le, puis redémarrez l'ordinateur.`,
} as const;
