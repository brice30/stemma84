# Nommage et classement des médias

*[English version](en/media-naming.md)*

Quand on ajoute un fichier (image d'acte, PDF, article de presse), Stemma84 le **copie** dans son dossier de médias et le **renomme** d'après ce qu'il montre. Le dossier reste ainsi lisible sans l'application. Le fichier d'origine n'est pas modifié, et son ancien nom est conservé dans la base. Les noms des dossiers et les types d'actes sont en français, quelle que soit la langue de l'interface.

La règle est codée dans `packages/core/src/media-naming.ts` ; `apps/server/src/routes/media.ts` l'applique aux images des actes (d'après la source et l'événement qui correspond à son titre) et nomme les photos des personnes. Le code et cette page doivent rester d'accord.

Pour une image d'acte, les éléments viennent de la source : son dépôt, sa cote, sa vue (celle indiquée à l'ajout de l'image, sinon celle que porte le nom du fichier d'origine, sinon celle de la source), et le type d'acte et les personnes de l'événement qui correspond au titre de la source (voir [saisie.md](saisie.md#le-titre-des-sources), « Le titre des sources »). Ce qui manque est simplement omis du nom (`AD_5E1234_naissance_DUPONT_Jean-Pierre.jpg` sans département ni vue).

Le **département du dossier** est celui du dépôt de la source, sinon celui que porte le nom d'un dépôt départemental (« Archives départementales du Gard »), sinon celui du lieu de l'événement (département, ou code postal). Le **type d'acte** est celui de l'événement cité ; quand le titre de la source en dit un autre (« Acte de décès » cité par une naissance), c'est le titre qui l'emporte. Code : `filingPlace` dans `routes/media.ts`, `packages/core/src/departments.ts` et `source-title.ts`.

Le nom suit la source : quand ce qu'elle montre change (titre recalculé, personne renommée, cote ou vue corrigée), ses images sont renommées après l'enregistrement de la modification, et au démarrage du serveur (`renameSourceImages` dans `apps/server/src/routes/media.ts`). Exception : tant qu'il reste des images rangées à la façon d'avant la 0.27 (`naissances/AD30/`, `naissances/AD/`), le démarrage ne déplace rien ; le propriétaire voit la liste des déplacements dans l'écran Médias, **Rangement des images**, et donne son accord (`GET` puis `POST /api/media/refile`). Le nom d'origine reste dans la base (`original_name`). Quand sa source est citée par des événements sans rapport, rien ne dit quelles personnes l'image montre : elle garde son nom et change seulement de dossier s'il le faut. Elle n'est pas touchée quand son fichier sert aussi à une autre image, ou quand il manque.

## Format

```
<dossier>/<département>/<dépôt>_<cote>_<vue>_<type d'acte>_<NOM>_<Prénoms>.<extension>
```

| Élément | Règle | Exemple |
|---|---|---|
| Dépôt | `AD` + département sur 2 caractères, `AM` + département, `AN`, `SHD` | `AD30`, `AD05`, `AD2A` |
| Cote | espaces supprimés, `/` remplacé par `-` | `5 E 1234` → `5E1234` |
| Vue | sur 4 chiffres ; une plage garde ses deux bornes | `71` → `0071`, `13-18` → `0013-0018` |
| Type d'acte | `naissance`, `bapteme`, `mariage`, `deces`, `inhumation`, `matricule`, `recensement`… | |
| Personne | NOM en majuscules puis prénoms reliés par des tirets | `DUPONT_Jean-Pierre` |
| Couple | les deux noms seulement | `DUPONT_MARTIN` |

La commune n'apparaît pas : le département suffit à retrouver le fonds, la cote et la vue à retrouver l'acte.

## Dossiers

| Dossier | Contenu |
|---|---|
| `naissances/` | naissances et baptêmes (toutes les balises de baptême) |
| `mariages/` | mariages, publications, contrats de mariage, divorces |
| `deces/` | décès, inhumations et crémations |
| `militaire/` | registres matricules, fiches militaires |
| `recensements/` | recensements |
| `notaires/` | actes notariés, testaments, successions |
| `presse/` | articles de presse (sans sous-dossier de dépôt) |
| `portraits/` | photos des personnes, nommées `NOM_Prénoms` (sans sous-dossier de dépôt) |
| `lieux/` | images des lieux (cadastre, carte ancienne, carte postale…), nommées `Commune_Genre_année_Titre` |
| `autres/` | tout le reste |

Sous chaque dossier, un sous-dossier :

- le **numéro du département**, seul (`30`, `05`, `2A`), que l'acte vienne d'archives départementales ou communales ;
- pour un acte étranger, le **pays** (`naissances/Autriche/`) ;
- `sans-departement` quand ni le dépôt ni le lieu ne disent où.

Le nom du fichier garde le code du dépôt (`AD30_…`).

Une image de lieu est rangée selon le département ou le pays du lieu. Son fichier est nommé à l'ajout, avec ce qui est connu alors, et ne change plus de nom ensuite.

## Exemples (fictifs)

```
naissances/30/AD30_5E1234_0071_naissance_DUPONT_Jean-Pierre.jpg
mariages/39/AD39_3E5678_0012_mariage_DUPONT_MARTIN.jpg
deces/05/AD05_2E1-9_0003_deces_LEFEVRE_Francoise-Helene.jpeg
militaire/13/AD13_1R456_0089_matricule_DUPONT_Jean.jpg
presse/1934-07-14_Le-Petit-Exemple_DUPONT.jpg
portraits/DUPONT_Jean-Pierre.jpg
lieux/30/Villeneuve-Exemple_Cadastre_1832_Section-B.jpg
```

## Rattacher un dossier déjà nommé

L'écran Médias peut **relire** des noms de fichiers existants pour les rattacher à leur source (voir [saisie.md](saisie.md#rattacher-un-dossier-existant), « Rattacher un dossier existant »). La lecture est tolérante : le département (`AD30`, `AM30`, `FRAD030`), une cote d'au moins 4 caractères retrouvée dans le nom (sans compter les espaces, la ponctuation et les zéros de tête : `6M_00193` pour 6 M 193), la vue (même règle que ci-dessous), le type d'acte (mot du nom ou du dossier : naissance, bapteme, mariage, bans, contrat, divorce, deces, inhumation, sepulture, recensement, matricule, testament, succession…), puis le NOM en majuscules et les prénoms en minuscules qui le suivent (les traits d'union des prénoms valent des espaces). Les noms au format ci-dessus sont tous relus correctement.

## Choix

- **Pas d'accents dans les noms de fichiers.** Ils posent problème sur certains partages réseau, outils de compression et logiciels de synchronisation. L'orthographe exacte reste dans la base.
- **Noms limités à 150 caractères**, pour rester loin de la limite de Windows.
- **La vue de chaque image** : sans vue donnée à l'ajout, elle est lue dans le nom du fichier d'origine (`AD30_5E1234_0071.jpg` → vue 71). Une vue nommée l'emporte (« 3E 1234 - Lot 1 - Média 282 » → vue 282 ; aussi « vue 12 », « image 45 ») ; sinon, c'est le dernier nombre de 3 à 5 chiffres placé après la cote et avant le type d'acte (`FRAD012_EC_000123_4E012345_017_mariage` → 17, `ad071-5e-123-02-0014_naissance` → 14). Un nombre qui suit la série (« 3E 1234 », « 02E_0123 ») est la cote, jamais la vue. La vue n'est lue que si ce nom porte aussi un code de dépôt (`AD30`, `FRAD030`) ou une cote (`5E1234`). Un numéro d'appareil photo ou de scanner (`IMG_0042.jpg`, `scan_0012.jpg`) ne compte pas. Les images rangées avant cette règle sont renommées au démarrage du serveur pour porter leur vue ; une vue qui avait été prise dans la cote est corrigée au passage, sur l'image et sur sa source (`repairViews`). Quand la source indique plusieurs vues (« 136-137 ») et n'a qu'une image, le nom garde les deux. Plusieurs fichiers rattachés ensemble depuis le dossier d'import gardent chacun la vue de leur nom (`viewFromFileName` dans `packages/core/src/media-file-clues.ts`).
- **Plusieurs images d'un même acte** (recto et verso d'une même vue, par exemple) : la première porte le nom, les suivantes le même nom suivi de `_2`, `_3`…, **dans l'ordre des images de la source**. Quand cet ordre change (images glissées, remises dans l'ordre des noms, déplacées vers une autre source), les fichiers sont renommés pour le suivre. Le passage par un nom provisoire permet à deux images d'échanger leurs noms. L'ordre lui-même suit les noms d'origine (`packages/core/src/media-order.ts`, voir [saisie.md](saisie.md#lordre-des-images-et-leur-place), « L'ordre des images et leur place »).
- **Format** : un TIFF ou un BMP est converti en JPEG au moment d'être rangé (extension `.jpg`), en pleine résolution ; un TIFF de plusieurs pages donne une image par page, numérotées `_2`, `_3`… comme les autres images d'un même acte. Le JPEG, le PNG, le WebP et le PDF sont rangés tels quels (`apps/server/src/media/decode.ts`).
- **Une page qui porte plusieurs actes** (un baptême et une sépulture sur la même vue) est copiée une fois par acte, chaque copie à son nom et dans le dossier de son type d'acte : `naissances/…_0275_naissance_…` et `deces/…_0275_deces_…`. Renommer ou retirer l'une ne touche pas l'autre. Les copies se reconnaissent à leur empreinte SHA-256 ; une même source refuse un fichier qu'elle a déjà (`already_attached`). Les images rangées avant la version 0.19, qui partageaient un seul fichier entre deux sources, gardent ce fichier commun et son nom.
