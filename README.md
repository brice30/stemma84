# Stemma84

> *stemma* : en latin, l'arbre généalogique.

Logiciel de généalogie libre, auto-hébergé, pensé pour le travail sur les sources : chaque acte est sourcé, transcrit, rattaché à ses images, et les recherches restant à faire sont suivies comme dans un tableur.

*English: free, self-hosted genealogy software focused on sources, transcriptions and research tracking. See [README.en.md](README.en.md).*

> **État du projet : utilisable, en développement actif (versions 0.x).** Saisie, sources et images, arbre, recherches, partage, sauvegardes, IA et application Windows sont en place. Des changements arrivent à chaque version : gardez les sauvegardes automatiques activées. Ce qui change : [docs/notes-de-version.md](docs/notes-de-version.md).

## Ce que fait Stemma84

- **Import et export GEDCOM** 5.5.1 et 7.0 ([détail](docs/gedcom.md)), en conservant les balises propres à Heredis et aux autres logiciels ; à l'export, on choisit ce que contient le fichier, images comprises (archive ZIP, ou `.gdz` en 7.0) ; les images d'une archive sont reprises à l'import.
- **Fiche individu** avec un bandeau qui montre d'un coup d'œil si naissance ou baptême, mariage et décès sont saisis et sourcés, et qui se met à jour immédiatement.
- **Fusion de doublons** : deux fiches de la même personne mises face à face ; on choisit détail par détail ce qu'on garde, avec deux confirmations, et la fusion s'annule depuis l'historique.
- **Arbre navigable** : ancêtres, descendants, sablier, arbre compact, affichage complet de tous les individus, lien de parenté nommé ; un clic centre l'arbre sur la personne, un double-clic ouvre sa fiche. En **mode édition**, on complète l'arbre depuis le graphique (parents, conjoint, enfants, nouveaux ou déjà saisis).
- **Couples apparentés et jumeaux** : ancêtres communs des conjoints, degrés civil et canonique, consanguinité, taux d'implexe, croisements entre les branches paternelle et maternelle, naissances multiples ; repérés sur les fiches et dans les arbres, avec leurs statistiques.
- **Chronologie** : tous les événements datés sur une frise que l'on zoome et fait glisser, filtrée sur une personne, ses ancêtres, ses descendants ou un lieu.
- **Historique des modifications** : qui a changé quoi et quand, champ par champ, avec annulation (pour tout l'arbre ou pour une personne).
- **Dictionnaires** : prénoms, professions et dépôts d'archives de l'arbre, corrigés partout d'un coup dans les réglages ; dépôts fusionnés sans doublon.
- **Articles de presse** : journal, date du numéro, page, colonne et genre d'article, lus dans les liens Gallica et RetroNews ; les personnes nommées sont reliées à l'article avec leur rôle, et l'article paraît sur leur chronologie ; Claude sait les lire et proposer ce qu'ils apprennent.
- **Registres matricules** : un formulaire qui suit la fiche matricule, rangée dans deux notes (service militaire, description physique) ; Claude sait les lire et les proposer.
- **Saisie rapide** sur la fiche, âge écrit dans l'acte et naissance estimée, notes mises en forme, calendrier républicain.
- **Lieux et carte** : index des lieux à la façon d'Heredis (fusion, variantes, subdivisions), catalogue des communes et pays à télécharger, recherche sur OpenStreetMap et à l'IGN, parcours d'une personne, fonds IGN, état-major et Cassini.
- **Sources de toute nature** (état civil, registres paroissiaux, militaire, notarial, recensements, presse…) avec cote, vue, permalien, médias et transcription. La cote et la vue sont proposées d'après le permalien ; les images d'un acte se rangent dans l'ordre et se déplacent d'un glisser.
- **Personnes nommées dans un acte** (témoins, parrains, déclarants…) reliées à leur fiche, avec des propositions tirées de la transcription.
- **Médias renommés et classés automatiquement** d'après ce qu'ils montrent (voir [docs/nommage-des-medias.md](docs/nommage-des-medias.md)), par type d'acte et département ; médiathèque filtrée par type d'acte ; écran **Ménage** pour les sources et les images qui ne servent à rien.
- **Tableau de bord** et statistiques, **contrôles de cohérence** réglables.
- **Saisie à partir de l'acte** : une seule page à côté de l'image, doublons évités, liste à valider avant d'enregistrer, annulation en entier.
- **Recensements par foyer** : une ligne par personne, arrivées et départs depuis le recensement précédent, aucun lien de parenté sans votre accord.
- **Conclusions des cas difficiles** (preuves pour et contre, degré de certitude, reprises par le récit) et **entourage** : témoins qui reviennent et voisins, comme pistes.
- **Journal des dépouillements** et **feuille de route** : ce qui a déjà été lu aux archives, et les recherches à faire rangées par dépôt, commune et registre, à imprimer ou à emporter sur la tablette.
- **Recherches à faire** et **corrections**, en liste triable comme un tableur ou en tableau par statut (glisser une carte change son statut), avec actions groupées, nombre par statut et suppression des terminées, annulable.
- **Serveur MCP** pour travailler avec une IA (Claude) sur l'arbre : lire une fiche, proposer une transcription, créer une recherche, ranger les images d'un acte. Claude lit aussi les images des actes pour les transcrire. Toute modification proposée est validée par l'utilisateur, avec un aperçu avant / après (voir [docs/ia-mcp.md](docs/ia-mcp.md)).
- **Bien utiliser l'IA** : « bonjour stemma84 » donne un guide pour trouver plus en dépensant moins de jetons (discussions, modèles, demandes à copier, par où commencer).
- **Récit de famille** : une partie de l'arbre racontée en phrases, avec ses sources, ses photos et ses index, à imprimer ou à enregistrer en PDF.
- **Plusieurs arbres** sur le même serveur ou le même PC, complètement séparés : personnes, images, comptes, partages et sauvegardes.
- **Accès limité à une branche** : un proche complète ou consulte sa partie de l'arbre, le reste lui est invisible et interdit.
- **Partage en lecture seule** avec la famille : vous choisissez si les personnes vivantes et ce qui est privé sont montrés (masqués au départ).
- **Sauvegardes** automatiques chaque jour et avant chaque opération risquée, sauvegarde à la demande et restauration.
- **Accès sécurisé** : comptes, double authentification, partage révocable.
- **Application Windows** : installable et utilisable sur un PC sans Internet, seule (sans serveur) ou reliée au vôtre, avec une copie qui prend le relais sans connexion.
- **Interface en français et en anglais**, aide intégrée sur chaque écran.

## Installation

Voir [docs/installation.md](docs/installation.md) : Docker (Synology, Proxmox, serveur loué), ou en local pour le développement.

## Documentation

Pour l'utilisation au quotidien, le [**wiki**](https://github.com/brice30/stemma84/wiki) : premiers pas, une page par écran, questions fréquentes. Les documents ci-dessous sont plus détaillés. La plupart existent aussi [en anglais](README.en.md#documentation).

| Document | Contenu |
|---|---|
| [docs/architecture.md](docs/architecture.md) | Les composants et comment ils communiquent, la synchronisation hors ligne |
| [docs/synchronisation.md](docs/synchronisation.md) | Relier un portable, échange des modifications, conflits |
| [docs/application-windows.md](docs/application-windows.md) | Installer et utiliser l'application Windows (travail hors ligne) |
| [docs/modele-de-donnees.md](docs/modele-de-donnees.md) | Les données manipulées et pourquoi elles sont organisées ainsi |
| [docs/catalogues.md](docs/catalogues.md) | Règles de saisie, dictionnaires, catalogues livrés à l'installation |
| [docs/interface.md](docs/interface.md) | Organisation des écrans, liste des individus, vue arbre |
| [docs/saisie.md](docs/saisie.md) | Saisir les personnes, les événements, les sources et leurs images, suivre les recherches |
| [docs/historique.md](docs/historique.md) | Historique des modifications : qui a changé quoi, annuler |
| [docs/ia-mcp.md](docs/ia-mcp.md) | Travailler avec Claude : brancher l'IA, ce qu'elle lit, ses propositions |
| [docs/nommage-des-medias.md](docs/nommage-des-medias.md) | Règles de renommage et de classement des fichiers |
| [docs/preferences.md](docs/preferences.md) | Préférences de l'arbre, contrôles de cohérence, événement complet |
| [docs/sauvegarde-et-securite.md](docs/sauvegarde-et-securite.md) | Sauvegardes automatiques et à la demande, comptes, partage, protection du serveur |
| [docs/installation.md](docs/installation.md) | Installer et configurer le serveur |
| [docs/notes-de-version.md](docs/notes-de-version.md) | Ce qui change à chaque version |
| [docs/feuille-de-route.md](docs/feuille-de-route.md) | Ce qui est fait, ce qui vient ensuite |
| [docs/decisions/](docs/decisions/) | Les choix techniques importants et leurs raisons |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Règles pour contribuer, données personnelles comprises |

## Un projet de passionné

Stemma84 est développé par un généalogiste amateur, **par passion**, sur son temps libre, avec l'aide de **Claude**, l'assistant d'IA d'Anthropic. L'auteur n'est pas développeur de métier : il définit le logiciel, en vérifie chaque écran et chaque règle, et Claude écrit le code. C'est pour cette raison que le code est très commenté et la documentation détaillée, afin que n'importe quel développeur puisse le reprendre.

## Participer et soutenir le projet

**Vos retours sont les bienvenus** : signalements de bug, idées d'amélioration, demandes de fonctionnalités. Ouvrez une *issue* sur le dépôt, en décrivant ce que vous attendiez et ce qui s'est passé. Merci de ne joindre **aucune donnée personnelle réelle** (noms, actes, GEDCOM de votre arbre) : un exemple inventé suffit.

**Soutenir le projet** : Stemma84 est gratuit et le restera. Si vous voulez aider, les dons servent à payer l'abonnement à Claude qui permet de le faire avancer.
<!-- L'installateur Windows et l'écran « À propos » mènent à ce titre : ne pas le renommer sans changer desktop/installer.nsh, desktop/main.cjs et apps/web/src/links.ts. -->
<!-- TODO avant publication : ajouter le lien de don (GitHub Sponsors, Liberapay, Ko-fi...). -->

## Données de référence

Les catalogues de communes, pays et prénoms proviennent de l'Insee et de La Poste (Licence Ouverte 2.0) : voir [docs/catalogues.md](docs/catalogues.md).

## Licence

[GNU AGPL v3 ou ultérieure](LICENSE). Vous pouvez utiliser, modifier et redistribuer Stemma84 ; si vous mettez une version modifiée à disposition d'autres personnes, y compris par un serveur web, vous devez publier vos modifications sous la même licence.

Copyright (C) 2026 les contributeurs de Stemma84. SPDX-License-Identifier: `AGPL-3.0-or-later`. Le fichier [LICENSE](LICENSE) contient le texte officiel de la licence, tel que publié par la Free Software Foundation.
