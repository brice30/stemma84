# Feuille de route

## Phase 1 : fondations *(terminée)*

- [x] Dépôt, licence, règles de contribution
- [x] Modèle de données et schéma de la base
- [x] Règles de nommage des médias, avec tests
- [x] Serveur minimal (santé, base, migrations) et interface minimale
- [x] Image Docker, port réglable
- [x] GEDCOM de test fictif reproduisant un export Heredis
- [x] Catalogues de référence livrés à l'installation (communes, prénoms, pays, métiers)
- [x] Publication sur GitHub (code sous licence AGPL, image Docker publiée à chaque version)

## Phase 2 : le cœur *(terminée)*

Fait **en premier**, avant tout accès depuis Internet (voir [sauvegarde-et-securite.md](sauvegarde-et-securite.md)) :

- [x] **Sauvegardes** : quotidienne automatique, avant chaque opération risquée, à la demande, archive téléchargeable chiffrable, restauration, alerte en cas d'échec.
- [x] **Comptes et connexion** : compte propriétaire au premier lancement, mots de passe protégés, double authentification avec codes de secours, sessions, protection contre les essais de mots de passe, en-têtes de sécurité, journal d'activité.
- [x] **Préférences** de l'arbre (comme Heredis), contrôles de cohérence, définition de l'événement complet, exceptions de majuscules.

Puis :

