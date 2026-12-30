# Historique des modifications

*[English version](en/history.md)*

Stemma84 garde la trace de chaque enregistrement fait dans l'arbre, depuis la version 0.22.0. On peut voir ce qui a changé, qui l'a fait, quand, et revenir en arrière.

## Où le trouver

- **Suivi → Historique des modifications** : tout l'arbre, du plus récent au plus ancien. Réservé au propriétaire et aux personnes qui peuvent modifier ; un lecteur ne le voit pas.
- **En bas de la fiche d'une personne** : seulement ce qui la concerne (sa fiche, ses noms, ses événements, ses notes, ses recherches, ses corrections, ses médias).

## Ce que montre une modification

![L'historique des modifications](images/fr/historique.webp)

Chaque ligne est un enregistrement : la date et l'heure, le compte qui l'a fait, son origine et les fiches touchées. Les origines sont :

- **Saisie** : une modification faite à l'écran ;
- **Proposition de l'IA** : une proposition acceptée ;
- **Annulation** : une modification défaite ;
- **Synchronisation** : un changement venu d'un portable relié.

Un clic sur la ligne montre le détail, fiche par fiche et champ par champ : la valeur d'avant et celle d'après. Une fiche créée, supprimée ou restaurée est signalée comme telle.

Les filtres en haut de l'écran choisissent une période et le compte qui a modifié. **Voir les plus anciennes** charge la suite.

## Annuler

**Annuler cette modification** remet les valeurs d'avant : une fiche créée est supprimée, une fiche supprimée revient, un champ changé reprend son ancienne valeur. L'annulation est elle-même enregistrée dans l'historique, et peut donc être annulée à son tour.

Si une des fiches a été modifiée depuis, ou si quelque chose a été rattaché à une fiche que cette modification avait créée (un événement, un enfant…), Stemma84 le signale et ne fait rien. **Forcer l'annulation** remet quand même les anciennes valeurs, en écrasant ce qui a été fait ensuite sur ces champs : à réserver aux cas où l'on sait ce que l'on fait.

Certaines modifications ne s'annulent pas : celles venues d'une synchronisation, dont la valeur d'avant n'est pas connue du serveur, et celles faites avant la version 0.22.0.

## Pour les développeurs

- Table `revisions` (migration [017_revisions.sql](../apps/server/src/db/migrations/017_revisions.sql)) : une ligne par appel à `edit()`, avec son origine (`kind`), le compte, l'heure, et pour une annulation la modification annulée (`undoes`, `undone_by`).
- Chaque ligne du journal `change_log` porte sa révision (`revision_id`) et les valeurs d'avant (`previous`).
- Routes : [routes/revisions.ts](../apps/server/src/routes/revisions.ts) (`GET /api/revisions`, `GET /api/revisions/:id`, `POST /api/revisions/:id/undo`).
