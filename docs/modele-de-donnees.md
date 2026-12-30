# Modèle de données

*[English version](en/data-model.md)*

Les types sont définis dans `packages/core/src/model.ts` et les tables dans `apps/server/src/db/migrations/`. Ce document explique l'organisation et ses raisons.

## Principe : tout part des sources

Un fait (une naissance, un mariage) n'est solide que s'il est prouvé. Le modèle sépare donc :

- **l'événement** : ce qu'on affirme (« Jean DUPONT est né le 12 mars 1825 à Villeneuve-Exemple ») ;
- **la source** : le document (l'acte n° 18 du registre 5 E 1234, vue 71) ;
- **la citation** : le lien entre les deux, avec son degré de fiabilité.

Un même acte de mariage peut ainsi prouver le mariage, les âges des époux et les noms de leurs parents.

## Les tables

| Table | Contenu |
|---|---|
| `persons`, `person_names` | les individus et leurs noms (naissance, usage, surnom « dit ») |
| `dictionary_entries` | dictionnaires de l'arbre : noms, prénoms (avec sexe par défaut), professions, titres ; variantes rattachées à une forme principale |
| `notes` | les notes d'une personne ou d'un couple, plusieurs par fiche : générale ou de recherche |
| `families`, `family_children` | les couples et leurs enfants, avec la nature du lien (naturel, adopté, légitimé…) |
| `multiple_births` | les naissances multiples confirmées, écartées ou indiquées à la main ; celles que les dates montrent sont calculées, pas enregistrées |
| `events` | naissances, baptêmes, mariages, décès, recensements, service militaire… rattachés à une personne ou à un couple ; avec l'âge écrit dans l'acte (`age`, ou `husband_age` et `wife_age` pour un couple), sous la forme de la balise GEDCOM AGE (`35y 3m`, `<1y`, `~40y` pour « environ ») ou tel qu'écrit s'il n'est pas compris |
| `event_participants` | témoins, parrain, marraine, déclarant, officiant d'un événement, avec leur signature (balise GEDCOM ASSO) |
| `places` | communes et paroisses : code postal, département, région, code INSEE, coordonnées, commune actuelle pour une commune disparue ; `keep_case` (respecter la saisie), `notes` et `notes_private` (migration 021), `merged_into_id` (variante d'un autre lieu : ancien nom, autre orthographe). Les subdivisions (adresse, hameau) ne sont pas une table : ce sont les `place_detail` des événements du lieu, avec `place_detail_latitude` et `place_detail_longitude` |
| `repositories` | dépôts : archives départementales, municipales, nationales, SHD, presse… |
| `sources` | les documents : type, dépôt, cote, vue, numéro d'acte, permalien, transcription, certitude de 0 à 3, nature (original, copie, relevé…), auteur, classement, privée |
| `citations` | ce que chaque source prouve, avec une fiabilité de 0 à 3 (comme la balise GEDCOM QUAY) et le type de preuve (directe ou indirecte) |
| `media`, `media_links` | les fichiers, leur empreinte, les annotations dessinées sur l'image d'un acte (JSON, le fichier restant intact), et les personnes ou événements qu'ils montrent |
| `conclusions` | les conclusions des cas difficiles : question, preuves pour et contre (JSON, avec leurs sources), conclusion, degré (migration 027) |
| `census_households` | les foyers recensés : source, date, adresse, note, et le même foyer au recensement précédent quand l'utilisateur l'a choisi (migration 028) |
| `census_lines` | les lignes d'un foyer telles qu'elles sont écrites : nom, âge ou année de naissance, métier, lien avec le chef ; `person_id` vide pour un nom sans fiche, `event_id` = l'événement `CENS` de la fiche. Le lien est un texte, jamais une filiation (migration 028) |
| `deeds` | le détail d'un acte notarié ou d'une succession, sur sa source : genre, notaire, enregistrement, clauses (migration 036) |
| `deed_people` | les personnes de l'acte : nom écrit, rôle, parenté écrite, part ; `person_id` vide pour un nom sans fiche |
| `deed_assets` | les biens de l'acte : sorte, description, lieu, valeur telle qu'écrite, qui l'apporte ou le reçoit |
| `search_log` | le journal des dépouillements : commune (en clair), types d'actes, années, résultat ; rattaché à aucune personne (migration 026) |
| `local_facts` | les faits d'histoire locale de l'utilisateur : titre, dates, commune (en clair), département, source ; les grands faits sont dans `packages/core/src/history.ts` (migration 033) |
| `surname_links` | les variantes des noms de famille : deux noms, et s'ils sont le même (`is_same` = 1) ou différents (0) ; de proche en proche, ils forment un groupe (migration 034) |
| `ai_searches` | le journal des recherches de l'IA : personne, ce qui était cherché, où, résultat ; écrit par l'IA, sans clé étrangère, jamais synchronisé (migration 039) |
| `contributions` | les messages de la famille (« Je sais quelque chose ») : accès d'origine, fiche, texte, nom, contact, décision ; sans clé étrangère, jamais synchronisée (migration 037, avec `users.can_contribute`) ; `created_id` : la note ou la recherche qui en vient (migration 038) |
| `stories` | les récits de famille enregistrés : titre, personne de départ (`person_id`, sans clé étrangère), réglages, texte et empreintes des fiches au moment du récit (JSON compressé) (migration 035) |
| `research_tasks` | les recherches à faire ; `repository_id` : le dépôt où chercher (migration 026) ; `is_private` : cachée aux lecteurs (migration 038) |
| `corrections` | les anomalies et erreurs à corriger |
| `change_log` | le journal des modifications, pour la synchronisation |
| `gedcom_extras` | les balises GEDCOM d'autres logiciels, conservées pour l'export |

## Fiche complète

Dans la liste des individus, une jauge de trois barres (naissance ou baptême, mariage, décès) montre l'avancement de chaque fiche : barre quasi nulle si rien n'est saisi, à mi-hauteur si l'événement est saisi, pleine s'il est saisi et sourcé.

Certaines fiches sont terminées sans que les trois barres soient pleines : un enfant mort quelques jours après sa naissance n'a pas de mariage à chercher. L'utilisateur peut alors marquer la fiche comme **complète** (`persons.is_complete`) ; la jauge est remplacée par une coche.

## Dates

Une date de généalogie n'est pas une date informatique : elle peut être approximative (« vers 1790 »), encadrée (« entre 1802 et 1805 ») ou républicaine (« 13 frimaire an II »). Chaque date est stockée **telle qu'écrite** (format GEDCOM) et accompagnée d'une **clé de tri** approximative (`1790-00-00`) qui ne sert qu'à trier et à repérer les incohérences.

## Recherches à faire

Les colonnes reprennent celles du tableur de suivi utilisé avant Stemma84 :

priorité, personne, événement, date attendue, commune, département, où chercher, registre, vue estimée, fiabilité du registre, repère, lien, éléments à comparer sur l'acte, origine de l'information, statut (à faire, en cours, trouvé, introuvable), cote trouvée, notes.

Génération et numéro Sosa ne sont pas stockés : ils sont calculés à partir de la personne.

Quand une recherche aboutit, la source créée y est rattachée (`result_source_id`). Une recherche peut viser un événement (`event_id`, depuis la version 0.25.0) : elle passe « trouvée » quand cet événement reçoit une source citée, et revient « à faire » si la source est retirée (`apps/server/src/research/auto.ts`).

## Corrections

Une correction décrit un problème (« date de décès différente entre deux actes »), la correction proposée, la référence qui l'appuie, la façon dont elle a été vérifiée (sur l'acte, dans le GEDCOM, dans la presse) et son état.

## Colonnes communes à toutes les tables

`id` (UUID), `created_at`, `updated_at`, `version` (horloge logique) et `deleted_at` (suppression par marquage). Voir [architecture.md](architecture.md), « Synchronisation ».