- [x] **Import GEDCOM** : lecture 5.5.1 et des balises Heredis (état des recherches, preuve directe ou indirecte, notes de recherche gardées en notes, statut d'union), dates républicaines converties, lieux regroupés, rapport avant import, sauvegarde juste avant, balises inconnues conservées pour l'export.
- [x] **Contrôle des données** (menu Outils) : doublons probables, personnes et branches isolées, sexe inconnu, naissances, décès et mariages multiples, parents de même sexe, dates impossibles entre personnes, dates illisibles et événements vides ; chaque point expliqué, à noter dans les corrections ou à ignorer.
- [x] **Export GEDCOM** : tout l'arbre en GEDCOM 5.5.1 UTF-8 (lieux, sources et dépôts, citations avec fiabilité et type de preuve, recherches en cours, filiation, balises Heredis), avec ou sans les personnes vivantes, les données privées, les sources, les notes, les recherches et les médias (noms seuls, ou archive ZIP avec les images) ; ce que GEDCOM ne prévoit pas (étiquettes, fiche terminée, Sosa, type et vue des sources) est écrit dans une balise `_STEMMA` relue à l'import ; les balises gardées à l'import sont remises à leur place ; un fichier exporté se réimporte à l'identique.
- [x] **GEDCOM 7.0** : lecture et écriture, archives `.gdz` avec les images, témoins et parrains rattachés aux événements ; la version se choisit à l'export (voir [gedcom.md](gedcom.md)).
- [x] **Liste des individus** avec recherche et jauge ; interface « clair et moderne ».
- [x] **Fiche individu** en lecture : identité, étiquettes, événements en frise avec lieux et sources, parents, frères et sœurs, unions et enfants (cliquables), notes, recherches à faire.
- [x] **Calendrier républicain** : dates affichées dans les deux calendriers pendant la période (1792-1805), convertisseur dans Outils, lecture des dates écrites en toutes lettres (« 13 frimaire an II »).
- [x] **Saisie** : nouvelle personne, identité et étiquettes, événements (personne et couple), notes, suppression d'une fiche. Dates tapées en français ou en républicain, lieux choisis dans l'arbre ou créés, majuscules automatiques. Chaque modification est versionnée et inscrite au journal de synchronisation. Voir [saisie.md](saisie.md).
- [x] **Âge dans l'acte** : l'âge écrit dans l'acte (personne, ou époux et épouse) a son champ ; sinon il est calculé d'après la naissance, et un écart trop grand est signalé ; sans date de naissance, elle est estimée d'après cet âge. Voir [saisie.md](saisie.md), « Âge dans l'acte ».
- [x] **TIFF et BMP convertis en JPEG** au classement, une image par page ; ceux déjà rangés, au démarrage.
- [x] **Claude lit les images des actes** : il liste les images de l'arbre et du dossier d'import, les ouvre et les agrandit pour transcrire, puis propose la transcription.
- [x] **Une page pour plusieurs actes** : une vue de registre rattachée à chacun de ses actes, repérée et proposée pour la même cote et la même vue, aussi par Claude.
- [x] **Filtres combinables des sources** : avec ou sans transcription, images, cote, citations ; plusieurs à la fois.
- [x] **Purger les recherches et les corrections terminées** : toutes, les plus anciennes, ou seulement celles qu'on garde cochées. Voir [saisie.md](saisie.md).
- [x] **Propositions de l'IA** : acceptation groupée qui continue quand on change d'écran, jamais appliquée deux fois ; purge de l'historique, en entier ou une à une. Voir [ia-mcp.md](ia-mcp.md).
- [x] **Cote et vue d'après le lien** : le formulaire de la source les propose quand le permalien les contient ; Claude relève les sources dont le lien dit autre chose. La vue de chaque image est lue dans le nom de son fichier. Voir [saisie.md](saisie.md).
- [x] **Ordre des images d'un acte** : chaque image se range d'après son nom de fichier, à l'ajout comme à l'import ; on la fait glisser ou on la déplace vers une autre source ; un ordre contraire aux noms est signalé, et Claude peut le contrôler et proposer de le corriger. Voir [saisie.md](saisie.md), « L'ordre des images et leur place ».
- [x] **Notes mises en forme** : gras, italique, listes, liens, intertitres, avec une barre de saisie ; les notes HTML de Heredis s'affichent mises en forme. Voir [saisie.md](saisie.md), « Les notes ».
- [x] **Liens familiaux** : ajouter un père, une mère, un frère ou une sœur, un conjoint, un enfant (nouvelle fiche ou personne de l'arbre), type d'union, filiation, retrait d'un lien. Refus des boucles (personne ne devient son propre ancêtre) et des doublons.
- [x] **Sources** : citer une source (nouvelle ou déjà dans l'arbre) sur un événement, une personne ou un couple, avec type de preuve, fiabilité et ce que dit la source ; titre proposé (« Acte de naissance - DUPONT Jean ») ; dépôts d'archives ; écran **Sources** avec recherche, fiche de la source, modification, suppression et liste de ce qui la cite.
- [x] **Fiche plus lisible** : lecture sur deux colonnes, mode Modifier, événements dépliables ; **pastille** des recherches et corrections en attente ; **index A à Z** dans la liste ; **photo** de chaque personne.
- [x] **Mises à jour plus sûres** : copie de la base avant chaque nouvelle version, arrêt propre du conteneur, numéro de version affiché dans l'application.
- [x] **Titres des sources standardisés** (« Acte de naissance - DUPONT Jean Pierre »), tenus à jour automatiquement, ancien titre conservé, titre libre possible.
- [x] **Images des actes** rattachées aux sources, rangées et nommées automatiquement (voir [nommage-des-medias.md](nommage-des-medias.md)), visionneuse avec la transcription à côté.
- [x] **Recherches et corrections** : tableaux triables et filtrables, statut modifiable dans le tableau, création automatique des recherches pour les actes non sourcés.
- [x] **Arbre navigable** en cartes : ancêtres sur 1 à 15 générations (cartes de plus en plus petites, tout à l'écran), ouverture et retour sur l'individu principal, affichage en **éventail** (lignées en couleur, numéro Sosa, 180° à 360°), frères et sœurs, conjoints et enfants, mariage sous chaque couple ; clic pour voir la fiche à côté, double-clic pour l'ouvrir en grand, centrage automatique au choix ; glisser et zoomer à la souris comme au doigt ; cases « + » pour ajouter les parents inconnus.
- [x] **Tableau de bord** : tuiles de synthèse, naissances et décès par période, ascendants et actes sourcés par génération, âge à la première union, noms, prénoms, professions, communes, recherches par département, anniversaires et éphéméride ; choix de l'individu principal.
- [x] **Médiathèque** : toutes les images (actes et portraits) en vignettes, filtre, recherche, visionneuse ; images jointes dès la saisie d'un acte.
- [x] **Arbre, suite** : tous les conjoints de la personne et les autres unions des ancêtres, sigles réglables (émojis acceptés), fiche ouverte à côté de l'arbre au clic, modification en plein écran au double-clic.
- [x] **Navigation** : menus Suivi et Outils, boutons Précédent et Suivant ; étiquettes en un clic (dont Mort pour la France), cadre des recherches dans la fiche, pastille « fiche terminée » dans la liste.
- [x] **Médias, suite** : rattachement d'un dossier existant à partir des noms de fichiers (département, cote, vue, type d'acte, nom et prénoms) ; proposition vérifiée avant tout envoi, source créée au besoin.
- [x] **Vues de l'arbre** : sablier, descendants sur 10 générations, lien de parenté nommé entre deux personnes (degré civil, schéma de l'ancêtre commun, lien par alliance), frise chronologique.
- [x] **Balises Heredis lues à l'import** : coordonnées GPS du hameau ou de la rue (`_SUBMAP`), cases « sans descendance » et « sans union » (`_CLS`, `_ULS`), étiquettes libres (`_ETI`), e-mail des archives ; toutes réécrites à l'export pour Heredis.
- [x] **Arbre, ajout depuis les cartes** : « + » sur chaque carte pour ajouter un père, une mère (s'ils manquent), un conjoint, un enfant, un frère ou une sœur.
- [x] **Lieux et carte** (inspiré de Gramps) : liste et fiche des lieux, création et modification (catalogue des communes, saisie libre, clic sur la carte), points regroupés ou carte de densité, filtres par type d'événement et par période, ancêtres, descendants ou parcours d'une personne, fonds OpenStreetMap, Plan IGN, état-major et Cassini, placement automatique des communes connues.
- [x] **Actions groupées** sur les recherches et les corrections : cases à cocher, statut, priorité ou suppression de plusieurs lignes d'un coup.
- [x] **Arbre compact** : toute la descendance d'un ancêtre d'un coup, âge au décès, lieux abrégés, mariages, lien de parenté de chacun avec la personne de référence.
- [x] **Sources et transcriptions** : saisie de la transcription à côté de l'image zoomable et déplaçable, signes de paléographie, filtres du catalogue (sans transcription, sans image, sans cote, non citées).
- [x] **Tableau de bord, suite** : tuiles à ajouter, retirer et ranger ; filtre par période ; origine des ancêtres par région ; écart d'âge entre conjoints.
- [x] **Couples apparentés, croisements et naissances multiples** : degrés, consanguinité, implexe, repères sur les fiches et dans les arbres, statistiques. Voir [saisie.md](saisie.md).

## Phase 3 : partage, hors ligne et IA

- [x] **Comptes éditeur et lecteur, liens de partage, masquage des personnes vivantes par le serveur** : écran Réglages → Comptes et partage, mots de passe provisoires, liens à durée choisie ; le lecteur est servi depuis une copie de la base sans les vivants ni le privé. Voir [sauvegarde-et-securite.md](sauvegarde-et-securite.md).
- [x] **Accès limité à une branche** : un compte ou un lien n'ouvre qu'un côté, des ancêtres ou des descendants, en lecture comme en modification ; l'IA d'un éditeur autorisé suit la même limite. Voir [saisie.md](saisie.md).
- [x] **Restauration d'une archive téléchargée depuis l'interface** (envoi, déchiffrement, vérification, puis « Restaurer ») ; **écran des jetons d'accès pour l'IA** (lecture seule, limités à l'arbre).
- [x] Synchronisation et application Windows hors ligne : copie complète de l'arbre et des images sur un portable, échange dans les deux sens, conflits champ par champ à rétablir. Voir [synchronisation.md](synchronisation.md) et [application-windows.md](application-windows.md).
- [x] **Serveur MCP pour travailler avec Claude** : publié par le serveur à `/api/mcp`, lecture de l'arbre, des sources et des recherches, propositions de modification acceptées ou refusées dans Suivi → Propositions de l'IA. Voir [ia-mcp.md](ia-mcp.md).
- [x] **Images d'actes rattachées par Claude** : dossier `import` sur le serveur, outil `list_import_files` et opération `attach_media`, acceptation de plusieurs propositions à la fois. Voir [ia-mcp.md](ia-mcp.md).
- [x] **Titres des sources plus sûrs** : une citation erronée ne change plus le titre d'une source citée par plusieurs événements sans rapport ; le Contrôle des données la signale, et Claude peut proposer de retirer la citation (`delete_citation`). Les actes en double sont signalés, et Claude peut proposer de supprimer celui qui est vide (`delete_source`), avec deux confirmations. Les propositions sont vérifiées dès leur envoi (champs inconnus refusés), et `attach_media` ne crée plus de seconde source pour un événement déjà sourcé. Les images d'actes sont renommées quand leur source change. Voir [saisie.md](saisie.md).
- [x] **Saisie plus rapide sur la fiche** : mode Modifier gardé d'une fiche à l'autre, date, lieu, prénom et nom modifiables d'un clic, boutons rapides pour les événements qui manquent, formulaire d'événement réduit à l'essentiel, Entrée et Échap partout, naissance saisie avec l'enfant et mariage avec le conjoint, citation depuis la ligne de l'événement avec des sources suggérées, cote et vue modifiables depuis la citation, images de l'acte montrées et ajoutées dans l'événement. Voir [saisie.md](saisie.md).
- [x] **Apple Pencil** : annotations sur l'image d'un acte (stylo sensible à la pression, surligneur, gomme ; l'image d'origine intacte), transcription depuis l'événement avec l'écriture manuscrite de l'iPad, carte au survol du stylet sur les noms. Voir [saisie.md](saisie.md).
- [x] **Glisser pour modifier ou supprimer** sur tablette et téléphone (événements, notes, citations), avec annulation de la suppression. Voir [saisie.md](saisie.md).
- [x] **Interface en anglais** : langue choisie par appareil (Réglages → Affichage, écran de connexion), dates et liens de parenté en anglais, dates tapées dans les deux langues.
- [x] **Registres matricules** : formulaire qui suit la fiche matricule, rangé dans deux notes (service militaire, description physique) ; Claude sait les lire. Voir [saisie.md](saisie.md#le-registre-matricule).
- [x] **Articles de presse** : journal, date du numéro, page, colonne, genre ; indices lus dans les liens Gallica et RetroNews ; personnes nommées reliées avec leur rôle ; articles sur la chronologie ; consignes de lecture pour Claude. Voir [saisie.md](saisie.md#les-articles-de-presse).
- [x] **Plusieurs arbres indépendants** sur le même serveur ou dans l'application Windows : personnes, images, comptes, partages, accès de l'IA et sauvegardes séparés. Voir [architecture.md](architecture.md), « Plusieurs arbres ».
- [x] **Récit de famille** : une partie de l'arbre racontée en phrases, avec sources, questions ouvertes et index, à imprimer. Voir [saisie.md](saisie.md).
- [x] **Image d'acte envoyée par l'IA** (`upload_import_file`), avec accord sur le coût. Voir [ia-mcp.md](ia-mcp.md).
- [x] **Saisie à partir de l'acte** : une seule page à côté de l'image, personnes ressemblantes proposées, liste à valider avant d'enregistrer, annulation en entier. Voir [saisie.md](saisie.md#saisir-un-acte-à-côté-de-son-image).
- [x] **Recensements par foyer** : une ligne par personne, comparaison avec le recensement précédent (arrivées, départs), liens de parenté à cocher, foyers entiers proposés par l'IA et relus à côté de l'image. Voir [saisie.md](saisie.md#saisir-un-recensement-par-foyer).
- [x] **Contexte historique** dans la chronologie, la frise et le récit, avec les faits d'histoire locale de l'utilisateur.
- [x] **Recherche dans le texte des actes** et **variantes des noms de famille**.
- [x] **Imprimer l'arbre** du A4 au A0 (éventail, ascendants, sablier), avec une découpe par branche pour remonter sans limite. Voir [saisie.md](saisie.md#imprimer-larbre).
- [x] **Récits enregistrés** : retouches gardées, plusieurs récits, passages à revoir quand l'arbre a changé. Voir [saisie.md](saisie.md#garder-un-récit-et-le-reprendre).
- [x] **Actes notariés et successions** détaillés : personnes, parts, biens et valeurs, à la main ou proposés par l'IA. Voir [saisie.md](saisie.md#les-actes-notariés-et-les-successions).
- [x] **Messages de la famille** : « Je sais quelque chose » depuis un lien de partage, gardé ou refusé par le propriétaire. Voir [sauvegarde-et-securite.md](sauvegarde-et-securite.md#partage-avec-la-famille).
- [x] **Journal des dépouillements et feuille de route** : ce qui a été cherché, où et pour quelles années ; les recherches regroupées par dépôt pour préparer une visite. Voir [saisie.md](saisie.md#la-feuille-de-route).
- [x] **Conclusions des cas difficiles et entourage** : preuves pour et contre, degré de certitude ; personnes qui reviennent dans les actes d'une famille. Voir [saisie.md](saisie.md#les-conclusions-des-cas-difficiles).
- [x] **Affichage complet de l'arbre** : tous les individus à la fois, et le chemin qui relie deux personnes. Voir [saisie.md](saisie.md#laffichage-complet).
- [x] **Ménage** : naissances et décès en double à réunir, et autres restes à nettoyer. Voir [saisie.md](saisie.md#le-ménage).
- [x] **Guide de l'IA** : consignes lues par sujet, au moment utile, pour dépenser moins de jetons. Voir [ia-mcp.md](ia-mcp.md).
- [x] **Journal des recherches de l'IA** : elle note ce qu'elle a cherché, et ne recommence que s'il y a du nouveau.
- [x] **Recensements, suite** : menu à part, foyers sur plusieurs pages, arbre du foyer, vérification à la chaîne, tuile et tableau par année sur l'accueil. Voir [saisie.md](saisie.md#vérifier-les-foyers-lus-par-lia).
- [x] **Visionneuse, suite** : passer d'une image à l'autre en glissant ou par les flèches, vignettes des pages.
- [x] **Récit enrichi et grandes inventions** : recensements, actes notariés, presse et témoins racontés ; inventions dans la chronologie.
- [x] **Mode clair ou sombre** au choix, par appareil.
- [x] **Espace disque et sauvegardes** : jauge et alertes, sauvegardes verrouillées, sauvegarde complète ou légère, rappel de téléchargement. Voir [sauvegarde-et-securite.md](sauvegarde-et-securite.md).
- [x] **Installation plus sûre et plus simple** : code d'installation, adresse https confirmée d'un clic. Voir [installation.md](installation.md).
- [x] **Documents d'une personne** : tous ses actes avec image, à la suite. Voir [saisie.md](saisie.md#voir-tous-les-documents-dune-personne).
- [x] **Images d'un lieu** : cadastre, carte ancienne, carte postale… Voir [saisie.md](saisie.md#les-images-dun-lieu).
- [x] **Corrections closes par l'IA** après vérification, sans toucher à la fiche, et annulables. Voir [ia-mcp.md](ia-mcp.md#les-recherches-et-corrections-que-claude-propose).
- [ ] Articles de presse en PDF (numéro entier) : ouvrir la bonne page et en tirer l'article.
