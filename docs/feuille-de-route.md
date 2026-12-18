# Feuille de route

## Phase 1 : fondations *(en cours)*

- [x] Dépôt, licence, règles de contribution
- [x] Modèle de données et schéma de la base
- [x] Règles de nommage des médias, avec tests
- [x] Serveur minimal (santé, base, migrations) et interface minimale
- [x] Image Docker, port réglable
- [x] GEDCOM de test fictif reproduisant un export Heredis
- [x] Catalogues de référence livrés à l'installation (communes, prénoms, pays, métiers)
- [ ] Publication sur GitHub

## Phase 2 : le cœur (modules indépendants, menés en parallèle)

À faire **en premier**, avant tout accès depuis Internet (voir [sauvegarde-et-securite.md](sauvegarde-et-securite.md)) :

- [x] **Sauvegardes** : quotidienne automatique, avant chaque opération risquée, à la demande, archive téléchargeable chiffrable, restauration, alerte en cas d'échec.
- [x] **Comptes et connexion** : compte propriétaire au premier lancement, mots de passe protégés, double authentification avec codes de secours, sessions, protection contre les essais de mots de passe, en-têtes de sécurité, journal d'activité.
- [x] **Préférences** de l'arbre (comme Heredis), contrôles de cohérence, définition de l'événement complet, exceptions de majuscules.

Puis :

- [x] **Import GEDCOM** : lecture 5.5.1 et des balises Heredis (état des recherches, preuve directe ou indirecte, recherches à faire, statut d'union), dates républicaines converties, lieux regroupés, rapport avant import, sauvegarde juste avant, balises inconnues conservées pour l'export.
- **Export GEDCOM**, détection des doublons.
- [x] **Liste des individus** avec recherche et jauge ; interface « clair et moderne ».
- [x] **Fiche individu** en lecture : identité, étiquettes, événements en frise avec lieux et sources, parents, frères et sœurs, unions et enfants (cliquables), notes, recherches à faire.
- [x] **Calendrier républicain** : dates affichées dans les deux calendriers pendant la période (1792-1805), convertisseur dans Outils, lecture des dates écrites en toutes lettres (« 13 frimaire an II »).
- [x] **Saisie** : nouvelle personne, identité et étiquettes, événements (personne et couple), notes, suppression d'une fiche. Dates tapées en français ou en républicain, lieux choisis dans l'arbre ou créés, majuscules automatiques. Chaque modification est versionnée et inscrite au journal de synchronisation. Voir [saisie.md](saisie.md).
- [x] **Liens familiaux** : ajouter un père, une mère, un frère ou une sœur, un conjoint, un enfant (nouvelle fiche ou personne de l'arbre), type d'union, filiation, retrait d'un lien. Refus des boucles (personne ne devient son propre ancêtre) et des doublons.
- [x] **Sources** : citer une source (nouvelle ou déjà dans l'arbre) sur un événement, une personne ou un couple, avec type de preuve, fiabilité et ce que dit la source ; titre proposé (« Acte de naissance - DUPONT Jean ») ; dépôts d'archives ; écran **Sources** avec recherche, fiche de la source, modification, suppression et liste de ce qui la cite.
- [x] **Fiche plus lisible** : lecture sur deux colonnes, mode Modifier, événements dépliables ; **pastille** des recherches et corrections en attente ; **index A à Z** dans la liste ; **photo** de chaque personne.
- [x] **Mises à jour plus sûres** : copie de la base avant chaque nouvelle version, arrêt propre du conteneur, numéro de version affiché dans l'application.
- [x] **Titres des sources standardisés** (« Acte de naissance - DUPONT Jean Pierre »), tenus à jour automatiquement, ancien titre conservé, titre libre possible.
- [x] **Images des actes** rattachées aux sources, rangées et nommées automatiquement (voir [nommage-des-medias.md](nommage-des-medias.md)), visionneuse avec la transcription à côté.
- [x] **Recherches et corrections** : tableaux triables et filtrables, statut modifiable dans le tableau, création automatique des recherches pour les actes non sourcés.
- [x] **Arbre navigable** en cartes : ancêtres sur 1 à 15 générations (cartes de plus en plus petites, tout à l'écran), ouverture et retour sur l'individu principal, affichage en **éventail** (lignées en couleur, numéro Sosa, 180° à 360°), frères et sœurs, conjoints et enfants, mariage sous chaque couple ; clic pour centrer, double-clic pour ouvrir la fiche ; glisser et zoomer à la souris comme au doigt ; cases « + » pour ajouter les parents inconnus.
- [x] **Tableau de bord** : tuiles de synthèse, naissances et décès par période, ascendants et actes sourcés par génération, âge à la première union, noms, prénoms, professions, communes, recherches par département, anniversaires et éphéméride ; choix de l'individu principal.
- **Médias** : ajout de fichiers, renommage, empreinte, rattachement automatique d'un dossier existant à partir des noms de fichiers.
- **Arbre compact** : tout l'arbre d'un coup, lien de parenté avec la personne de référence.
- **Sources et transcriptions** : saisie, visionneuse d'image à côté du texte.
- **Tableau de bord, suite** : tuiles à ajouter, retirer et ranger ; filtre par période ; origine des ancêtres par région ; écart d'âge entre conjoints.

## Phase 3 : partage, hors ligne et IA

- Comptes éditeur et lecteur, liens de partage, masquage des personnes vivantes par le serveur.
- Restauration d'une archive téléchargée depuis l'interface ; écran des jetons d'accès pour l'IA.
- Synchronisation et application Windows hors ligne.
- Serveur MCP pour travailler avec Claude.
- Interface en anglais.
