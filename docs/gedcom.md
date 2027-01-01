# GEDCOM : ce que Stemma84 lit et écrit

*[English version](en/gedcom.md)*

Le GEDCOM est le format d'échange des logiciels de généalogie. Stemma84 lit et écrit deux versions :

| Version | Fichier | À choisir |
| --- | --- | --- |
| **5.5.1** (choix de départ) | `.ged`, ou `.zip` avec les images | pour Heredis, les sites en ligne, et dans le doute |
| **7.0** | `.ged`, ou `.gdz` avec les images | quand l'autre logiciel sait lire GEDCOM 7 |

Pour le mode d'emploi : [saisie.md](saisie.md#exporter-en-gedcom).

## Ce que GEDCOM 7 apporte

![Import et export](images/fr/gedcom.webp)

- **Un seul fichier avec les images.** Une archive `.gdz` (« GEDZIP ») contient `gedcom.ged` et les images citées. À l'import, chaque image est rangée dans sa source ou sur la fiche de la personne (portrait). Une image citée mais absente est comptée, et son nom gardé.
- **Témoins, parrain, marraine, déclarant, officiant** rattachés à l'événement. Quand la personne a sa fiche dans l'arbre, elle s'affiche dans l'événement déplié ; sinon son nom est écrit dans les notes de l'événement. Les fichiers 5.5.1 de Stemma84 les portent aussi (balise `_ASSO`).
- **Date telle qu'elle est écrite dans l'acte**, à côté de la date comprise par le logiciel : une ligne « Date dans l'acte : … » dans les détails de l'événement.
- **Identifiant stable** de chaque fiche (`UID`), gardé d'un logiciel à l'autre.
- **Des règles plus strictes** : toujours en UTF-8, listes de valeurs fixes, balises propres à un logiciel déclarées dans l'en-tête.

## Ce qui est simplifié ou seulement gardé

- Une note mise en forme en HTML devient du **texte simple**.
- « Cet événement n'a pas eu lieu » (`NO`), le **cadrage** d'une photo (`CROP`), les traductions (`TRAN`) et les identifiants extérieurs (`EXID`) ne s'affichent pas dans Stemma84. Ils sont gardés et réécrits à l'export.
- Les blocs d'un type inconnu, propres à un autre logiciel, sont signalés et ignorés.
- Les images JPEG, PNG et WebP servent de portrait ; les actes acceptent aussi PDF, TIFF et BMP. Les sons et les vidéos ne sont pas repris.
- À l'export, les **conclusions**, le détail des **actes notariés** et les **foyers de recensement** où une personne n'a pas de fiche deviennent des notes. À la relecture, ils restent des notes.
- La **preuve** négative ou inconnue d'une citation n'est pas écrite : elle revient « inconnue ».
- Ne sont **pas exportés** : les corrections, les recherches terminées, le journal des dépouillements, les faits d'histoire locale, les variantes des noms, les récits enregistrés et les annotations dessinées sur les images. Pour tout garder, faites une sauvegarde.

## Comment c'est fait

Un fichier 7.0 est d'abord ramené à la forme 5.5.1 (`packages/core/src/gedcom/v7-read.ts`), puis lu par le même import. À l'export, le même texte est converti en 7.0 (`v7-write.ts`) en suivant les tables officielles de la norme (`v7-schema.ts`). Les tests relisent les exemples officiels de FamilySearch (`tests/fixtures/gedcom7`) et vérifient notre export avec ces tables.

- Une balise de la norme écrite à un endroit qu'elle ne prévoit pas prend un soulignement (`_DATE` sous une source) et est déclarée dans l'en-tête avec l'adresse du terme d'origine.
- Une balise qui n'existe plus en 7.0 est gardée sous `_ORIG_…`.
- **Limites** : 50 Mo pour le GEDCOM, 30 Mo par image. L'archive elle-même n'a pas de limite ; les images sont rangées une à une.

## Balises propres

Les autres logiciels ignorent ces balises ; Stemma84 les relit.

### _STEMMA

Ce que GEDCOM ne prévoit pas : étiquettes de la fiche, fiche terminée, numéro Sosa ; type, vue, numéro d'acte, nature et classement d'une source, page, colonne et genre d'un article de presse ; marque d'une recherche à faire (`TASK`), pour la distinguer d'une note ; type d'un événement que GEDCOM n'a pas (service militaire, écrit comme un événement libre). En 7.0, les balises qu'il contient commencent aussi par un soulignement (`_KIND`).

### _LOC

Fiche d'un lieu qui a des images (cadastre, carte postale…) : son nom, son adresse complète et ses images. D'autres logiciels emploient cette extension de la norme. Le genre, la date, la provenance, le lieu-dit et la mention « privée » sont sous `_STEMMA`. À l'import, les images ne sont reprises que si elles viennent avec le fichier (archive `.zip` ou `.gdz`).

### _RECH

Notes de recherche (comme Heredis), et recherches à faire ou en cours, marquées `_STEMMA TASK`.

### _FNA

État des recherches sur un événement : `YES` à faire, `IN_PROGRESS` en cours, `NO` terminées (comme Heredis).

### _UST

Statut de l'union : `MARRIED` ou `COMMON_LAW` (comme Heredis).

### _FIL

Filiation que GEDCOM ne prévoit pas : inconnue ou légitimée (comme Heredis).

### _ETI

Étiquette libre d'une personne ou d'un événement (comme Heredis).

### _SUBMAP

Coordonnées GPS de la subdivision d'un lieu : hameau, rue, maison (comme Heredis).

### _QUAL

Qualité d'une citation (comme Heredis) ; contient `_EVID`.

### _EVID

Type de preuve : `D` directe, `I` indirecte.

### _CLS

Personne sans descendance (comme Heredis).

### _ULS

Personne sans union (comme Heredis).

### _PRIM

Image principale de la personne : son portrait.
