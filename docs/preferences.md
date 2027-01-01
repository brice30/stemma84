# Préférences de l'arbre

*[English version](en/preferences.md)*

Reprises des préférences de Heredis. Elles sont enregistrées **avec l'arbre**, sur le serveur : le PC, le portable et l'iPad se comportent de la même façon. Seul le propriétaire les modifie. Code : [packages/core/src/preferences.ts](../packages/core/src/preferences.ts), qui donne aussi les valeurs par défaut.

Les préférences sont lues et enregistrées par le serveur (`GET` / `PUT /api/preferences`). Il n'y a pas encore d'écran général pour les changer ; les règles de confidentialité se règlent dans **Réglages → Comptes et partage**.

Certaines préférences sont enregistrées mais n'ont **pas encore d'effet** : elles sont marquées d'un astérisque (*) ci-dessous.

## Générales

| Préférence | Choix | Défaut |
|---|---|---|
| Recherche par nom * | commence par / contient | commence par |
| Saisie automatique (propositions pendant la frappe) * | oui / non | oui |
| Personne affichée à l'ouverture * | personne racine (de cujus) / dernière personne affichée | dernière personne |
| Individu principal (personne racine, Sosa 1) | une personne de l'arbre, choisie depuis l'accueil | aucun |

Stemma84 s'ouvre toujours sur l'accueil.

L'**enregistrement automatique** de Heredis n'a pas d'équivalent : chaque modification est enregistrée aussitôt sur le serveur, et les sauvegardes sont quotidiennes (voir [sauvegarde-et-securite.md](sauvegarde-et-securite.md)).

## Pays

- Unités de mesure * : métrique ou US.
- **Pays proposés à la saisie des lieux** * : par défaut France, Belgique, Espagne, Italie, Monaco et Suisse. Les communes françaises viennent du catalogue de l'Insee ; celles des autres pays se téléchargent dans **Réglages → Pays**.

## Saisie

| Préférence | Choix | Défaut |
|---|---|---|
| Ordre des dates tapées en chiffres | jour mois année / mois jour année | jour mois année |
| Événement créé par défaut pour la naissance * | naissance / baptême | naissance |
| … pour le décès * | décès / inhumation | décès |
| … pour l'union * | mariage / publication des bans / contrat / autre union | mariage |
| Police et taille des notes * | | police du système, 11 |
| Preuve par défaut d'une citation | directe / indirecte / négative / inconnue | directe |
| Signature par défaut | oui / non / ? | ? |
| État des recherches par défaut d'un événement (sauf les professions) | aucune / à faire / en cours / terminées | en cours |

La **preuve négative** sert à noter qu'une source a été consultée sans rien trouver (pas d'acte dans le registre) : c'est une information précieuse, qui évite de chercher deux fois au même endroit.

## Affichage

![Réglages → Affichage](images/fr/affichage.webp)

- Mode clair ou sombre : automatique (celui de l'appareil), toujours clair ou toujours sombre. Retenu sur l'appareil, comme la langue, les sigles de l'arbre, les repères de parenté et ceux de la liste des sources.
- Nom * : en majuscules, initiale en majuscule ou tel que tapé ; ordre « NOM Prénoms » ou « Prénoms NOM ».
- Lieux * : la casse de chaque niveau (commune, code, département, région, pays).
- Numérotation * : Sosa, d'Aboville, aucune.

### Quand un événement est-il « complet » ?

C'est ce qui remplit entièrement la barre de la jauge dans la liste des individus. Chaque critère peut être retenu ou non :

| Critère | Défaut |
|---|---|
| La date n'est ni manquante, ni approximative (« vers », « avant »), ni incomplète (année seule) | oui |
| Le lieu est indiqué | oui |
| Une source est rattachée (une preuve négative ne compte pas) | oui |
| … et sa preuve est directe | non |
| L'état des recherches n'est ni « à faire » ni « en cours » | oui |

Barre quasi vide : pas d'événement. Mi-hauteur : événement saisi mais pas complet. Pleine : complet. La coche **Fiche terminée** reste manuelle.

## Cohérence

Seuils des contrôles de cohérence :

| Contrôle | Hommes | Femmes |
|---|---|---|
| Âge minimum à la naissance d'un enfant | 15 | 13 |
| Âge maximum à la naissance d'un enfant | 70 | 50 |
| Âge maximum au décès | 100 | 100 |
| Âge minimum au mariage | 15 | 12 |
| Âge maximum au mariage | 70 | 60 |

Et : 240 jours au moins entre deux naissances d'une même mère (sauf jumeaux, 1 jour), 30 ans au plus d'écart entre époux.

Les contrôles signalent aussi un décès avant la naissance, un mariage avant la naissance ou après le décès, un enfant né après le décès de sa mère ou plus de 300 jours après celui de son père.

**Pas de fausse alerte sur les dates incertaines** : « vers 1790 » est compris comme « entre 1785 et 1795 », et une alerte n'est levée que si le problème existe quelle que soit la date exacte dans cet intervalle. Les naissances trop rapprochées ne sont vérifiées que sur des dates exactes. Code : [packages/core/src/consistency.ts](../packages/core/src/consistency.ts).

## Confidentialité

Ces règles décident qui est tenu pour vivant, donc caché aux lecteurs et aux liens de partage. Elles se règlent dans **Réglages → Comptes et partage**.

| Règle | Choix | Défaut |
|---|---|---|
| Tenue pour décédée si elle est née il y a au moins | 75 à 130 ans | 100 ans |
| Ou si elle s'est mariée ou a eu un enfant il y a au moins | 50 à 130 ans | 80 ans |
| Personnes sans aucune date tenues pour vivantes | oui / non | oui |
| Cases cochées d'avance pour un nouveau lecteur ou un nouveau lien (personnes vivantes, personnes privées, actes privés) | oui / non | non |

Voir [sauvegarde-et-securite.md](sauvegarde-et-securite.md#partage-avec-la-famille).

## Exceptions de majuscules

Mots écrits tels quels par la mise en forme automatique, une liste par rubrique, chacune activable :

- **Prénoms** : 1er, au, aux, de, des, dit, dite, du, et, l, la, le, ou, et les numéros I à XVIII (« Louis XIV », « Jean dit Pierre ») ;
- **Noms** : d', de, of, van, von, y (« van DEN BERG », « d'EXEMPLE ») ;
- **Lieux** : les ordinaux (1er, 2ème… « Paris 10ème ») et les petits mots (à, au, aux, d', de, du, des, en, et, l', la, le, les, lès, lez, sous, sur, et les particules étrangères ab, am, an, del, der, di).

Pour un seul lieu mal traité, cochez **Respecter la saisie** sur sa fiche : son nom garde les majuscules tapées. Il n'y a pas d'équivalent pour les noms et les prénoms.
