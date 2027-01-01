# Dictionaries and catalogues

*[Version française](../catalogues.md)*

Stemma84 distinguishes two things.

## The tree's dictionaries

![Settings → Dictionaries](../images/en/dictionnaires.webp)

The surnames, given names, occupations and archive repositories entered make up the tree's dictionaries. **Settings → Dictionaries** (owner and editors) gathers them:

- **Surnames**: the ways of writing the same name (DUPONT, DUPOND). Surnames that look alike are suggested: **Same surname** or **Different surnames**. The **+** adds a variant, even one missing from the tree; the cross removes one. Search, duplicates, associates and record entry take them into account; no record is rewritten. Variants stay after a GEDCOM import and are not written to the export.
- **Given names**: each given name used, with the number of people who bear it (men and women apart) and its other spellings. **Replace everywhere** corrects a given name in every name where it appears ("Jean Batiste" → "Jean Baptiste"), without touching the other given names; the quotation marks of the usual name are kept. Towards a name already used, the two become one. A name the catalogue gives as female, borne by a man (or the reverse), is flagged: often it is the person's sex that is wrong.
- **Occupations**: each occupation used, in Occupation events and the record's occupation, with the definition of old trades (catalogue below); corrected everywhere in the same way.
- **Archive repositories**: each repository with its number of sources; you can edit it (name, type, department, website, email address), **merge** it with another (its sources move there, then it is deleted), or delete it when it has no source left. A repository created under a name already used (accents and capitals aside, same department) reuses the existing one: no duplicates.

Each correction goes through the same checks as an entry: it is versioned, recorded in **Follow-up → Change history** (from where it can be undone) and synchronised. Places have their own screen (**Places**). The default sex of a given name when creating a person is not done yet.

## Reference catalogues, supplied at installation

They come ready-made, read-only, in a separate file (`catalogues.db`, about 10 MB), to offer values from the very first entry.

| Catalogue | Content | Source |
|---|---|---|
| French towns | the 34,875 current communes, the districts of Paris, Lyon and Marseille, and 7,413 **former names and vanished communes** since 1943, each linked to the current commune that absorbed it | Code officiel géographique 2026, Insee |
| Postcodes and coordinates | the postcode ("La Cluse (05250)") and position of each commune, for the map | Base officielle des codes postaux, La Poste |
| Countries | 468 countries and territories since 1943, with their dates | Code officiel géographique 2026, Insee |
| Given names | 49,162 given names registered in France since 1900, with the number of births by sex | Fichier des prénoms, 2026 edition, Insee |
| Occupations | 178 trades, including **old trades** with their definition, in French (brassier, ménager, travailleur de terre, magnanier, fileuse de soie…) | list written for the project: [apps/server/catalogues/metiers.txt](../../apps/server/catalogues/metiers.txt) |

**Sex of a given name**: the catalogue gives a sex to a name borne 90% or more by that sex (Jean, Marie). Mixed names (Dominique, Camille) have none. In Settings → Dictionaries, this is used to flag a name borne by a person of the other sex.

**Licences**: the files of Insee and La Poste are under **Licence Ouverte / Open Licence 2.0** (Etalab), which allows reuse and redistribution, including commercial, provided the source and its date are cited. These mentions are repeated here and in the file's `about` table. The list of trades is under the project's licence (AGPL).

> Source: Insee, Code officiel géographique as of 1 January 2026; Insee, Fichier des prénoms, 2026 edition; La Poste, Base officielle des codes postaux, November 2026.

**Rebuilding the catalogues**: `npm run catalogues -w @stemma84/server` downloads the files (kept in `apps/server/catalogues/.cache`, outside the repository) then builds `catalogues.db`. The Docker image does it by itself. On GitHub, these files are downloaded once a month and kept: if a public site is down, the last copy is used instead. To be done again once a year, with `--refresh`, after updating the addresses in `apps/server/src/catalogues/build.ts`.

These catalogues contain only public reference data, nothing about individuals.

**Other countries** (Algeria included) are not supplied: the owner downloads those they want in **Settings → Countries** (towns, villages and hamlets from GeoNames, Creative Commons Attribution 4.0 licence, https://www.geonames.org). They go into `catalogues-pays.db`, in the data folder, with the same `communes` table (plus the country code and the population, to offer the largest towns first). See [data-entry.md](data-entry.md#countries-settings--countries).

## Entry rules

However you type (lower case, capitals), the record shows a consistent form.

| Field | Rule | Example typed → shown |
|---|---|---|
| Surname | all in capitals | `le fèvre` → `LE FÈVRE` |
| Given names | initial capital, including after a hyphen; separated by spaces or commas | `jean-pierre marie` → `Jean-Pierre Marie` |
| Usual given name | in quotation marks, or chosen from the person's given names | `jean "pierre"` → `Jean "Pierre"` |
| Nickname | kept as typed, with the person's identity (pencil next to the name); written in the GEDCOM export (`NICK`) | `Lagrange` → `Lagrange` |
| Place | a capital on each word, except small words (de, du, des, la, le, les, sur, sous, en, lès…); "l'" and "d'" handled | `l'isle sur la sorgue` → `L'Isle sur la Sorgue` |

## Entering a place

As in Heredis, the list offered while you type has two parts:

1. **The tree's towns** (already used);
2. **All the towns** (the catalogue).

Each line carries the full label: `La Cluse (05250) - Hautes-Alpes - Provence-Alpes-Côte d'Azur - FRANCE`. The search ignores accents and capitals; names that start with what you type come before those that merely contain it.

- The **subdivision of the place** (hamlet, district, street) is entered separately, in the event: the town stays unique in the dictionary.
- A **vanished commune** is offered with the current one that absorbed it, so as to keep the name as it stands in the record while knowing where to look today.
- A **foreign place** is entered with its country; the short label becomes "Town (Country)".
- In the tree and the lists, the short label "La Cluse (05)" replaces the full one.
