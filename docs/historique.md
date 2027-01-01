# Historique des modifications

*[English version](en/history.md)*

Stemma84 garde la trace de chaque enregistrement fait dans l'arbre, depuis la version 0.22.0. On peut voir ce qui a changé, qui l'a fait, quand, et revenir en arrière.

## Où le trouver

- **Suivi → Historique des modifications** : tout l'arbre, du plus récent au plus ancien. Réservé au propriétaire et aux personnes qui peuvent modifier ; un lecteur ne le voit pas.
- **En bas de la fiche d'une personne** : seulement ce qui la concerne (sa fiche, ses noms, ses événements, ses notes, ses recherches, ses corrections, ses médias, ses conclusions, ses recensements, les actes notariés où elle figure).

## Ce que montre une modification

![L'historique des modifications](images/fr/historique.webp)

Chaque ligne est un enregistrement : la date et l'heure, le compte qui l'a fait, son origine et les fiches touchées. Les origines sont :

- **Saisie** : une modification faite à l'écran ;
- **Proposition de l'IA** : une proposition acceptée ;
- **IA** : des corrections closes ou remises à faire par l'IA, sans accord à attendre (depuis la version 0.59.0) ; l'auteur est le nom de son jeton ;
- **Annulation** : une modification défaite ;
- **Synchronisation** : un changement venu d'un portable relié.

Un clic sur la ligne montre le détail, fiche par fiche et champ par champ : la valeur d'avant et celle d'après. Une fiche créée, supprimée ou restaurée est signalée comme telle.

Les filtres en haut de l'écran choisissent une période et, s'il y a plusieurs comptes, celui qui a modifié. **Voir les plus anciennes** charge la suite.

## Annuler

**Annuler cette modification** remet les valeurs d'avant : une fiche créée est supprimée, une fiche supprimée revient, un champ changé reprend son ancienne valeur. L'annulation est elle-même enregistrée dans l'historique, et peut donc être annulée à son tour.

- Une ligne **IA** s'annule en entier : toutes les corrections du lot reprennent leur statut, leur note et leur vérification d'avant. Pour une seule, utilisez **Annuler** à côté de cette correction, dans l'écran Corrections.
- Annuler un foyer de recensement proposé par l'IA le remet parmi les propositions à vérifier.
- Un foyer de recensement supprimé revient avec toutes ses lignes. Si sa source a été supprimée depuis, annulez d'abord la suppression de la source.
- Annuler une fusion rend aussi l'individu principal et la personne de départ des accès limités à une branche.

Si une des fiches a été modifiée depuis, ou si quelque chose a été rattaché à une fiche que cette modification avait créée (un événement, un enfant…), Stemma84 le signale et ne fait rien. **Forcer l'annulation** remet quand même les anciennes valeurs, en écrasant ce qui a été fait ensuite sur ces champs : à réserver aux cas où l'on sait ce que l'on fait.

Certaines modifications ne s'annulent pas : celles venues d'une synchronisation avant la version 0.39.1, dont les valeurs d'avant n'étaient pas gardées, et celles faites avant la version 0.22.0. Un fichier effacé du disque ne revient pas non plus.

Un import GEDCOM ou une restauration n'apparaît pas dans l'historique. Un import qui remplace l'arbre vide l'historique : pour revenir en arrière, on restaure la sauvegarde faite juste avant.

## Pour les développeurs

- Table `revisions` (migration [017_revisions.sql](../apps/server/src/db/migrations/017_revisions.sql)) : une ligne par appel à `edit()`, avec son origine (`kind` : `edit`, `proposal`, `undo` ou `sync`), le compte, l'heure, et pour une annulation la modification annulée (`undoes`, `undone_by`). Une action de l'IA est un `edit` dont le résumé (`summary`) est `close_corrections` ou `reopen_corrections`. `moves` (migration 031) garde ce qu'une fusion change hors de l'arbre.
- Chaque ligne du journal `change_log` porte sa révision (`revision_id`) et les valeurs d'avant (`previous`).
- Routes : [routes/revisions.ts](../apps/server/src/routes/revisions.ts) (`GET /api/revisions`, `GET /api/revisions/users`, `GET /api/revisions/:id`, `POST /api/revisions/:id/undo`) ; pour une seule correction, `POST /api/corrections/:id/undo`.
