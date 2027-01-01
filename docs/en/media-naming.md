# Naming and filing of media

*[Version française](../nommage-des-medias.md)*

When you add a file (record image, PDF, newspaper article), Stemma84 **copies** it into its media folder and **renames** it after what it shows. The folder can thus be read without the application. The original file is not changed, and its former name is kept in the database. Folder names and record types are in French, whatever the language of the interface.

The rule is coded in `packages/core/src/media-naming.ts`; `apps/server/src/routes/media.ts` applies it to record images (from the source and the event matching its title) and names people's photos. The code and this page must stay in agreement.

For a record image, the elements come from the source: its repository, its call number, its view (the one given when adding the image, otherwise the one in the original file name, otherwise the source's), and the record type and people of the event matching the source's title (see "Source titles" in [data-entry.md](data-entry.md#source-titles)). What is missing is simply left out of the name (`AD_5E1234_naissance_DUPONT_Jean-Pierre.jpg` without a department or a view).

The **department of the folder** is that of the source's repository, otherwise the one named by a departmental repository ("Archives départementales du Gard"), otherwise that of the event's place (department, or postcode). The **record type** is that of the event cited; when the source's title says otherwise ("Death record" cited by a birth), the title wins. Code: `filingPlace` in `routes/media.ts`, `packages/core/src/departments.ts` and `source-title.ts`.

The name follows the source: when what it shows changes (title recomputed, person renamed, call number or view corrected), its images are renamed after the change is saved, and when the server starts (`renameSourceImages` in `apps/server/src/routes/media.ts`). Exception: as long as some images are filed the way they were before 0.27 (`naissances/AD30/`, `naissances/AD/`), starting the server moves nothing; the owner sees the list of moves in the Media screen, **Filing of the images**, and gives their agreement (`GET` then `POST /api/media/refile`). The original name stays in the database (`original_name`). When its source is cited by unrelated events, nothing says which people the image shows: it keeps its name and only changes folder if needed. It is left alone when its file also serves another image, or when the file is missing.

## Format

```
<folder>/<department>/<repository>_<call number>_<view>_<record type>_<SURNAME>_<Given names>.<extension>
```

| Element | Rule | Example |
|---|---|---|
| Repository | `AD` + department in 2 characters, `AM` + department, `AN`, `SHD` | `AD30`, `AD05`, `AD2A` |
| Call number | spaces removed, `/` replaced by `-` | `5 E 1234` → `5E1234` |
| View | 4 digits; a range keeps both ends | `71` → `0071`, `13-18` → `0013-0018` |
| Record type | `naissance` (birth), `bapteme` (baptism), `mariage` (marriage), `deces` (death), `inhumation` (burial), `matricule` (military register), `recensement` (census)… | |
| Person | SURNAME in capitals, then given names joined by hyphens | `DUPONT_Jean-Pierre` |
| Couple | the two surnames only | `DUPONT_MARTIN` |

The town does not appear: the department is enough to find the collection, the call number and the view to find the record.

## Folders

| Folder | Content |
|---|---|
| `naissances/` | births and baptisms (all baptism tags) |
| `mariages/` | marriages, banns, marriage contracts, divorces |
| `deces/` | deaths, burials and cremations |
| `militaire/` | military registers and records |
| `recensements/` | censuses |
| `notaires/` | notarial records, wills, estates |
| `presse/` | newspaper articles (no repository subfolder) |
| `portraits/` | photos of people, named `SURNAME_Given-names` (no repository subfolder) |
| `lieux/` | images of places (land registry map, old map, postcard…), named `Town_Kind_year_Title` |
| `autres/` | everything else |

Under each folder, a subfolder:

- the **department number** alone (`30`, `05`, `2A`), whether the record comes from departmental or municipal archives;
- for a foreign record, the **country** (`naissances/Autriche/`);
- `sans-departement` (no department) when neither the repository nor the place says where.

The file name keeps the repository's code (`AD30_…`).

An image of a place is filed by the place's department or country. Its file is named when added, with what is known then, and its name does not change afterwards.

## Examples (fictional)

```
naissances/30/AD30_5E1234_0071_naissance_DUPONT_Jean-Pierre.jpg
mariages/39/AD39_3E5678_0012_mariage_DUPONT_MARTIN.jpg
deces/05/AD05_2E1-9_0003_deces_LEFEVRE_Francoise-Helene.jpeg
militaire/13/AD13_1R456_0089_matricule_DUPONT_Jean.jpg
presse/1934-07-14_Le-Petit-Exemple_DUPONT.jpg
portraits/DUPONT_Jean-Pierre.jpg
lieux/30/Villeneuve-Exemple_Cadastre_1832_Section-B.jpg
```

## Attaching a folder already named

The Media screen can **read back** existing file names to attach them to their source (see [data-entry.md](data-entry.md#attaching-an-existing-folder)). Reading is tolerant: the department (`AD30`, `AM30`, `FRAD030`), a call number of at least 4 characters found in the name (ignoring spaces, punctuation and leading zeros: `6M_00193` for 6 M 193), the view (same rule as below), the record type (a French word in the file or folder name: naissance, bapteme, mariage, bans, contrat, divorce, deces, inhumation, sepulture, recensement, matricule, testament, succession…), then the SURNAME in capitals and the given names in lower case that follow it (hyphens in given names count as spaces). Names in the format above are all read back correctly.

## Choices

- **No accents in file names.** They cause trouble on some network shares, compression tools and synchronisation programs. The exact spelling stays in the database.
- **Names limited to 150 characters**, to stay well below the Windows limit.
- **The view of each image**: without a view given when adding it, it is read from the original file name (`AD30_5E1234_0071.jpg` → view 71). A named view wins ("3E 1234 - Lot 1 - Média 282" → view 282; also "vue 12", "image 45"); otherwise, it is the last number of 3 to 5 digits placed after the call number and before the record type (`FRAD012_EC_000123_4E012345_017_mariage` → 17, `ad071-5e-123-02-0014_naissance` → 14). A number following the series ("3E 1234", "02E_0123") is the call number, never the view. The view is read only if the name also carries a repository code (`AD30`, `FRAD030`) or a call number (`5E1234`). A camera or scanner number (`IMG_0042.jpg`, `scan_0012.jpg`) does not count. Images filed before this rule are renamed when the server starts so as to carry their view; a view that had been taken from the call number is corrected along the way, on the image and on its source (`repairViews`). When the source gives several views ("136-137") and has only one image, the name keeps both. Several files attached together from the import folder each keep the view in their name (`viewFromFileName` in `packages/core/src/media-file-clues.ts`).
- **Several images of one record** (front and back of the same view, for example): the first carries the name, the next ones the same name followed by `_2`, `_3`…, **in the order of the source's images**. When this order changes (images dragged, put back in name order, moved to another source), the files are renamed to follow it. Going through a temporary name lets two images swap names. The order itself follows the original names (`packages/core/src/media-order.ts`, see [data-entry.md](data-entry.md#the-order-of-images-and-their-place)).
- **Format**: a TIFF or a BMP is converted to JPEG when filed (`.jpg` extension), at full resolution; a multi-page TIFF gives one image per page, numbered `_2`, `_3`… like the other images of one record. JPEG, PNG, WebP and PDF are filed as they are (`apps/server/src/media/decode.ts`).
- **A page carrying several records** (a baptism and a burial on the same view) is copied once per record, each copy under its own name and in the folder of its record type: `naissances/…_0275_naissance_…` and `deces/…_0275_deces_…`. Renaming or removing one does not touch the other. Copies are recognised by their SHA-256 fingerprint; the same source refuses a file it already has (`already_attached`). Images filed before version 0.19, which shared a single file between two sources, keep that common file and its name.
