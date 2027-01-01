# Dictionnaires et catalogues

*[English version](en/catalogues.md)*

Stemma84 distingue deux choses.

## Les dictionnaires de l'arbre

![Réglages → Dictionnaires](images/fr/dictionnaires.webp)

Les noms de famille, les prénoms, les professions et les dépôts d'archives saisis forment les dictionnaires de l'arbre. **Réglages → Dictionnaires** (propriétaire et éditeurs) les rassemble :

- **Noms de famille** : les façons d'écrire un même nom (DUPONT, DUPOND). Les noms qui se ressemblent sont proposés : **Même nom** ou **Noms différents**. Le **+** ajoute une variante, même absente de l'arbre ; la croix en retire une. La recherche, les doublons, l'entourage et la saisie d'un acte en tiennent compte ; aucune fiche n'est réécrite. Les variantes restent après un import GEDCOM et ne sont pas écrites dans l'export.
- **Prénoms** : chaque prénom employé, avec le nombre de personnes qui le portent (dont hommes et femmes) et ses autres orthographes. **Remplacer partout** corrige un prénom dans tous les noms où il figure (« Jean Batiste » → « Jean Baptiste »), sans toucher aux autres prénoms ; les guillemets du prénom usuel sont gardés. Vers un prénom déjà employé, les deux n'en font plus qu'un. Un prénom que le catalogue donne féminin, porté par un homme (ou l'inverse), est signalé : c'est souvent le sexe de la personne qui est faux.
- **Professions** : chaque profession employée, dans les événements Profession et la profession de la fiche, avec la définition des métiers anciens (catalogue ci-dessous) ; corrigée partout de la même façon.
- **Dépôts d'archives** : chaque dépôt avec son nombre de sources ; on le modifie (nom, type, département, site internet, adresse électronique), on le **fusionne** avec un autre (ses sources y passent, puis il est supprimé), on le supprime quand il n'a plus de source. Un dépôt créé sous un nom déjà employé (accents et majuscules mis à part, même département) reprend le dépôt existant : pas de doublon.

Chaque correction passe par les mêmes contrôles qu'une saisie : elle est versionnée, inscrite à **Suivi → Historique des modifications** (d'où elle se défait) et synchronisée. Les lieux ont leur propre écran (**Lieux**). Le sexe par défaut d'un prénom à la création d'une personne n'est pas encore fait.

## Les catalogues de référence, livrés à l'installation

Ils sont fournis tout faits, en lecture seule, dans un fichier séparé (`catalogues.db`, environ 10 Mo), pour proposer des valeurs dès la première saisie.

| Catalogue | Contenu | Source |
|---|---|---|
| Communes | les 34 875 communes actuelles, les arrondissements de Paris, Lyon et Marseille, et 7 413 **anciens noms et communes disparues** depuis 1943, chacune rattachée à la commune actuelle qui l'a absorbée | Code officiel géographique 2026, Insee |
| Codes postaux et coordonnées | le code postal (« La Cluse (05250) ») et la position de chaque commune, pour la carte | Base officielle des codes postaux, La Poste |
| Pays | 468 pays et territoires depuis 1943, avec leurs dates | Code officiel géographique 2026, Insee |
| Prénoms | 49 162 prénoms donnés en France depuis 1900, avec le nombre de naissances par sexe | Fichier des prénoms, édition 2026, Insee |
| Professions | 178 métiers, dont les **métiers anciens** avec leur définition (brassier, ménager, travailleur de terre, magnanier, fileuse de soie…) | liste écrite pour le projet : [apps/server/catalogues/metiers.txt](../apps/server/catalogues/metiers.txt) |

**Sexe d'un prénom** : le catalogue donne un sexe à un prénom porté à 90 % ou plus par ce sexe (Jean, Marie). Les prénoms mixtes (Dominique, Camille) n'en ont pas. Cette indication sert, dans Réglages → Dictionnaires, à signaler un prénom porté par une personne de l'autre sexe.

**Licences** : les fichiers de l'Insee et de La Poste sont sous **Licence Ouverte / Open Licence 2.0** (Etalab), qui permet la réutilisation et la redistribution, y compris commerciale, à condition de citer la source et sa date. Ces mentions sont reprises ici et dans la table `about` du fichier. La liste des métiers est sous la licence du projet (AGPL).

> Source : Insee, Code officiel géographique au 1er janvier 2026 ; Insee, Fichier des prénoms, édition 2026 ; La Poste, Base officielle des codes postaux, novembre 2026.

**Reconstruire les catalogues** : `npm run catalogues -w @stemma84/server` télécharge les fichiers (gardés dans `apps/server/catalogues/.cache`, hors du dépôt) puis construit `catalogues.db`. L'image Docker le fait toute seule. Sur GitHub, ces fichiers sont téléchargés une fois par mois et gardés : si un site public est en panne, la dernière copie sert à la place. À refaire une fois par an, avec `--refresh`, après avoir mis à jour les adresses dans `apps/server/src/catalogues/build.ts`.

Ces catalogues ne contiennent que des données publiques de référence, aucune donnée sur des personnes.

**Les autres pays** (Algérie comprise) ne sont pas livrés : le propriétaire télécharge ceux qu'il veut dans **Réglages → Pays** (villes, villages et hameaux de GeoNames, licence Creative Commons Attribution 4.0, https://www.geonames.org). Ils vont dans `catalogues-pays.db`, dans le dossier des données, avec la même table `communes` (plus le code du pays et la population, pour proposer d'abord les plus grandes villes). Voir [saisie.md](saisie.md#les-pays-réglages--pays).

## Règles de saisie

Quelle que soit la façon de taper (minuscules, majuscules), la fiche affiche une forme cohérente.

| Rubrique | Règle | Exemple tapé → affiché |
|---|---|---|
| Nom | tout en majuscules | `le fèvre` → `LE FÈVRE` |
| Prénoms | initiale en majuscule, y compris après un tiret ; séparés par des espaces ou des virgules | `jean-pierre marie` → `Jean-Pierre Marie` |
| Prénom usuel | entre guillemets, ou choisi dans la liste des prénoms de la personne | `jean "pierre"` → `Jean "Pierre"` |
| Surnom | gardé tel que tapé, avec l'identité de la personne (crayon à côté du nom) ; écrit dans l'export GEDCOM (`NICK`) | `Lagrange` → `Lagrange` |
| Lieu | majuscule à chaque mot, sauf les petits mots (de, du, des, la, le, les, sur, sous, en, lès…) ; « l' » et « d' » gérés | `l'isle sur la sorgue` → `L'Isle sur la Sorgue` |

## Saisie d'un lieu

Comme dans Heredis, la liste proposée pendant la frappe a deux parties :

1. **Les communes de l'arbre** (déjà utilisées) ;
2. **Toutes les communes** (le catalogue).

Chaque ligne porte l'étiquette complète : `La Cluse (05250) - Hautes-Alpes - Provence-Alpes-Côte d'Azur - FRANCE`. La recherche ignore les accents et les majuscules ; les noms qui commencent par ce qu'on tape passent avant ceux qui le contiennent seulement.

- La **subdivision du lieu** (hameau, quartier, rue) se saisit à part, dans l'événement : la commune reste unique dans le dictionnaire.
- Une **commune disparue** est proposée avec la commune actuelle qui l'a absorbée, pour garder le nom tel qu'il figure dans l'acte tout en sachant où chercher aujourd'hui.
- Un **lieu étranger** se saisit avec son pays ; l'étiquette courte devient « Commune (Pays) ».
- Dans l'arbre et les listes, l'étiquette courte « La Cluse (05) » remplace la chaîne complète.
