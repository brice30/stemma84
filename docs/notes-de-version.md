# Notes de version

*[English version](en/release-notes.md)*

Ce qui change d'une version à l'autre, du point de vue de l'utilisateur. La plus récente est en haut.

Chaque section `## x.y.z` est reprise telle quelle sur la page de la version, dans l'onglet **Releases** du dépôt GitHub : la vérification automatique la lit au moment de publier (`.github/workflows/verification.yml`, tâche « Application Windows »). Avant de changer de numéro de version, ajoutez donc ici sa section.

Pour installer ou mettre à jour : [Windows](installation-windows.md), [NAS Synology](installation-synology.md), [serveur Linux avec Portainer](installation-linux-portainer.md).

## 0.64.0

- **Recensements : ajouter un lien de parenté** entre deux personnes du foyer, même si la liste n'écrit rien. Sous le crayon d'une ligne, choisissez « enfant de », « époux ou épouse de » ou « père ou mère de », puis la personne. Pour un enfant, l'autre parent est proposé s'il est dans le foyer. Voir [la saisie](saisie.md#modifier-un-foyer-enregistré).
- **« Femme Martin » n'est plus proposée comme épouse du chef** quand il porte un autre nom : Stemma84 propose le Martin du foyer. Même chose pour « femme du fils », et pour « sa femme » écrite juste après le gendre.
- **« Leur fils » n'est plus toujours l'enfant du chef** : s'il porte le nom d'un autre homme du foyer, assez âgé, c'est cet homme et sa femme qui sont proposés comme parents.

## 0.63.1

- **Unions** : le signe « × » devant le conjoint, qu'on prenait pour un bouton Supprimer, devient **∞**.
- **Supprimer une union vide** : en mode Modifier, **Supprimer cette union** apparaît sous une union sans conjoint, sans enfant et sans rien de rattaché. L'historique permet d'annuler.
- **Supprimer une fiche en double** retire aussi l'union qu'elle laissait vide chez l'autre conjoint. Une union qui contient encore quelque chose est gardée.
- **Contrôle des données** signale les unions vides déjà présentes. Rien n'est supprimé sans votre accord.
- **Retirer un conjoint** ne supprime plus l'union si une source, une recherche ou une correction y est rattachée.

## 0.63.0

- **L'IA peut proposer une conclusion** sur un cas difficile, ou compléter celle qui existe : « Propose une conclusion : qui est le père de… ? ». Rien n'est enregistré sans votre accord, et aucun lien de l'arbre ne change. Voir [l'IA](ia-mcp.md#proposer-une-conclusion).
- **À lire avant d'accepter** : la proposition montre la question, le degré de certitude, les preuves pour et contre avec leurs actes, et le texte. Pour une modification, l'ancienne version est à côté.
- Les conclusions s'acceptent une par une, jamais dans une sélection. Les conclusions privées restent cachées à l'IA.
- **Site de présentation** : les images cliquées s'ouvrent en grand par-dessus la page, avec **Agrandir** et **Fermer**. Plus besoin de revenir en arrière.

## 0.62.1

- **Modifier un foyer** : on peut de nouveau relier à une fiche existante un nom gardé sans fiche. Le crayon propose **Choisir une fiche**, qui ouvre la recherche dans l'arbre. Le bouton ne faisait rien quand le lien avec le chef était vide, ou pour un domestique.

## 0.62.0

- **Modifier un foyer de recensement** : dépliez-le dans **Recensements**, puis **Modifier ce foyer**. Il se rouvre dans l'écran de vérification, à côté de son image, avec les mêmes propositions de personnes. Plus besoin d'annuler la saisie et de recommencer. Voir [la saisie](saisie.md#modifier-un-foyer-enregistré).
- **Les fiches suivent** : date, adresse, âge et métier sont corrigés sans doublon, et ce que vous avez changé à la main reste. Si une ligne change de personne, l'ancienne perd ce recensement. Tout s'annule d'un clic.
- **Compléter ce foyer** : un recensement saisi fiche par fiche s'ouvre dans le même écran et devient un foyer.
- **Chef de ménage** : un bouton met la bonne personne en première ligne.
- En revenant à **Recensements**, la recherche, les filtres et le foyer ouvert sont gardés.

## 0.61.0

- **Supprimer un foyer de recensement saisi en double** : dépliez le foyer dans **Recensements**, ou l'événement Recensement d'une fiche en mode Modifier, puis **Supprimer ce foyer**. La confirmation montre la date, la commune, l'adresse, les membres et la source, et signale une source sans image. Seuls le foyer et ses lignes partent : personnes, événements, citations, source et images restent. La suppression s'annule depuis l'historique. Voir [la saisie](saisie.md#supprimer-un-foyer-en-double).
- **L'IA peut proposer cette suppression** (`delete_household`) : rien ne change avant votre confirmation. Quand un acte en double a encore un foyer, elle sait qu'il faut d'abord supprimer le foyer. Voir [l'IA](ia-mcp.md#supprimer-un-foyer-en-double).
- **Propositions de l'IA** : les suppressions et les retraits ne sont plus rangés parmi les recensements, mais dans **Sources** ou **Images**.
- **Recherches → Rattraper** : chaque recherche a sa case. Décochez celles à garder ouvertes.
- **Documentation** : sur Linux avec Portainer, l'image vient maintenant de GitHub, et le guide dit comment être prévenu des nouvelles versions. Si Stemma84 est déjà installé, rien à changer. Voir [le guide](installation-linux-portainer.md).

## 0.60.1

Documentation seulement : l'application ne change pas.

- **Prérequis** : une [page](prerequis.md) dit ce qu'il faut avant d'installer : la machine, 20 Go de disque, et un certificat https pour l'IA.
- **Linux** : la marche à suivre pour obtenir ce certificat avec Nginx Proxy Manager, en plus de Caddy. Voir [le guide](installation-linux-portainer.md).

## 0.60.0

- **Changer de mot de passe peut tout couper** : une case coupe aussi les accès de l'IA et les portables reliés, dans tous vos arbres. Jusqu'ici, ils restaient ouverts sans que rien ne le dise. Elle est aussi proposée avec la clé de secours. Un nouveau mot de passe donné à un membre coupe l'IA qu'il a branchée. Voir [la sécurité](sauvegarde-et-securite.md).
- **Partage** : une correction rattachée à personne n'est plus montrée aux lecteurs ni dans les liens de partage, car son texte peut nommer une personne vivante. Un lecteur à qui vous montrez tout la voit encore.
- **Serveur réglé avec `STEMMA_PUBLIC_URL` seule** : la double authentification devient obligatoire pour le propriétaire, comme pour les autres serveurs ouverts sur Internet. **À la première ouverture après la mise à jour, ayez votre téléphone à portée de main.** Un bandeau fait ensuite confirmer le proxy. Si vous n'avez jamais rempli cette variable, rien ne change.
- **Captures d'écran** de la documentation refaites.

## 0.59.0

- **Claude clôt lui-même les corrections réglées** : demandez-lui de vérifier les corrections à faire. Il relit la fiche ou l'acte, puis passe chacune à **Corrigée** ou **Sans suite**, avec une note qui dit ce qu'il a vérifié. Il ne touche jamais à la fiche : un changement dans l'arbre reste une proposition à accepter. Il faut un jeton « lecture et propositions ». Voir [l'IA](ia-mcp.md#les-recherches-et-corrections-que-claude-propose).
- **Écran Corrections** : « Corrigée par Claude le … » ou « Sans suite, par Claude le … » s'affiche sous le statut, avec la note et un bouton **Annuler**. Un lot entier s'annule depuis l'historique. Une note peut aussi s'écrire à la main.
- **Historique** : le statut des recherches et des corrections s'y lit en toutes lettres.
- **Documentation** : toute relue et mise à jour. L'installation a maintenant une page par machine : [Windows](installation-windows.md), [NAS Synology](installation-synology.md), [serveur Linux avec Portainer](installation-linux-portainer.md), qui demande désormais un jeton à l'installation.

## 0.58.0

- **Vérifier les recensements lus par l'IA, beaucoup plus vite** : dans **Recensements**, **Commencer** enchaîne les foyers, famille par famille, de la plus ancienne année à la plus récente. Les lignes sûres sont déjà cochées ; seules les vraies questions ressortent, en orange, une à la fois. **Conforme à l'image, suivant** enregistre et ouvre le foyer suivant ; **Plus tard** le laisse de côté ; **Annuler** revient sur le dernier enregistré. Voir [la saisie](saisie.md#vérifier-les-foyers-lus-par-lia).
- **Petit arbre seulement en cas de doute** : il ne paraît que sous une question. L'arbre du foyer reste replié, et disparaît quand tout est en ordre.
- **Rien n'est créé sans votre clic** : pour une personne absente de l'arbre, le bouton dit ce qu'il ajoute (fiche, naissance estimée, parents).
- **Historique** : annuler un foyer proposé par l'IA le remet dans les propositions à vérifier.

## 0.57.0

- **Images d'un lieu** : la fiche d'un lieu garde maintenant ses documents d'archives (ancien cadastre, carte ancienne, carte postale, photo…). **Ajouter des images** en prend plusieurs à la fois ; **Choisir dans les médias** reprend une image déjà dans l'arbre, sans la copier. Genre, titre, date, lieu-dit et provenance sont facultatifs, et le genre est libre. Voir [la saisie](saisie.md#les-images-dun-lieu).
- **Médias** : un bouton **Lieux** montre ces images, et leurs genres s'ajoutent au choix du type. Un clic sur le nom du lieu ouvre sa fiche.
- **Partage** : une image de lieu peut être privée. Les lecteurs et les liens de partage ne voient que les images des lieux qu'ils voient déjà.
- **Export GEDCOM** : les images des lieux partent dans l'archive et reviennent à l'import.
- Sur téléphone, la carte des lieux n'est plus écrasée quand la fiche d'un lieu est ouverte.

## 0.56.1

- **Installation sur Ubuntu** : la [documentation](installation-linux-portainer.md) a un pas à pas, à la souris avec Portainer ou en ligne de commande. L'application elle-même ne change pas.

## 0.56.0

- **Tous les documents d'une personne** : en haut de sa fiche, le bouton **Documents** donne le nombre de ses actes avec image et les ouvre à la suite, par date, avec leur transcription. Il réunit ses événements, ses unions, ses sources et les actes où elle est nommée, sans doublon et sans mélanger les homonymes. Un choix **Type d'acte** n'en garde qu'une sorte.
- **Sources de la personne** : les vignettes des images s'affichent sous chaque source, comme dans un événement déplié. Une bulle sur le titre indique qu'il ouvre la source. Il en va de même pour les sources d'un couple.

## 0.55.0

- **Code d'installation** : sur un serveur neuf, la création du compte propriétaire demande un code affiché dans le journal du conteneur et dans le fichier `code-installation.txt` du dossier des données. Un inconnu ne peut plus prendre l'arbre avant vous. Un serveur qui a déjà son compte ne demande rien.
- **Adresse du site reconnue seule** : ouvert en https, Stemma84 demande si c'est bien l'adresse de votre site. Un clic suffit, sans variable à remplir ni redémarrage, et le connecteur Claude reçoit la bonne adresse. Si `STEMMA_PUBLIC_URL` ou `STEMMA_TRUST_PROXY` est déjà remplie, rien ne change.
- Sur téléphone, le menu ne laisse plus un grand vide quand l'arbre est vide ou la page courte.

## 0.54.0

- **Sauvegarde complète ou légère** : dans Réglages → Sauvegardes, un interrupteur permet de ne plus garder les images en double. En sauvegarde légère, elles prennent environ moitié moins de place, et une image effacée reste récupérable tant qu'une sauvegarde en a besoin. Rien ne change tant que vous n'y touchez pas.
- **Rappel sur l'accueil** : Stemma84 propose de télécharger une sauvegarde complète quand la dernière date de plus d'un mois. Le rappel se règle sur tous les mois, tous les 3 mois ou jamais.

## 0.53.0

- **Arbre, centrage automatique au choix** : un clic sur une personne ouvre sa fiche sans plus déplacer l'arbre, dans toutes les vues. Le nouveau bouton **Centrage auto**, au-dessus de l'arbre, remet le centrage à chaque clic ; il est éteint au départ, et chaque appareil retient votre choix.
- **Centrer** : quand le centrage automatique est éteint, ce bouton en haut de la fiche met la personne au milieu de l'arbre.

## 0.52.3

- **Petits arbres, noms complets** : chaque case montre le prénom et le nom de famille, même quand il est celui de la personne en orange, et aucun nom n'est plus coupé. Cela vaut pour les recensements et pour l'encart « Famille proche » de la fiche.

## 0.52.2

- **Recensement, un seul petit arbre par fiche proposée** : « Famille proche » montrait deux arbres l'un au-dessus de l'autre, avec la même personne dans les deux. Il n'y en a plus qu'un : ses parents au-dessus, ses frères et sœurs à côté, son conjoint et leurs enfants en dessous.
- **Fiche d'une personne** : l'encart « Famille proche » suit la même présentation, avec la personne en orange.

## 0.52.1

- **Recensement, petits arbres plus lisibles** : dans « Famille proche », la fiche proposée est en orange plein, ses proches cités dans le foyer sont cochés en vert clair, les autres sont pâles. Une légende le rappelle, et les barres bleues et roses ont disparu de ces arbres.
- **Recensement, arbre du foyer** : il est maintenant replié sur une ligne au-dessus du foyer. Un clic l'ouvre, et Stemma84 retient votre choix.

## 0.52.0

- **Espace disque** : une nouvelle page des réglages montre la place qui reste sur le disque, en Go et en pourcentage, et ce que Stemma84 y occupe. Si les sauvegardes sont sur un autre disque, il a sa propre jauge. Un bandeau prévient le propriétaire quand le disque se remplit : orange sous 10 % et 50 Go libres, rouge sous 5 % et 10 Go.
- **Verrouiller une sauvegarde** : elle n'est plus jamais effacée automatiquement, et ne peut pas être supprimée par erreur.
- **Sauvegardes avant restauration** : seules les 3 dernières sont gardées, en plus des 10 dernières faites avant une opération. À la première sauvegarde après la mise à jour, les plus anciennes sont effacées.

## 0.51.2

- **Recensements des Hautes-Alpes (AD05)** : Stemma84 ne propose plus toutes les images de la cote, mais la page de l'acte. Il compare les vues attendues aux numéros des fichiers du dossier d'import, et chaque image rangée confirme les suivantes. Si l'image n'est pas dans le dossier, celles d'une autre commune ne sont plus proposées à sa place.

## 0.51.1

- **Recensements des Hautes-Alpes (AD05)** : les images du dossier d'import sont maintenant proposées. La cote de l'acte précise une pièce (6 M 193/5, vue 4), le nom du fichier seulement la cote générale et une autre vue (`FRAD005_6M_00193_0053.JPG`) : Stemma84 propose les images de la même cote, à regarder avant de choisir.
- **Dossier d'import** : un fichier d'un autre département n'est plus proposé quand la cote est la même (6 M 239 existe dans le Gard et dans les Hautes-Alpes).

## 0.51.0

- **Recensement, arbre du foyer** : pendant la vérification, un petit arbre en haut de la page montre tout le foyer. On voit d'un coup d'œil qui a une fiche choisie, qui reste à confirmer, qui n'est pas dans l'arbre, et qui l'arbre connaît sans que la liste le nomme. Un clic sur une personne mène à sa ligne. Un lien donné seulement par la liste est en pointillés.
- **Recensement, famille proche** : chaque fiche proposée montre ses parents, ses frères et sœurs, ses conjoints et ses enfants ; ceux qui sont aussi dans la liste sont cochés. Pratique pour départager deux homonymes.

## 0.50.2

- **Arbre** : les boutons en haut à droite sont alignés, à la même hauteur.
- **Réglages** : dans les tableaux (comptes, liens de partage, accès de l'IA, synchronisation, arbres), les traits entre les lignes sont de nouveau alignés sur toute la largeur.

## 0.50.1

- **Affichage complet de l'arbre** : un clic sur une personne la place maintenant au milieu de l'écran, sans changer le zoom. Les boutons **Centrer sur une autre personne** et **Individu principal** déplacent aussi la vue.
- **Fiche ouverte à côté** : elle suit la personne choisie en haut de l'arbre, dans toutes les vues.

## 0.50.0

- **Récit de famille plus riche** : il raconte maintenant le foyer de chaque recensement (qui vivait là, avec son âge), les actes notariés et successions (rôle, part, biens, total), les articles de presse, l'heure des naissances, mariages et décès, les jumeaux, et les témoins sans fiche. Chaque fait garde sa source.
- **Sans répétition** : un foyer ou un acte commun à plusieurs personnes est détaillé une fois, puis rappelé. Le texte d'un article de presse n'est repris que si vous cochez les notes.
- **Vie privée** : les personnes masquées, les témoins d'un acte récent et les inconnus d'un recensement récent restent absents du récit.
- **Récits déjà enregistrés** : en les rouvrant, Stemma84 propose le nouveau texte pour chaque personne concernée. Rien ne change sans vous.
- **Grandes inventions** : la **Chronologie** et la **Frise** montrent aussi le train, la photographie, le téléphone, l'électricité, l'automobile, le cinéma, l'avion, la radio, la télévision… avec leur date et leur référence. **L'essentiel** garde les principales, **Tout** en montre une trentaine. Le récit en cite deux par vie, avec les repères historiques.
- **Arbre centré sur la personne** : un clic sur une carte, ou une recherche dans l'arbre complet, place vraiment cette personne au milieu de l'écran, même quand sa fiche s'ouvre à côté. Le bouton **Voir tout l'arbre** montre l'ensemble.
- **Mode clair ou sombre** : dans **Réglages → Affichage**, choisissez **Automatique** (comme l'appareil), **Clair** ou **Sombre**. Le choix est retenu sur l'appareil.

## 0.49.5

- **Passer d'une image à l'autre** : quand un acte, un recensement ou une fiche militaire a plusieurs images, faites glisser l'image, au doigt sur tablette ou à la souris. Des flèches transparentes sont aussi posées à gauche et à droite de l'image.
- **Vignettes des pages** : en plein écran, une rangée de vignettes mène directement à la page voulue. Un bouton de la barre la masque.
- **Plusieurs sources pour un événement** : la visionneuse passe de l'une à l'autre sans se fermer, avec la bonne transcription.
- **Tablette** : dans la visionneuse, deux doigts agrandissent l'image.
- **Téléphone** : le bouton Fermer de la visionneuse ne sort plus de l'écran.
- **Soutenir le projet** : un lien vers la page de don est dans le bandeau du haut. Les visiteurs d'un lien de partage ne le voient pas.

## 0.49.4

- **Un enfant rattaché aux mauvais parents** : sur sa fiche, en mode Modifier, le bouton **Détacher de ces parents** retire seulement l'enfant. Le couple garde son mariage et ses autres enfants.
- **Retirer un parent** : l'icône ⛓ barrée prévient maintenant que ce parent quitte le couple, pour tous les enfants.
- **Bloc « Parents » vide** : il n'apparaît plus à la lecture ; en mode Modifier, on peut l'enlever.

## 0.49.3

- **Foyer de recensement sur deux pages** : l'IA dit maintenant à Stemma84 sur quelles pages se trouve le foyer (4 au plus). Stemma84 cherche chaque image dans l'arbre et dans le dossier d'import, les montre à côté de la saisie et les range ensemble, dans l'ordre. Une page introuvable est signalée.
- **Ajouter la page suivante** : le même bouton existe quand vous saisissez vous-même un recensement ou un autre acte.
- **Autre foyer de cette page** : quand le recensement a plusieurs images, cochez celles où se trouve le nouveau foyer.

## 0.49.2

- **Tableau de bord : recensements**. Une tuile donne le nombre de foyers, de personnes recensées et de foyers à saisir.
- **Recensements par année** : pour chaque recensement, les foyers, les personnes, vos ancêtres trouvés et ceux qui restent **à chercher**. Un clic sur un nombre ouvre les foyers ou les personnes concernés.
- **Page Recensements : filtres et tri**. Filtrez par commune et par année ; triez par commune (réglage de départ), par année ou par nom du chef de foyer.
- Si vous avez personnalisé votre tableau de bord, les deux blocs arrivent à la fin.

## 0.49.1

- **Recensements de Saône-et-Loire (AD71)** : les images du dossier d'import sont maintenant proposées. Sur un microfilm (`6MI007_0210_D.JPG`), le fichier compte les vues de la bobine entière et le site celles de la commune : Stemma84 propose les images de la même bobine, à regarder avant de choisir. Pour un nom sans cote (`AD071_39_1921_0149.JPG`), il se sert du département et de l'année.
- **Cotes écrites avec des zéros** : **Rattacher un dossier** et l'IA reconnaissent aussi `6M_00193` pour la cote 6 M 193.

## 0.49.0

- **Journal des recherches de l'IA** : votre assistant note ce qu'il a cherché, où et avec quel résultat, puis le relit avant de chercher à nouveau. Il ne refait plus deux fois la même recherche.
- **Du nouveau depuis** : pour chaque recherche, Stemma84 dit ce que l'arbre a appris ensuite sur la personne et ses proches. Si cela change la recherche, l'IA peut la recommencer, en disant pourquoi.
- Vous voyez ce journal dans **Suivi → Dépouillements → Par l'IA**, et pouvez en effacer une ligne. L'accès de l'IA doit permettre les propositions.

## 0.48.1

- **Messages de la famille** : une recherche créée d'après un message est maintenant **privée**. Les liens de partage et les lecteurs n'en voient plus ni le texte, ni le nom de l'expéditeur. Celles déjà créées le deviennent aussi.
- **Recherche privée** : la case existe désormais pour toute recherche, dans **Suivi → Recherches**.
- **Remettre à lire** : un message déjà gardé ne crée plus une seconde note. L'écran dit que la première existe toujours.
- **Récits enregistrés** : une personne sortie de l'arbre puis revenue n'est plus racontée deux fois.
- **Recherche dans les actes** : un nom en plusieurs mots (LE FEVRE) trouve ses variantes sans guillemets.
- **Actes notariés** : le total compte aussi « 15 sous 6 deniers », « 50 centimes » et « environ 300 francs », en signalant qu'une valeur est approximative.

## 0.48.0

- **« Je sais quelque chose »** : depuis un lien de partage ou un compte lecteur, la famille peut vous écrire ce qu'elle sait sur une personne. À permettre pour chaque accès dans **Réglages → Comptes et partage** (fermé au départ).
- **Suivi → Messages** : vous gardez chaque message en note, vous en faites une recherche à vérifier, ou vous le refusez. Rien n'entre dans l'arbre sans vous.
- **Sécurité** : texte seulement, sans fichier, en nombre limité. Vous seul lisez les messages : ni les lecteurs, ni les éditeurs, ni l'IA.

## 0.47.0

- **Actes notariés et successions** : sur une source de type **Acte notarié**, **Détailler l'acte** note le notaire, les personnes avec leur rôle et leur part, les biens et leur valeur. Contrat de mariage, testament, inventaire, partage, succession, vente, bail…
- **Valeurs d'époque** : livres, sous et deniers, francs ou euros. Le total se calcule seul, dettes retirées.
- **Pistes** : les héritiers sans fiche, et les enfants de l'arbre que l'acte ne nomme pas. Aucun lien de parenté n'est créé.
- **Sur la fiche** : une rubrique réunit les actes notariés où la personne est nommée.
- **IA** : Claude détaille un acte d'après sa transcription, en une seule proposition à accepter ou à refuser.

## 0.46.0

- **Récits enregistrés** : dans **Outils → Récit**, **Enregistrer** garde un récit avec vos retouches. Vous pouvez en garder plusieurs, les rouvrir, les renommer, en faire une copie.
- **L'arbre a changé depuis ?** En rouvrant un récit, l'écran montre chaque personne dont la fiche a changé, avec le nouveau texte. Vous le prenez ou vous gardez le vôtre. Un passage retouché n'est jamais remplacé sans votre accord.
- **Vie privée** : les récits enregistrés ne sont visibles ni des lecteurs, ni des liens de partage, ni de l'IA.
- **Téléphone** : l'écran du récit ne déborde plus en largeur.

## 0.45.0

- **Imprimer l'arbre** : le bouton **Imprimer** de l'arbre prépare un éventail, les ascendants ou un sablier, du A4 au A0, à imprimer ou à enregistrer en PDF. L'aperçu suit chaque réglage : générations, dates, lieux, numéros Sosa, couleurs, titre.
- **Une feuille par branche** : quand l'écriture devient trop petite, l'écran le dit et propose la découpe. On remonte alors jusqu'aux derniers ancêtres connus, avec des renvois d'une feuille à l'autre.
- **Feuilles A4 à coller** : pour faire une affiche avec une imprimante ordinaire.
- **Personnes vivantes et privées** : masquées au départ à l'impression.

## 0.44.0

- **Recherche dans le texte des actes** : dans **Sources**, la recherche porte aussi sur les transcriptions et les notes. Un extrait surligné s'affiche sous chaque source trouvée. **Orthographes proches** retrouve les noms mal écrits. Une case permet de s'en tenir aux titres.
- **Variantes des noms de famille** : dans **Réglages → Dictionnaires → Noms de famille**, dites que DUPONT et DUPOND sont un même nom. La recherche, les doublons, l'entourage et la saisie d'un acte en tiennent compte. Aucune fiche n'est modifiée.
- **Entourage** : un témoin du même nom que la famille, sans lien connu, est signalé dès un seul acte.
- **IA** : Claude cherche dans le texte des actes et reçoit de courts extraits, sans ouvrir chaque acte.

## 0.43.0

- **Contexte historique** : les grands faits de l'histoire de France (régimes, guerres, épidémies et disettes, lois) s'affichent en bas de la **Chronologie** et dans la **Frise** de l'arbre, avec l'âge de la personne. Chaque fait a sa référence. Les faits régionaux ne se montrent que si la famille a vécu là. Un choix règle l'affichage : **L'essentiel**, **Tout** ou **Masqué**.
- **Vos faits d'histoire locale** : dans la **Chronologie**, **Ajouter un fait local** note une crue, une usine qui ouvre, un incendie. Il s'affiche pour ceux qui ont vécu là, et peut rester privé.
- **Récit de famille** : une case **Repères historiques** ajoute à chaque vie quelques faits de son époque, avec leurs références à la fin.

## 0.42.2

- **De la fiche à l'arbre complet** : le bouton **Arbre** de la fiche devient **Arbre complet** (touche A). Il ouvre toujours l'affichage complet, centré sur la personne et avec elle en surbrillance, au lieu du dernier affichage utilisé.

## 0.42.1

- **Dossier d'import** : en vérifiant un recensement ou en saisissant un acte, choisissez l'image parmi les fichiers du dossier d'import du serveur. Stemma84 propose le bon d'après son nom (même image que le lien, ou même cote, même vue et même année) : cliquez sur **C'est ce fichier**. Le même choix existe sur une source, sur un événement et dans le formulaire d'un nouvel événement.
- **Famille proche** : le petit arbre de la fiche est maintenant un encart en bas à droite, toujours visible quand vous faites défiler. Un clic sur son titre le replie ; sur téléphone, il est replié au départ. Il s'efface pendant la saisie d'un formulaire.

## 0.42.0

- **Menu Recensements** : tous les foyers recensés de l'arbre, à chercher par nom, commune, adresse ou année, et à déplier d'un clic. En haut, les recensements déjà rangés dont le foyer reste à saisir, et le nombre de foyers lus par l'IA à vérifier.
- **Vérifier un recensement proposé par l'IA** : la page de la liste se voit maintenant à côté du foyer. Si un autre foyer de la même page est déjà dans l'arbre, son image s'affiche d'elle-même. Sinon, un bouton **Voir la page aux archives** l'ouvre : **déposez** ensuite l'image téléchargée, ou **collez**-la (l'image, son adresse ou une capture d'écran). Si le lien mène à l'image elle-même, **Télécharger l'image** la récupère d'un clic. Elle reste à côté pendant la vérification et est rangée avec le recensement.
- **Ouvrir le lien d'un clic** : l'acte en ligne s'ouvre depuis la carte de la proposition, en haut de la page de vérification et à côté du champ **Lien**, sans copier l'adresse.
- **Saisir un acte** : une image se colle aussi pour les autres actes, et un acte déjà dans l'arbre sans image peut en recevoir une pendant la saisie.

## 0.41.0

- **Naissances et décès en double** : quand une personne a deux naissances ou deux décès, et qu'un seul a une source, **Outils → Ménage** le détecte et propose de les réunir. L'événement sourcé est gardé, complété par l'autre ; une date ou un lieu différent est signalé avant. Annulable dans l'historique.
- **Fusion de deux personnes** : une recherche notée sur un événement réuni à un autre le suit désormais.
- **Confidentialité des liens et des comptes limités** : un acte commun à une personne montrée et à une personne masquée gardait dans son titre (« Recensement - DUPONT Pierre ») et ses noms de fichiers le nom de la seconde, visible dans les Sources, les Médias et les fiches. Ces noms sont maintenant retirés. Rien à refaire : les liens déjà envoyés sont corrigés aussi.

## 0.40.0

- **Relier deux personnes dans l'arbre** : dans l'**affichage complet**, choisissez deux personnes d'un clic ou par leur nom. Le chemin qui les relie ressort en traits épais, le reste s'efface, et un bandeau dit le lien (« … est l'oncle de … »), par le sang ou par alliance.
- **Deux raccourcis** : **Relier à…** sur la fiche ouverte à côté de l'arbre, et **Voir dans l'arbre complet** dans la vue **Parenté**.
- **Liens de partage** : ouvrir un lien dans un navigateur où vous êtes déjà connecté ne remplace plus votre compte sans prévenir. Stemma84 demande d'abord, avec le choix **Rester connecté** ou **Ouvrir le lien**.
- **En visite par un lien**, un bouton **Se connecter à mon compte** est en haut de l'écran. Sous un lien qui vient d'être créé, un conseil rappelle de l'essayer en navigation privée.
- **Présentation du projet** : page d'accueil GitHub refaite, site en français et en anglais, et captures d'écran dans tout le wiki et la documentation, sur une famille inventée.
- **Soutenir le projet** : dans **Réglages → À propos**, le bouton **Faire un don sur Ko-fi** ouvre directement la page de don.
- **Fiche d'une personne** : un encart **Famille proche**, sous le nom, montre un petit arbre des parents, des frères et sœurs, des conjoints et des enfants. Un clic passe à la fiche du proche sans changer de menu, et le mode Modifier reste actif. L'encart se replie d'un clic sur son titre.
- **Supprimer une personne** : après **Modifier**, un bouton rouge **Supprimer** est en haut de la fiche, à côté de **Terminer**. Il était caché dans le formulaire du nom. Une confirmation est demandée, et l'historique permet d'annuler : la personne supprimée y garde son nom, au lieu d'un « ? ».

## 0.39.4

- **Propositions de l'IA** : des boutons au-dessus de la liste ne montrent qu'un genre de propositions : recensements, images, événements, sources… **Tout cocher** ne prend que celles qui sont affichées. Le filtre reste en place quand vous revenez de la vérification d'un foyer.
- **Propositions dans l'ordre** : elles s'affichent dans l'ordre où les accepter, les premières en haut ; **Accepter la sélection** suit le même ordre. Une proposition qui en attend une autre dit laquelle, et ne peut plus être acceptée trop tôt. L'IA peut aussi proposer d'un coup une personne et ses événements.

## 0.39.3

- **Arbre** : après une modification dans la fiche de droite, l'arbre garde votre zoom et l'endroit que vous regardiez, au lieu de revenir au zoom standard. De même quand vous ouvrez ou fermez la fiche.
- **Lire un document** : dans la visionneuse, la molette zoome doucement, autour du curseur, et s'arrête où vous voulez. Les boutons − et + avancent aussi par petits pas, au lieu de sauter de 100 à 150, 200 puis 300 %. Glissez l'image pour la déplacer.

## 0.39.2

- **Saisir un acte** : la page est gardée dès le premier champ (lieu, heure ou cote compris). Une heure impossible est refusée ; « 4h30 », « midi » ou « 16 heures » sont compris. Une saisie envoyée deux fois après une coupure ne crée plus de doublon.
- **Import d'une archive** : si la page se ferme trop tôt, le serveur finit de ranger les images. Un import qui remplace l'arbre vide aussi l'historique de l'ancien, qui ne pouvait plus être annulé.
- **Connexion** : un inconnu qui tape de mauvais mots de passe ne bloque plus votre compte, sauf depuis de très nombreuses adresses ; celles d'où vous vous connectez d'habitude restent ouvertes.
- **Accès de l'IA** : l'export complet, l'historique, les portables et les réglages lui sont maintenant fermés. Ses outils ne changent pas.
- **Tablette** : la légende de l'arbre est repliée au départ, pour ne plus cacher de cases. Si vous l'avez déjà ouverte ou repliée, votre choix est gardé.
- **Composants** : les failles connues des composants extérieurs sont corrigées, sur le serveur et dans les outils de fabrication de l'application Windows.

## 0.39.1

- **« Cause : Y » disparaît** : certains logiciels (MyHeritage, Family Tree) écrivent « Y » pour dire que l'événement a eu lieu. Stemma84 ne le prend plus pour une cause à l'import, et retire ces lignes déjà importées au démarrage.
- **L'heure par l'IA** : quand Claude lit l'heure d'une naissance, d'un décès ou d'un mariage dans un acte, il la propose ; rien ne change sans votre accord.
- **Sauvegardes plus sûres** : une image abîmée dans les sauvegardes n'empêche plus de retrouver l'arbre ; elle est refaite à la sauvegarde suivante. Une sauvegarde précède aussi les fusions, les remplacements et les suppressions en masse (une par heure au plus).
- **Restauration** : les comptes, liens de partage et accès retirés depuis la sauvegarde ne reviennent plus. Vous gardez votre mot de passe actuel.
- **Portable** : une image dont l'envoi a été coupé repart à l'échange suivant. Une fiche supprimée d'un côté et modifiée de l'autre apparaît dans les conflits, où vous pouvez la rétablir. L'historique du serveur annule aussi ce qui vient d'un portable. Mettez à jour le serveur et le portable ; le premier échange redemande tout l'arbre, une seule fois.
- **Fusion** : les notes, détails et causes des deux événements sont gardés, et un événement privé le reste. Annuler une fusion rend aussi l'individu principal et les accès limités à une branche.
- **Vie privée** : « après 1920 » ou « entre 1920 et 1960 » ne suffit plus pour tenir quelqu'un pour décédé. Les sources que rien ne cite ne sont plus montrées aux lecteurs. Des personnes visibles jusqu'ici peuvent donc être masquées : ajoutez-leur un décès, même sans date.
- **Mise à jour** : la copie faite avant une mise à jour n'est plus effacée si celle-ci échoue plusieurs fois, et une version trop ancienne refuse d'ouvrir un arbre plus récent au lieu de risquer de l'abîmer.

## 0.39.0

- **Guide « Bien utiliser l'IA »** : écrivez « bonjour stemma84 » à Claude, ou ouvrez-le dans Réglages → Accès de l'IA. Une discussion par tâche, quel modèle, les demandes à copier, et par où commencer dans votre arbre.
- **Moins de jetons** : les consignes que Stemma84 donne à Claude sont environ cinq fois plus courtes ; le détail n'est lu que quand il sert.

## 0.38.0

- **Saisir un recensement par foyer** : dans **Saisir un acte**, choisissez **Recensement**, puis une adresse, une année et une ligne par personne (nom, âge ou année de naissance, métier, lien avec le chef). Les personnes déjà connues sont proposées.
- **Arrivées et départs** : choisissez le même foyer au recensement précédent, et Stemma84 montre qui est arrivé, qui est parti et qui est resté, avec la raison quand l'arbre la connaît.
- **Aucun lien de parenté sans vous** : ils sont proposés cases vides. Domestiques et pensionnaires sont gardés par leur nom, sans fiche, sauf si vous en décidez autrement. Tout s'annule d'un clic.
- **Avec Claude** : il cherche les recensements qui manquent, lit une image et propose un foyer entier. Vous le relisez à côté de l'image avant de l'enregistrer ; il ne s'accepte ni d'un clic, ni dans un lot.

## 0.37.0

- **Saisir un acte à côté de son image** : une seule page pour une naissance, un baptême, un mariage, un décès ou une sépulture, avec les parents, témoins, âges, métiers et domiciles. Depuis Sources, Médias ou une fiche (**Saisir cet acte**), ou à partir d'un nouveau fichier. Sur PC et sur tablette.
- **Moins de doublons** : les personnes déjà dans l'arbre sont proposées avec les raisons ; vous choisissez, rien n'est relié tout seul.
- **Vérifier avant d'enregistrer** : la liste de tout ce qui sera créé ou modifié, et un choix à faire quand l'acte et l'arbre se contredisent. L'acte est cité comme source sur chaque fait.
- **Annuler toute la saisie** d'un clic, tout de suite ou plus tard dans l'historique. L'historique prévient aussi quand quelque chose a été rattaché depuis à une fiche qu'il retirerait.

## 0.36.0

- **Conclusions des cas difficiles** : sur la fiche, notez la question, les preuves pour et contre avec leurs actes, votre conclusion et son degré (certain, probable, possible, non tranché). Le récit de famille la reprend et dit clairement ce qui n'est que probable.
- **Entourage** (**Suivi → Entourage**) : les témoins, parrains et marraines qui reviennent dans une famille, et les personnes à la même adresse, avec les actes. Des pistes seulement : aucune parenté n'est déduite.
- **IA** : un assistant branché sur Stemma84 lit les conclusions (sauf les privées) et les pistes d'entourage. Il ne peut pas les écrire.

## 0.35.0

- **Journal des dépouillements** (**Suivi → Dépouillements**) : notez ce que vous avez parcouru aux archives (commune, types d'actes, années, résultat), même sans rien trouver, et retrouvez d'un filtre si vous avez déjà regardé.
- **Feuille de route** (**Suivi → Feuille de route**) : vos recherches à faire, rangées par dépôt d'archives, commune et registre, à imprimer ou à consulter sur la tablette. Les registres déjà dépouillés d'après le journal sont signalés.
- **Avec Claude** : il consulte le journal avant de vous conseiller un registre, et peut proposer d'y noter ou d'y compléter un dépouillement, que vous validez.
- Une recherche peut indiquer son **dépôt d'archives** ; sans choix, ce sont les Archives départementales de son département.

## 0.34.0

- **Récit de famille** (menu **Outils → Récit**) : Stemma84 raconte une partie de l'arbre en phrases, à lire, à imprimer ou à enregistrer en PDF. Choisissez une personne, puis ses ancêtres, un seul côté, ses descendants, ses parents avec ses frères et sœurs et leurs enfants, ou elle seule. Chaque fait renvoie à sa source ; ce qui n'en a pas est signalé, et les questions encore ouvertes sont réunies à la fin. Photos, images des actes, notes et index sont au choix. Les personnes vivantes en sont absentes, sauf si vous cochez la case.
- **Retoucher et copier** : le texte se corrige avant l'impression, sans toucher à l'arbre, et se copie dans Word.
- **Envoyer une image d'acte par l'IA** : un assistant qui a accès au fichier peut le déposer dans le dossier d'import, puis proposer de le rattacher ; vous acceptez toujours avant. Ce moyen consomme beaucoup de votre forfait : au-delà de 20 Ko, l'assistant doit vous annoncer le coût et obtenir votre accord, sinon Stemma84 refuse l'envoi.

## 0.33.1

- **Aide complétée** : après avoir remplacé tout l'arbre par un import GEDCOM, il faut choisir de nouveau la personne de départ des accès limités à une branche. L'aide de l'accès de l'IA précise qu'un éditeur autorisé par le propriétaire peut aussi connecter son assistant.

## 0.33.0

- **Correction de sécurité, à installer sans attendre.** Une adresse écrite d'une façon particulière permettait de lire l'arbre et ses images sans se connecter, personnes vivantes comprises. Rien ne pouvait être modifié ainsi, et les mots de passe et les sauvegardes n'étaient pas accessibles. Si votre serveur est ouvert sur Internet, mettez-le à jour dès maintenant. Toutes les versions précédentes sont concernées.
- **Donner accès à une seule branche de l'arbre** : dans **Réglages → Comptes et partage**, un compte ou un lien peut être limité à une branche. Choisissez la personne de départ, puis **tout son côté**, **ses ancêtres** ou **ses descendants**. Un éditeur limité complète et corrige sa branche ; le reste de l'arbre lui est invisible et interdit. Il n'a ni import ni export GEDCOM, ni historique, ni fusion, ni sauvegardes. Vous voyez et annulez ses modifications dans l'historique.
- **L'IA des autres éditeurs** : une case, décochée au départ, permet à un éditeur de brancher son propre assistant Claude. Cette IA a les mêmes limites que son compte : dans une branche, elle ne lit et ne propose que pour cette branche. Décocher la case coupe l'accès aussitôt.

## 0.32.2

- **Application Windows seule sur un PC : plus de mot de passe.** L'arbre s'ouvre directement, sans compte à créer. Un mot de passe choisi auparavant est retiré à la première ouverture, même s'il est oublié. C'est la session Windows qui protège l'arbre : mettez-lui un mot de passe si d'autres personnes utilisent le PC.
- Rien ne change sur un serveur, ni dans l'application reliée à un serveur : le mot de passe reste demandé.
- **Passer d'un PC à un serveur** : une sauvegarde faite sur un PC sans mot de passe, restaurée sur un serveur, garde l'identifiant et le mot de passe du serveur.

## 0.32.1

- **Mot de passe oublié ?** Un lien sur l'écran de connexion permet d'en choisir un nouveau avec une **clé de secours**. Créez cette clé d'avance dans **Réglages → Sécurité** et notez-la : elle n'est affichée qu'une fois et ne sert qu'une fois. Un message le rappelle au propriétaire tant qu'il n'en a pas. Le code du téléphone, s'il est activé, reste demandé.
- Sans clé, l'écran indique quoi faire : demander un mot de passe provisoire au propriétaire, ou passer par le serveur.

## 0.32.0

- **Application Windows : deux modes de travail**, au choix à l'installation. **Seul sur ce PC** : l'arbre est sur le PC, sans serveur ni Internet. **Relié à mon serveur** : vous travaillez directement sur l'arbre du serveur, comme dans le navigateur. Le choix se change ensuite dans le menu **Fichier → Mode de travail**.
- **Sans connexion, on continue** : en mode relié, une copie de l'arbre et des images est tenue à jour sur le PC. Si le serveur ne répond plus, l'application propose de continuer sur cette copie ; à son retour, elle envoie vos modifications et reprend sur le serveur.
- **Même connexion que dans le navigateur** : en mode relié, il n'y a plus de compte séparé à créer ni de clé à copier. Vous donnez l'adresse du serveur, votre identifiant et votre mot de passe habituels. Ils ouvrent aussi la copie du PC, et un mot de passe changé sur le serveur suit.
- **Serveur** : mettez-le aussi à jour en 0.32.0. Avec un serveur plus ancien, le changement de mot de passe ne suit pas sur le PC.

## 0.31.1

- **Actes en double, avec l'IA** : quand un même acte existe deux fois et que l'un est vide, Claude peut proposer de le supprimer. Vous confirmez deux fois : **Accepter** montre les deux actes côte à côte, puis **Oui, supprimer ce doublon** le supprime. Un acte qui contient encore une image, une citation, une transcription, des notes ou une recherche liée est toujours gardé, et **Accepter la sélection** laisse ces propositions de côté. La suppression s'annule depuis l'historique.
- **Contrôle des données** : l'onglet **Doublons** signale les actes peut-être en double (même dépôt, même cote, même vue), avec un lien vers chacun. Le lien vers l'acte existe aussi pour les sources citées par des événements sans rapport.
- **Tableau de bord : grandes fratries**. Les dix couples qui ont le plus d'enfants connus, avec les années des naissances. Un clic sur le nombre ouvre la liste des enfants.
- **Pas de doublon à l'import** : avant de créer un acte pour une image (**Rattacher un dossier**, ou une proposition de l'IA), Stemma84 cherche s'il est déjà dans l'arbre. Si c'est possible, il vous le demande : utiliser l'acte existant, qui reçoit l'image et est cité sur l'événement, ou en créer un nouveau. Rien n'est rangé sans votre choix.
- **Propositions de l'IA** : les cases à cocher sont de nouveau sur la même ligne que leur texte.

## 0.31.0

- **Plusieurs arbres** : créez dans **Réglages → Arbres** des arbres complètement séparés, sur le serveur comme dans l'application Windows, même sans serveur. Personnes, images, comptes, partages, accès de l'IA et sauvegardes ne se mélangent jamais ; seul votre compte de propriétaire est commun. Votre arbre actuel ne change pas de place ni d'adresse.
- **Passer d'un arbre à l'autre** : une liste apparaît en haut de l'écran dès qu'il y en a deux. L'application Windows rouvre le dernier utilisé.
- **Supprimer un arbre** : il est d'abord mis de côté et peut être remis. L'effacer pour de bon demande une deuxième confirmation.
- **À propos** : un nouvel onglet des réglages, ouvert aussi d'un clic sur le numéro de version, avec la documentation, le code source et les façons de participer ou de soutenir le projet.
- **Application Windows à jour** : elle vérifie une fois par jour si une nouvelle version est parue et propose de la télécharger. On peut aussi le demander par le menu **Aide** ou dans **À propos**, et couper la vérification automatique.
- **Revenir en arrière dans l'arbre** : après avoir changé de personne centrale, **Personne précédente** ramène à celle d'avant, et une flèche repart dans l'autre sens. Le parcours est gardé quand on ouvre une fiche en plein écran puis qu'on revient.
- **Largeur de la fiche à côté de l'arbre** : elle se règle en faisant glisser la barre qui les sépare, et le choix est retenu. Sur un grand écran, la fiche peut passer sur deux colonnes.
- **Installateur Windows** : la dernière page rappelle sobrement comment participer ou soutenir le projet.
- **Onglets des réglages** : ils passent à la ligne au lieu de déborder.

## 0.30.1

- **Affichage complet plus lisible** : les dates et lieux d'union ne se recouvrent plus, les cases et les traits sont plus espacés, et les branches sont rangées pour que les traits se croisent moins. Quand vous choisissez une personne, les traits des autres familles s'atténuent.
- **Légende sur tous les arbres dessinés** : en haut à gauche, elle explique les couleurs, le trait double, les tirets et les autres repères de la vue. Un clic la replie.
- **Zoom** : on peut agrandir deux fois plus qu'avant, et plus on zoome, plus la vignette montre de détails : dates complètes, lieux, profession, unions, enfants, parents, photo.
- **Menu de gauche** : **Suivi** et **Outils** se replient, et **Réduire** ne laisse que les icônes. Le menu reste à l'écran quand la page défile.
- **Sources** : un nouveau filtre par type d'acte (naissances, baptêmes, mariages, décès…), plusieurs à la fois si besoin.
- **Recherches à terminer** : quand un acte cité a son image et son permalien, la fiche propose de marquer la recherche de l'événement terminée.
- **Naissance sur chaque nouvelle fiche** : elle est créée vide avec la personne, et se complète quand vous saisissez la date.
- **Décès et naissances à ajouter** : en haut de **Corrections**, Stemma84 propose le décès des personnes concernées par une date de plus de 100 ans, et la naissance des fiches qui n'en ont pas. On ajoute un par un, tout d'un coup, ou on écarte.
- **Âge dans les arbres** : avec une date « vers », l'âge au décès pouvait être faux de quelques années.
- **Page des prénoms** : elle ne déborde plus sur téléphone.

## 0.30.0

- **Personnes nommées dans un acte** : témoins, parrain, marraine, déclarant, officiant ou parent cité peuvent être reliés à l'acte s'ils sont dans l'arbre, avec leur rôle et une précision. On le fait depuis la page de l'acte ou depuis l'événement, sur la fiche en mode Modifier.
- **Propositions d'après la transcription** : quand l'acte est transcrit, Stemma84 propose les personnes de l'arbre qu'il semble nommer. Rien n'est relié sans votre accord.
- **Sur la fiche** : la nouvelle section **Nommé dans d'autres actes** liste les actes où la personne apparaît, avec un lien vers chacun.
- **Connecteur IA** : Claude peut proposer ces liens, les modifier ou les retirer.
- **Télécharger l'image d'un acte** : à votre demande, Claude propose l'image d'un acte trouvé en ligne, et votre serveur la télécharge et la range quand vous acceptez. Certains sites refusent les téléchargements automatiques : l'image reste alors à récupérer vous-même.

## 0.29.6

- **Tous les prénoms de l'arbre** : la nouvelle page **Outils → Prénoms**, ouverte aussi depuis le tableau de bord par **Voir tous les prénoms**, les liste du plus rare au plus donné en France, ou l'inverse. Pour chacun : le jour de sa fête, les naissances en France depuis 1900, le nombre de personnes qui le portent dans l'arbre et leurs années de naissance. On peut ne voir que les hommes ou que les femmes, et un clic sur un prénom ouvre la liste de ses porteurs.

## 0.29.5

- **Dates** : une date tapée d'un bloc, comme `14051989`, est acceptée et convertie en 14 mai 1989. Celles enregistrées telles quelles avant la version 0.29.4 restent signalées dans le contrôle des données : ouvrez l'événement et enregistrez-le pour les convertir.

## 0.29.4

- **Couple en double** : ajouter un conjoint à un père, puis choisir cette même personne comme mère d'un de ses enfants, créait deux fois le même couple (les parents apparaissaient en double dans l'arbre). Les deux sont maintenant réunis aussitôt.
- **Contrôle des données** : pour un « Couple saisi deux fois », le bouton **Réunir** n'en fait plus qu'un, avec les enfants, événements, notes et sources des deux. L'historique permet d'annuler.
- **Dates** : une date n'est plus vérifiée pendant la frappe, mais en quittant le champ ou avec Entrée. Une date d'un bloc, comme `14051989`, est refusée ; celles déjà enregistrées ainsi sont signalées dans le contrôle des données ([ticket 1](https://github.com/brice30/stemma84/issues/1)).

## 0.29.3

- **Wiki** : le [wiki du projet](https://github.com/brice30/stemma84/wiki) rassemble les premiers pas, une page par écran, l'installation et les questions fréquentes, en français et en anglais. Il suit les versions 0.x.
- **Anglais** : les guides sont traduits, et les menus, les messages et l'installateur de l'application Windows sont en anglais quand Windows ou l'application l'est.
- **Aide** : l'historique des modifications est bien indiqué dans le menu **Suivi**, et non plus dans **Outils**.

## 0.29.2

**Tableau de bord**
- Les chiffres et les noms mènent à ce qu'ils comptent. Un clic sur un prénom ouvre les personnes qui le portent ; de même pour les noms, les professions, les générations, les régions, les naissances et décès, les unions, les écarts d'âge et les jumeaux. Sous chaque nom, la liste dit pourquoi la personne y est.
- Une commune ouvre sa fiche dans Lieux. Les sources récentes ou vides, les médias inutilisés et les recherches d'un département ouvrent leur écran déjà filtré.
- **Couples apparentés** : un clic sur le lien déplie les deux lignées.

**Individus**
- Nouvelle liste **Génération** : n'afficher que les ancêtres d'une génération, dans l'ordre Sosa.

**Images d'un acte**
- La corbeille d'une image, dans la fiche d'une source ou dans un événement déplié de la fiche d'une personne (mode Modifier), la retire de cet acte seulement, après confirmation. L'acte, ses citations et sa transcription restent. Si la même page est aussi rangée dans un autre acte, la question le rappelle et cet exemplaire n'est pas touché.
- **Retirer** garde le fichier et s'annule : aussitôt avec **Remettre l'image**, ou plus tard depuis l'historique. **Retirer et effacer le fichier** reste possible.
- Claude peut proposer de retirer une image (`remove_image`). La proposition montre l'image visée, et **Voir l'acte** s'ouvre sur elle.

**Notice**
- L'aide explique comment corriger un enfant rattaché aux mauvais parents : on retire l'enfant du couple, depuis la fiche du père ou de la mère.

## 0.29.1

**Arbre sur tablette**
- La croix qui referme la fiche est plus grande et reste visible quand on fait défiler la fiche.
- Toucher le fond de l'arbre referme aussi la fiche, sauf si une saisie y est en cours.
- Tablette tenue verticalement, les boutons au-dessus de l'arbre ne débordent plus de l'écran.

**Contrôle des données**
- « Source citée par des événements sans rapport » ne compte plus que les citations en preuve directe. Un acte de mariage qui donne la naissance des époux, ou un acte de naissance celle des parents, n'est plus signalé quand ces citations sont en preuve indirecte.
- Les jumeaux déclarés dans le même acte et les recensements ne sont plus signalés.

**Recherches**
- L'écran ne montre au départ que les recherches à faire et en cours. Chaque statut affiche son nombre, et **Terminées** ajoute les trouvées et les introuvables.
- **Supprimer les recherches trouvées** les supprime d'un coup, après confirmation avec leur nombre. Il remplace **Purger…** sur cet écran. Les introuvables sont gardées : leurs notes disent où l'on a déjà cherché.
- Une corbeille sur chaque ligne supprime une seule recherche ; les cases à cocher en suppriment plusieurs.
- L'événement, la source et les citations ne sont jamais touchés. La suppression s'annule aussitôt, ou plus tard depuis l'historique.
- Claude peut proposer de supprimer une ou plusieurs recherches en une seule proposition (`delete_research`).

## 0.29.0

- **Partage : choisir ce qui est montré**. Un lien de partage ou un compte lecteur masquait toujours les personnes vivantes, donc aussi le propriétaire de l'arbre. Trois cases permettent maintenant d'ajouter les personnes vivantes, les fiches privées, et les actes et notes privés (Réglages → Comptes et partage).
- Les liens et comptes déjà créés ne montrent rien de plus tant que vous ne changez pas leur réglage, avec le bouton **Ce qui est montré** ; leur adresse reste la même.
- **Règles de confidentialité réglables** (même écran) : à partir de combien d'années une personne est tenue pour décédée, que faire des personnes sans aucune date, et les cases cochées d'avance pour un nouvel accès. Sans changement de votre part, les règles restent celles d'avant.
- **Tableau de bord : prénoms les plus originaux**. Les dix prénoms de l'arbre les moins donnés en France depuis 1900, d'après l'Insee, avec les personnes qui les portent.

**Couples apparentés, croisements et naissances multiples**
- **Couples apparentés** : quand des conjoints ont un ancêtre commun, l'union porte le badge « Apparentés, 6e degré ». Un clic montre le lien, les degrés civil et canonique, la consanguinité des enfants et les deux lignées, pour chaque lien s'il y en a plusieurs.
- **Croisements** : les unions entre deux branches de votre famille, par exemple un oncle paternel et une cousine maternelle, avec le lien de chacun.
- **Jumeaux, triplés…** reconnus d'après les dates de naissance, à confirmer, à écarter ou à indiquer à la main.
- **Arbres** : trait double pour les couples apparentés, pointillés pour les croisements, « ×2 » sur un ancêtre présent plusieurs fois (toutes ses places s'éclairent au survol), un même départ de trait pour les jumeaux.
- **Tableau de bord** : taux d'implexe par génération et au total, liste triable des couples apparentés, croisements, statistiques des naissances multiples.
- **Liste des individus** : filtre **Montrer**. **Réglages → Affichage** : masquer ces repères.
- **Claude** : outils `list_related_couples` et `list_multiple_births`, et ces chiffres dans `tree_overview`.
- Si vous utilisez l'application Windows avec le serveur, mettez les deux à jour ensemble.

**Corrigé**
- Éventail : des triangles sombres apparaissaient sous les noms proches du centre.
- Fiche en mode Modifier : dans une fenêtre moyenne, les boutons du haut recouvraient le prénom.

## 0.28.2

- **Arbre, affichage complet** : la molette (et le pincement sur un pavé tactile) ne zoomait pas ; seuls les boutons − et + marchaient. Sur tablette, le zoom à deux doigts ne s'interrompt plus quand les fiches sont remplacées par des rectangles.

## 0.28.1

- **Vue lue dans le nom des images** : la cote n'est plus prise pour la vue (« 3E 1234 - Lot 1 - Média 282 » donne la vue 282). Les numéros à 3 ou 5 chiffres et les noms séparés par des tirets sont lus aussi.
- **Images déjà rangées** : au premier démarrage, les vues fausses sont corrigées sur l'image et sur sa source, et les fichiers renommés. Les vues tapées à la main ne changent pas.
- **Un métier par ligne** : « Menuisier, Cultivateur, Meunier » donne trois professions, à la saisie, à l'import GEDCOM et dans le dictionnaire. Celles déjà enregistrées sont séparées au premier démarrage, avec leur date, leur lieu et leurs sources.

## 0.28.0

**GEDCOM 7**
- L'import lit les fichiers GEDCOM 5.5.1 et **7.0**, et les archives **.gdz** ou **.zip** avec leurs images : celles des actes vont dans leur source, les portraits sur les fiches.
- À l'export, on choisit la **version** : 5.5.1 (choix de départ, lue par tous les logiciels) ou 7.0, avec les images dans un seul fichier `.gdz`.
- **Témoins, parrain, marraine, déclarant, officiant** lus dans le fichier s'affichent dans l'événement déplié, avec un lien vers leur fiche.
- Ce que chaque version garde ou simplifie est expliqué dans [gedcom.md](gedcom.md).

**Corrigé**
- Remplacer par un import un arbre qui avait des portraits échouait.
- Dans une fenêtre étroite, les boutons en haut de la fiche débordaient sur la liste des individus.
- Le service militaire s'exportait sous une balise que GEDCOM ne connaît pas ; c'est maintenant un événement libre « Service militaire », que Stemma84 reconnaît à l'import.

## 0.27.1

- **Arbre, affichage complet** : chaque union a sa couleur de trait et les traits ne se superposent plus. Un clic sur une personne épaissit ceux de ses unions et de ses parents. Corrigé : la vue pouvait s'ouvrir sur un coin vide.
- **Médias** : quatre lignes de vignettes à la fois, les quatre suivantes quand on descend. Corrigé : arrivé en bas de page, tout le reste se chargeait à la file ; **Choisir dans les médias** chargeait aussi toutes les images d'un coup.

## 0.27.0

**Médias**
- Les actes se rangent par type puis par **numéro de département seul** (`naissances/30`), par **pays** pour l'étranger (`naissances/Autriche`), ou dans `sans-departement`. Corrigé : après un import GEDCOM, la plupart des images allaient dans un dossier `AD` sans numéro. Les images déjà rangées ne bougent pas seules : l'écran **Médias** montre au propriétaire ce qui va changer, et attend son accord.
- **Vignettes légères** : la médiathèque et les fiches montrent de petites copies ; l'original reste intact et s'ouvre en pleine qualité. La suite de la liste se charge toute seule en descendant.
- **Type d'acte** (naissance, baptême, mariage…, ou sans acte) et **Trier par** dans la médiathèque.
- Supprimer une image demande **Supprimer aussi le fichier sur le serveur ?**
- **Glisser-déposer** des images sur un acte, dans le formulaire d'un événement et sur la fiche d'une source.
- **Outils → Ménage** : sources citées nulle part, images rattachées à rien et fichiers inconnus, à trier, cocher et supprimer.

**Arbre**
- **Affichage complet** : tous les individus de l'arbre sur une vue, branches isolées à part, avec zoom et recherche.

**Unions**
- Le tableau de bord compte chaque couple une fois : mariage, PACS, union libre, et tout événement du couple daté et sourcé, quel que soit son libellé (divorce exclu). Même règle pour l'âge à la première union et l'écart entre conjoints.
- **PACS** et **Union libre** dans les types d'événement d'un couple ; bouton **Ajouter une source** sous chaque union.

**Autres**
- Export GEDCOM : on choisit ce que contient le fichier (personnes vivantes, données privées, sources, notes, recherches, médias), avec ou sans les images (archive ZIP).
- Carte : corrigé, OpenStreetMap refusait ses cartes (« Access blocked ») sur certains ordinateurs. S'il refuse encore, le Plan IGN s'affiche à la place.
- Sources : les repères **M** (média) et **T** (transcription) apparaissent aussitôt dans la liste.

## 0.26.0

**Les lieux, à la façon d'Heredis**
- Écran **Lieux**, onglet **Index des lieux** : tous les lieux en tableau (ville, code postal, département, région, pays, coordonnées, utilisations, subdivisions), triable par colonne, avec **Remplacer par…** pour fusionner des lieux en double, **Supprimer les lieux inutilisés** et **Voir sur la carte**.
- **Fiche du lieu** : note (privée ou non), **Respecter la saisie**, et **variantes** (ancien nom, autre orthographe) rattachées au lieu principal.
- **Subdivisions** (adresse précise, hameau, lieu-dit) : la « précision du lieu » s'appelle désormais la subdivision. Elle est proposée pendant la saisie parmi celles déjà employées pour ce lieu, avec ses coordonnées. Dans l'index, chaque lieu montre ses subdivisions, qu'on renomme, place ou fond l'une dans l'autre, pour tous leurs événements.
- **Recherche sur OpenStreetMap et à l'IGN**, depuis la saisie d'un événement, la fiche du lieu (**Compléter** ou **Remplacer**) et les subdivisions. Seul le texte cherché est envoyé ; il faut Internet.
- **Réglages → Pays** : les communes de l'Algérie ne sont plus livrées. Le propriétaire télécharge les pays qu'il veut (Algérie, Italie, Belgique…, source GeoNames) ; leurs villes et villages sont ensuite proposés pendant la saisie et servent à **Placer les communes connues**.
- Voir [saisie.md](saisie.md).

**Fusionner deux personnes**
- Sur la fiche, en mode Modifier, **Fusionner…** ; ou **Fusionner** sur un doublon du contrôle des données. Les deux personnes sont mises face à face et l'on choisit, **détail par détail**, ce qu'on garde de la personne 1 ou de la personne 2 quand ils diffèrent (et, pour un événement, les deux). **Deux confirmations** sont demandées avant d'appliquer.
- Tout le reste de la personne 2 passe à la personne 1 (événements, notes, sources, médias, recherches, unions, parents) ; les unions avec le même conjoint se réunissent ; le nom écarté reste comme autre nom. La fusion s'annule depuis l'Historique.
- Voir [saisie.md](saisie.md).

## 0.25.2

**Application Windows, seule et hors ligne**
- L'application Windows peut servir seule, sans serveur : sa base de données est sur le PC (`%APPDATA%\Stemma84\donnees\stemma84.db`), créée au premier lancement, avec son propre arbre (saisi ou importé d'un GEDCOM) et ses sauvegardes. L'installateur contient tout et ne télécharge rien. La synchronisation avec un serveur reste possible plus tard.
- Installation silencieuse, sans questions : `Stemma84-Setup-<version>.exe /S` (et `/D=` pour choisir le dossier).
- Écran Lieux : sans connexion, un message dit que le fond de carte est indisponible ; les lieux restent placés.
- Voir [application-windows.md](application-windows.md).

**Lieux homonymes (Vienne en France ou en Autriche)**
- En saisissant un événement, le champ **Lieu** propose sous lui tous les lieux possibles du nom tapé : ceux de l'arbre, les communes du catalogue (créées avec département, région et coordonnées) et « dans un autre pays » (on tape le pays). Avant, un nom inconnu devenait toujours un lieu en France.
- Écran Lieux, **Modifier** : le bouton **Ce lieu n'est pas en France** retire le département, la région, le code postal et les coordonnées d'un lieu étranger pris pour une commune française ; on tape le pays et on le place sur la carte. Tous ses événements suivent.
- Claude peut proposer un lieu (**create_place**), en corriger un (**update_place**), et préciser dans un événement le département ou le pays du lieu, pour ne pas confondre les homonymes. Voir [ia-mcp.md](ia-mcp.md).

**Tableau de bord**
- La tuile des unions compte aussi les PACS. L'écart d'âge entre conjoints et l'âge à la première union comptent aussi les couples pacsés : l'union est le PACS ou le mariage, le plus ancien des deux. Le PACS est reconnu à son libellé (« PACS » ou « Pacte civil de solidarité »), tel qu'Heredis l'exporte. Voir [saisie.md](saisie.md).

## 0.25.1

**Propositions de l'IA**
- Après **Tout accepter**, chaque proposition qui n'a pas pu être appliquée est nommée avec sa raison, même quand elle n'apparaît pas dans la liste « à revoir » (refus du serveur avant d'appliquer, connexion coupée). Avant, le message l'annonçait sans qu'on la trouve.
- Après une coupure de connexion (téléphone en 4G/5G), l'envoi d'une proposition est réessayé seul, jusqu'à trois fois en une vingtaine de secondes. Si l'envoi perdu avait en fait abouti, la proposition compte comme acceptée, sans erreur ; de même quand on la renvoie soi-même.
- Une proposition déjà décidée entre-temps ailleurs (autre onglet, autre appareil) n'est plus comptée comme un échec.
- Le bilan s'écrit au singulier quand il n'y en a qu'une, et le nombre de propositions acceptées n'est plus en rouge.

## 0.25.0

**Dictionnaires**
- **Réglages → Dictionnaires** (propriétaire et éditeurs) rassemble les prénoms, les professions et les dépôts d'archives de l'arbre.
- Un prénom ou une profession se corrige partout d'un coup (**Remplacer partout**) ; vers une orthographe déjà employée, les deux n'en font plus qu'un. Un prénom féminin porté par un homme, ou l'inverse, est signalé.
- Les dépôts se modifient (nom, type, département, site internet, adresse électronique), se fusionnent et se suppriment quand ils n'ont plus de source. Un dépôt créé sous un nom déjà employé reprend l'existant, sans doublon.
- Claude voit les dépôts de l'arbre et crée celui d'un acte qu'il propose quand il manque (à l'acceptation de la proposition). Voir [catalogues.md](catalogues.md#les-dictionnaires-de-larbre).

**Les recherches se ferment quand l'acte est trouvé**
- Citer une source sur un événement passe sa recherche ouverte à « Trouvé », avec la source et la cote, la vue et le numéro de l'acte ; l'événement passe à « recherches terminées » et la pastille de la fiche diminue. Retirer la dernière source la remet « À faire ».
- Quand une personne a plusieurs actes du même type (deux mariages), la date attendue départage ; au moindre doute, rien ne se ferme. Les recherches gardent désormais l'événement qu'elles visent.
- **Rattraper** (écran Recherches) fait de même pour les recherches plus anciennes : la liste d'abord, puis la fermeture après une sauvegarde. Aucune recherche n'est supprimée.
- Nouveau filtre **Où chercher** : à chercher en ligne, sans date ni lieu, trop récent pour être en ligne (seuils réglables). Le total de l'en-tête ne compte plus les recherches sans date ni lieu. Voir [saisie.md](saisie.md#quand-lacte-est-trouvé).

**Propositions de l'IA : l'acte sous les yeux**
- Chaque proposition montre l'acte d'où elle vient : titre, dépôt, cote et vue, vignette de l'image, et le lien de l'acte en ligne. **Voir l'acte** ouvre l'image en grand, zoomable, avec la transcription à côté.
- Quand Claude n'a pas pu lire un mot, un chiffre ou un nom avec certitude, la proposition le signale dans un encadré orange **Lecture à vérifier**, et l'image de l'acte est montrée en grand.
- Claude nomme désormais l'acte qu'il a lu ; à défaut, Stemma84 le retrouve d'après la proposition (source modifiée ou citée, sources de l'événement modifié). Voir [ia-mcp.md](ia-mcp.md#4-accepter-ou-refuser-les-propositions).

## 0.24.0

**Articles de presse**
- Une source de type **Presse** a son propre formulaire : journal, date du numéro, genre d'article (avis de naissance, de mariage, de décès, nécrologie, fait divers, annonce légale, rubrique militaire, distinction), page et colonne. Son titre se compose seul : « Avis de décès - Le Petit Exemple - 14 juillet 1934 ».
- Collé dans le lien, un lien Gallica donne la page ou la date du numéro, un lien RetroNews le journal et la date : le formulaire les propose, **Reprendre** remplit les champs.
- **Personnes nommées** : sur la fiche de l'article, **Relier une personne nommée** choisit ou crée une personne et note son rôle (« le défunt », « sa veuve »). L'article s'ajoute à ses sources.
- Les articles paraissent sur la **chronologie**, en violet, à la date du numéro, pour les personnes qu'ils citent ; un clic ouvre l'article.
- Claude (MCP) sait lire un article, relier les personnes nommées, proposer des recherches pour les absents, et les événements, professions et domiciles que l'article apprend. Voir [saisie.md](saisie.md#les-articles-de-presse).
- L'export GEDCOM garde la page, la colonne et le genre.

## 0.23.0

**Registres matricules**
- Sur la fiche d'une personne, en mode Modifier, **Registre matricule** ouvre un formulaire qui suit la fiche matricule. Ce qu'on y saisit va dans deux notes, montrées à part sous **Service militaire** : la note **Service militaire** (classe, numéro, bureau de recrutement, instruction, conseil de révision, services, campagnes, blessures, décorations, localités successives) et la note **Description physique** (le signalement).
- Le formulaire crée aussi l'événement **Service militaire** (date d'incorporation, lieu, corps) s'il manque.
- Les notes déjà nommées « Service militaire » ou « Description physique » sont reprises, sans perdre ce qu'elles contiennent d'autre. Elles restent du texte ordinaire, gardé tel quel par l'export GEDCOM.
- Claude (MCP) sait lire une fiche matricule et proposer ces deux notes, rangées de la même façon, et l'événement Service militaire. Voir [saisie.md](saisie.md#le-registre-matricule).

## 0.22.1

**Chronologie redessinée, sur le modèle de Gramps Web**
- Une seule ligne de temps au milieu de l'écran, sur toute la hauteur disponible, graduée en années, puis en mois et en jours en zoomant.
- Chaque événement est un point de la couleur de son type (naissance, décès, mariage, baptême, inhumation, autre) ; sa forme dit la précision de la date (rond vide pour « vers », triangles pour « avant » et « après »).
- Une zone ombrée montre où les événements se concentrent.
- Les étiquettes (« Naissance de … » et la date) apparaissent quand il reste assez peu d'événements à l'écran, reliées à leur point et rangées au-dessus et au-dessous de la ligne.
- Au départ, la frise montre les dix derniers événements ; les boutons de zoom sont en bas à droite, et les flèches et les touches + et − du clavier fonctionnent.
- Filtres sur une personne ou sur un lieu, chacun avec sa pastille.

**Installation**
- La documentation précise où régler la limite de mémoire dans Container Manager et ce que fait le contrôle de santé.

## 0.22.0

**Historique des modifications**
- **Suivi → Historique des modifications** liste chaque enregistrement fait dans l'arbre : qui, quand, d'où (saisie, proposition de l'IA acceptée, annulation, synchronisation), et les fiches touchées. Filtres par période et par personne qui a modifié.
- Un clic montre ce qui a changé, fiche par fiche, champ par champ (avant / après).
- **Annuler cette modification** la défait. Si une fiche a changé depuis, l'annulation doit être forcée, en connaissance de cause. Une annulation s'annule à son tour.
- La fiche d'une personne a son propre historique, en bas.
- L'historique commence avec cette version.

**Chronologie**
- Nouvel écran **Chronologie** : tous les événements datés de l'arbre sur une frise que l'on fait glisser et que l'on zoome (boutons, molette, pincement). Les libellés apparaissent en zoomant ; un clic sur un point montre les événements de cette date.
- Filtre sur une personne (elle seule, ses ancêtres ou ses descendants) ou sur un lieu. **Afficher sur la chronologie** depuis la fiche d'une personne ou la carte d'un lieu.

**Compléter l'arbre depuis le graphique**
- Un **mode édition** (bouton crayon ou touche E) montre les « + » des cartes ; hors de ce mode, l'arbre se consulte sans risque de clic malheureux.
- En ajoutant un proche nouveau, on saisit aussi sa naissance et son décès (date et lieu), quel que soit son lien.

**Images d'actes : plus rapides, et le serveur ne tombe plus**
- Les scans s'ouvrent environ dix fois plus vite pour l'IA (`view_image`) : une page entière ou une partie agrandie revient en une fraction de seconde. Le traitement passe par sharp (libvips), qui réduit l'image dès sa lecture.
- Le serveur ne tombe plus quand l'IA ouvre beaucoup de scans, l'un après l'autre ou en parallèle : chaque image ne demande plus qu'une centaine de Mo, au lieu de près d'un Go, et se traite dans un processus à part. Le site et les autres outils continuent de répondre pendant ce temps.
- Stemma84 s'adapte à la machine (mémoire et cœurs) pour choisir combien d'images traiter en même temps ; sur un NAS à 2 cœurs, une à la fois. Une demande qui attend trop longtemps reçoit « serveur occupé, réessayez » au lieu d'une coupure.
- Une partie déjà vue d'un scan revient immédiatement (cache sur disque, dans `data/cache`).
- La conversion des TIFF au classement bénéficie des mêmes améliorations ; les images affichées dans l'interface sont envoyées en flux.
- Docker : le fichier `docker-compose.yml` d'exemple fixe une limite de mémoire (`mem_limit: 1g`) et un contrôle de santé. Voir [installation.md](installation.md#mémoire-et-images-dactes).

**Pistes de l'IA**
- Liens des Archives du Gard : la vue proposée d'après le lien est celle de l'acte (paramètre `img=`), et non plus la dernière vue du registre (`e=`).

## 0.21.0

**Aperçu des propositions de l'IA**
- Un bouton **Aperçu** sur chaque proposition montre, avant de l'accepter, ce qui changerait dans l'arbre : chaque fiche touchée, champ par champ, avant et après.
- Les changements automatiques sont montrés aussi (lieu créé, titre de source recalculé). Rien n'est enregistré, et une proposition qui échouerait le dit d'avance.

**Recherches et Corrections façon tableau des tâches**
- Au choix, la liste ou un tableau par statut : on glisse une carte d'une colonne à l'autre pour changer son statut.
- Tri par défaut : statut, les terminées en dernier, puis priorité. Les terminées se masquent seules après 14 jours (réglable), avec « Afficher les N plus anciennes ».
- Dans Corrections, le problème et la correction proposée se modifient sur place, d'un clic.

**Choisir une image déjà dans l'arbre**
- **Choisir dans les médias**, à côté de l'envoi d'un fichier, sur une source, sur un événement et dans le formulaire d'un nouvel événement : recherche par fichier, acte, personne ou vue, puis un clic pour l'attribuer à l'acte.

## 0.20.0

**Claude lit les images des actes**
- Par le connecteur, Claude ouvre lui-même les images de l'arbre et du dossier d'import, sans que vous ayez à les afficher dans Stemma84.
- list_media liste les images avec leurs noms, leur source et leurs personnes ; il trouve aussi les actes qui ont une image mais pas encore de transcription.
- view_image montre la page entière, puis une partie agrandie pour lire l'écriture ; l'image peut être tournée ou contrastée.
- Claude propose la transcription ; elle n'est enregistrée qu'après votre accord.

**TIFF et BMP convertis en JPEG**
- Stemma84 vérifie le format de chaque image au moment de la ranger : un TIFF ou un BMP devient un JPEG en pleine résolution, qui s'affiche partout et que Claude peut lire. Un TIFF de plusieurs pages donne une image par page.
- Les TIFF et BMP déjà dans l'arbre sont convertis une fois, au démarrage. L'original n'est pas gardé : la copie de qualité reste aux archives, à l'adresse du permalien.

## 0.19.0

**Sources**
- Filtres « avec » ou « sans » : transcrites ou non, avec images ou sans, avec ou sans cote, citées ou non, privées ou non.
- Plusieurs filtres se combinent : par exemple les actes avec images mais sans transcription. Le nombre de sources s'affiche à côté de chaque choix.

**Une page qui porte plusieurs actes**
- Une même vue de registre (un baptême et une sépulture, par exemple) se rattache à chacun de ses actes. Chaque acte a sa copie, rangée et nommée d'après lui.
- Avant, l'import refusait une telle page (« déjà dans l'arbre ») : une proposition de l'IA restée « à revoir » pour cette raison passe maintenant avec **Réessayer**.
- Sous chaque vignette, **Même page que :** donne les autres actes de la page ; la médiathèque marque ces pages **2 actes**.
- Le bouton ⧉ rattache une page à un autre acte ; la fiche d'une source propose les pages déjà rangées pour la même cote et la même vue.
- Claude voit les pages partagées et peut proposer de reprendre une page pour un autre acte (reuse_image).

## 0.18.0

**Application Windows et travail hors ligne**
- Nouvelle application Windows : une copie complète de l'arbre et des images sur un portable, utilisable sans connexion.
- Synchronisation avec le serveur dans les deux sens. Quand un même champ a changé des deux côtés, la version la plus récente l'emporte et l'autre est gardée dans Réglages → Synchronisation → Conflits, pour la revoir. Voir [synchronisation.md](synchronisation.md).

**Saisie**
- Âge dans l'acte : l'âge écrit dans l'acte a son champ ; sinon il est calculé d'après la naissance.
- Naissance estimée : sans naissance ni baptême datés, Stemma84 la déduit de l'âge écrit dans un acte (« vers 1837 ») et propose de l'enregistrer.
- Notes mises en forme : gras, italique, listes, liens, intertitres, avec une barre de saisie. Les notes HTML importées de Heredis s'affichent correctement.
- Cote et vue d'après le lien : le formulaire de la source les propose quand le permalien des archives les contient.

**Images des actes**
- Ordre des images d'un acte : chaque image se range d'après son nom de fichier (vues, recto et verso, folios), à l'ajout comme à l'import.
- On fait glisser les images pour changer leur ordre, et on déplace une image rangée dans le mauvais acte vers une autre source.
- La médiathèque et l'import d'un dossier signalent les actes dont l'ordre semble faux.
- Le numéro de vue est lu dans le nom des fichiers importés et repris dans le nom des médias.

**Suivi**
- Purge des recherches et des corrections terminées : toutes, les plus anciennes, ou seulement celles qu'on laisse cochées.
- Propositions de l'IA : l'acceptation groupée continue quand on change d'écran, et une proposition n'est jamais appliquée deux fois. L'historique des propositions se purge, en entier ou une à une.

**IA (serveur MCP)**
- Claude vérifie l'ordre des images des actes et propose de les ranger ou de les déplacer.
- Il rattache plusieurs images à un même acte en une seule proposition.
- Il relève les sources dont le lien donne une cote ou une vue absente ou différente.

## 0.17.0

- Glisser pour modifier ou supprimer, sur tablette et téléphone (événements, notes, citations), avec annulation de la suppression.
- Annotations sur l'image d'un acte : stylo sensible à la pression, surligneur, gomme ; l'image d'origine reste intacte.
- Transcription ouverte depuis l'événement ; carte de la personne au survol de l'Apple Pencil sur les noms.

## 0.16.0

- Saisie plus rapide sur la fiche : mode Modifier gardé d'une fiche à l'autre ; date, lieu, prénom et nom modifiables sur place.
- Boutons rapides pour les événements qui manquent, formulaire d'événement réduit, Entrée et Échap partout.
- Naissance saisie avec l'enfant, mariage avec le conjoint ; citation depuis la ligne, avec les sources suggérées ; cote et vue depuis la citation.
- Images de l'acte montrées et ajoutées dans l'événement.

## 0.11.0

- Connecteur Claude : Stemma84 s'ajoute comme connecteur personnalisé sur claude.ai, dans le navigateur, sur tablette et sur téléphone, sans jeton à copier.
- Réglages → Accès de l'IA : adresse du connecteur, mode d'emploi, liste des connecteurs autorisés et retrait.
- Nouvelle variable `STEMMA_PUBLIC_URL` : l'adresse publique annoncée aux connecteurs.

## 0.10.0

- Aide intégrée : un bouton « ? » sur chaque page, chaque fiche et chaque onglet des réglages, en français et en anglais.
- Accès de l'IA : mode d'emploi pas à pas pour brancher Claude.
- Contrôle des données : onglet Ignorés, « Ne plus ignorer », confirmation avant d'ignorer.
- Sauvegardes : le ménage des anciennes sauvegardes ne bloque plus sur les dossiers du NAS.
- Messages d'erreur plus clairs, avec une référence à retrouver dans le journal du serveur.

## 0.9.0

- Comptes éditeur et lecteur, liens de partage ; les lecteurs ne voient ni les personnes vivantes ni les données privées.
- Restauration d'une archive de sauvegarde depuis l'interface.
- Serveur MCP pour travailler avec Claude : lecture de l'arbre, propositions de modification à accepter dans Suivi → Propositions de l'IA.
- Interface en anglais.

## 0.8.0

- Lieux et carte : liste et fiche des lieux, catalogue des communes, parcours d'une personne, fonds OpenStreetMap, Plan IGN, état-major et Cassini.
- Arbre compact : toute la descendance d'un ancêtre.
- Transcription d'un acte à côté de l'image zoomable.
- Rattachement d'un dossier d'images d'après le nom des fichiers.
- Tableau de bord personnalisable ; actions groupées sur les recherches et les corrections.

## 0.7.0

- Vues de l'arbre : sablier, descendants, lien de parenté nommé, frise.
- Export GEDCOM, « + » sur chaque carte de l'arbre, contrôle des données, médiathèque.

## Versions précédentes

Les fondations (0.1 à 0.6) et les versions sans note détaillée (0.12 à 0.15) sont décrites dans la [feuille de route](feuille-de-route.md).
