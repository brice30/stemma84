# Dictionnaires et catalogues

Stemma84 distingue deux choses.

## Les dictionnaires de l'arbre

Tout nom, prénom, profession, titre ou lieu saisi **entre dans le dictionnaire de l'arbre** et est proposé lors des saisies suivantes (table `dictionary_entries`, et `places` pour les lieux).

- Une correction faite dans un dictionnaire s'applique **partout** où l'élément est utilisé.
- **Variantes** : plusieurs orthographes d'un même nom (DUPONT, DUPOND) peuvent être rattachées à une forme principale. La recherche d'un nom trouve aussi ses variantes.
- **Remplacer par** : fusionne deux entrées (une faute de frappe, un doublon).
- **Non utilisés** : un filtre montre les entrées qui ne servent plus, pour les supprimer.
- **Majuscules** : la mise en forme est automatique (voir ci-dessous) ; une entrée peut garder l'orthographe tapée (« garder la casse ») pour les rares noms que les règles abîment.
- **Prénoms** : chaque prénom a un sexe par défaut, qui sert à remplir le sexe quand on crée une personne. Pour un prénom inconnu, c'est le sexe choisi la première fois.

## Les catalogues de référence, livrés à l'installation

Ils sont fournis tout faits, en lecture seule, dans un fichier séparé (`catalogues.db`, environ 10 Mo), pour proposer des valeurs dès la première saisie.

| Catalogue | Contenu | Source |
|---|---|---|
| Communes | les 34 875 communes actuelles, les arrondissements de Paris, Lyon et Marseille, et 7 413 **anciens noms et communes disparues** depuis 1943, chacune rattachée à la commune actuelle qui l'a absorbée | Code officiel géographique 2026, Insee |
| Algérie | les 819 communes de l'Algérie française (jusqu'en 1962) | Code officiel géographique 2026, Insee |
| Codes postaux et coordonnées | le code postal (« La Cluse (05250) ») et la position de chaque commune, pour la carte | Base officielle des codes postaux, La Poste |
| Pays | 468 pays et territoires depuis 1943, avec leurs dates | Code officiel géographique 2026, Insee |
| Prénoms | 49 162 prénoms donnés en France depuis 1900, avec le nombre de naissances par sexe | Fichier des prénoms, édition 2026, Insee |
| Professions | 178 métiers, dont les **métiers anciens** avec leur définition (brassier, ménager, travailleur de terre, magnanier, fileuse de soie…) | liste écrite pour le projet : [apps/server/catalogues/metiers.txt](../apps/server/catalogues/metiers.txt) |

**Sexe d'un prénom** : un prénom porté à 90 % ou plus par un sexe reçoit ce sexe par défaut (Jean, Marie). Les prénoms mixtes (Dominique, Camille) n'en ont pas : le dictionnaire de l'arbre retient alors le choix fait la première fois.

**Licences** : les fichiers de l'Insee et de La Poste sont sous **Licence Ouverte / Open Licence 2.0** (Etalab), qui permet la réutilisation et la redistribution, y compris commerciale, à condition de citer la source et sa date. Ces mentions sont reprises ici et dans la table `about` du fichier. La liste des métiers est sous la licence du projet (AGPL).

> Source : Insee, Code officiel géographique au 1er janvier 2026 ; Insee, Fichier des prénoms, édition 2026 ; La Poste, Base officielle des codes postaux, novembre 2026.

**Reconstruire les catalogues** : `npm run catalogues -w @stemma84/server` télécharge les fichiers (gardés dans `apps/server/catalogues/.cache`, hors du dépôt) puis construit `catalogues.db`. L'image Docker le fait toute seule. À refaire une fois par an, avec `--refresh`, après avoir mis à jour les adresses dans `apps/server/src/catalogues/build.ts`.

Ces catalogues ne contiennent que des données publiques de référence, aucune donnée sur des personnes.

## Règles de saisie

Quelle que soit la façon de taper (minuscules, majuscules), la fiche affiche une forme cohérente.

| Rubrique | Règle | Exemple tapé → affiché |
|---|---|---|
| Nom | tout en majuscules | `le fèvre` → `LE FÈVRE` |
| Prénoms | initiale en majuscule, y compris après un tiret ; séparés par des espaces ou des virgules | `jean-pierre marie` → `Jean-Pierre Marie` |
| Prénom usuel | entre guillemets, ou choisi dans la liste des prénoms de la personne | `jean "pierre"` → `Jean "Pierre"` |
| Surnom | affiché après les prénoms, précédé de « dit » ou « dite » | `Jean dit Lagrange` |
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
