# Synchronisation (travail hors ligne)

*[English version](en/synchronisation.md)*

Le but : emporter l'arbre sur un portable Windows, y travailler sans connexion (en salle d'archives, par exemple), puis renvoyer les modifications au serveur et recevoir celles faites entre-temps sur le serveur.

- Le **serveur** (le NAS, ou l'instance en ligne) est la référence.
- Le **portable** utilise l'[application Windows](application-windows.md). Celle-ci fait tourner le même serveur, sur une copie complète de l'arbre et de toutes les images.
- Un seul portable par arbre est prévu. Plusieurs fonctionnent aussi, car chacun échange avec le serveur, mais ce cas n'est pas le but premier.

## Relier un portable

**Application installée en mode « Relié à mon serveur »** : l'adresse du serveur et la connexion habituelle suffisent, et les échanges se font ensuite d'eux-mêmes (voir [application-windows.md](application-windows.md), « Travailler relié au serveur »). L'application se connecte une fois au serveur, y crée la clé décrite ci-dessous, puis referme cette session ; le mot de passe n'est pas conservé en clair. À chaque échange, le serveur donne à ce PC le nom et l'empreinte du mot de passe du compte qui l'a relié, jamais ceux des autres comptes ni la double authentification : la copie s'ouvre ainsi avec la même connexion.

![Réglages → Synchronisation](images/fr/synchroniser.webp)

Le même formulaire existe en mode **Seul sur ce PC**, dans Réglages → Synchronisation ; le compte du PC reste alors séparé et l'échange se lance à la main. On peut aussi relier avec une clé :

1. Sur le **serveur**, le propriétaire ouvre Réglages → Synchronisation → **Portables**, donne un nom au portable et clique sur **Ajouter un portable**.
2. Le serveur affiche une **clé** (`stemma84sync_…`), une seule fois. Il n'en garde que l'empreinte (SHA-256).
3. Dans l'**application Windows**, on ouvre Réglages → Synchronisation → **Relier avec une clé**, on colle l'adresse du serveur et la clé, puis on clique sur **Relier et copier l'arbre**.
4. Le portable fait d'abord une sauvegarde de son propre arbre. Il le remplace ensuite par celui du serveur, puis télécharge toutes les images en vérifiant l'empreinte de chacune.

La clé ne permet que la synchronisation : elle ouvre la copie de l'arbre, l'échange des modifications et des images. Elle ne donne accès ni aux comptes, ni aux sauvegardes, ni aux réglages. Le serveur la refuse sur toute adresse qui ne sert pas à l'échange (`sync_key_only`). Seul le propriétaire peut créer une clé, et elle agit en son nom. **Retirer** le portable dans la liste annule la clé aussitôt.

**Plusieurs arbres** : chacun se relie à part, avec sa clé. L'adresse à coller est celle affichée avec la clé, par exemple `https://genealogie.example.org/arbres/cousins`. Sur le portable, créez d'abord un arbre vide dans **Réglages → Arbres**, ouvrez-le, puis reliez-le : l'arbre ouvert est celui qui est remplacé.

## Synchroniser

En mode **relié**, l'échange se fait tout seul : au plus une fois par minute quand l'application travaille sur le serveur, puis une dernière fois quand on la quitte. Si le serveur ne répond plus, l'application propose de continuer sur la copie de ce PC ; quand il répond de nouveau, elle propose d'envoyer les modifications et de reprendre sur le serveur.

Le bouton **Synchroniser**, dans Réglages → Synchronisation, lance l'échange à la main. Le même nom, dans la barre de gauche de l'application, ouvre cet écran et montre le nombre de modifications à envoyer. Un échange fait, dans l'ordre :

1. **Envoi.** Le portable envoie ses modifications depuis le dernier échange (`POST /api/sync/push`), lues dans son journal `change_log`. Chaque champ modifié part avec sa version.
2. **Images du portable.** Le serveur répond avec la liste des images qui lui manquent, même celles d'un échange précédent coupé en route. Le portable les envoie (`POST /api/sync/media/:id`), et le serveur vérifie l'empreinte de chacune.
3. **Réception.** Le portable reçoit les modifications du serveur depuis le dernier échange (`GET /api/sync/changes`), sans celles qu'il vient d'envoyer.
4. **Images du serveur.** Le portable télécharge les images qui lui manquent.

Une image qui n'a pas pu passer (coupure, fichier absent) est redemandée à la synchronisation suivante.

## Versions et conflits

Chaque modification est inscrite dans `change_log` avec une **version** : une horloge logique hybride (`date-compteur-appareil`). Elle reste dans l'ordre même si l'horloge d'un appareil est un peu fausse. Le serveur porte le nom d'appareil `server`, chaque portable le sien (`desktop-…`).

La comparaison se fait **champ par champ** : si le portable a corrigé une date et le serveur un lieu du même événement, les deux modifications sont gardées.

Si **le même champ** a été modifié des deux côtés entre deux échanges, la version la plus récente l'emporte. **L'autre valeur n'est pas perdue** : elle est rangée dans la table `sync_conflicts`, que l'on revoit sur le serveur, dans Réglages → Synchronisation → **Conflits**.

- **Rétablir** remet la valeur écartée à la place de la valeur gardée. Le portable la reçoit à l'échange suivant.
- **Garder** classe le conflit sans rien changer.

Les champs qui vont ensemble forment un seul conflit. Par exemple, une date est enregistrée telle qu'on l'a tapée et sous une forme qui sert au tri, et ces deux champs forment un seul conflit.

Une suppression est un marquage (`deleted_at`) : elle se transmet comme une modification. Si l'on rétablit une valeur sur une fiche supprimée, la fiche réapparaît, avec ce qui avait été supprimé en même temps qu'elle.

Si une fiche est supprimée d'un côté et modifiée ou complétée de l'autre entre deux échanges, la suppression l'emporte, mais elle apparaît dans **Conflits** : **Rétablir** remet la fiche.

Ce qu'un portable envoie forme une modification dans l'historique du serveur (Suivi → Historique des modifications), qui s'annule comme les autres. Celles reçues avant la version 0.39.1 ne s'annulent pas : leurs valeurs d'avant n'étaient pas gardées.

Un portable moins à jour que le serveur laisse de côté les informations qu'il ne connaît pas encore. Après sa mise à jour, il redemande tout l'arbre une fois.

## Quand il faut recopier l'arbre

Certaines opérations remplacent l'arbre entier sans passer par le journal :
- la **restauration d'une sauvegarde** ;
- l'**import d'un fichier GEDCOM** ;
- du côté du portable, une restauration faite dans l'application.

Chacune change l'**époque** de l'arbre, un identifiant rangé dans `sync_meta`. Si l'époque du serveur a changé, le serveur refuse l'échange (`409 epoch_changed`). Le portable propose alors **Recopier l'arbre du serveur**. En mode relié, il le recopie de lui-même s'il n'a aucune modification à envoyer ; sinon, il vous demande. Les modifications pas encore envoyées seraient perdues ; une sauvegarde du portable est donc faite avant.

## Ce qui est synchronisé

- **Synchronisé :** personnes, noms, couples et enfants, événements et participants, lieux, dépôts, sources, citations, notes, images et leurs liens, recherches, corrections, dictionnaires, variantes des noms, faits d'histoire locale, récits enregistrés, actes notariés détaillés, recensements saisis par foyer, conclusions, jumeaux et triplés, journal des dépouillements, balises GEDCOM conservées. Les préférences de l'arbre suivent aussi, du serveur vers le portable.
- **Non synchronisé :** les comptes, les jetons d'accès, les liens de partage, les messages de la famille, les propositions de l'IA et le journal de ses recherches, les sauvegardes, l'historique des modifications et le journal d'activité. Chaque appareil garde les siens. Sur le portable, on se connecte avec le compte local créé au premier lancement ou, en mode relié, avec celui du serveur.

## Tables

| Table | Rôle |
|---|---|
| `change_log` | Journal de chaque modification (table, fiche, champs, version, appareil). |
| `sync_meta` | Époque de l'arbre ; sur le portable : serveur relié, clé, positions dans les journaux, date du dernier échange. |
| `sync_devices` | Sur le serveur : portables reliés, empreinte de leur clé, dernier échange, date de retrait. |
| `sync_conflicts` | Sur le serveur : valeurs écartées, à rétablir ou à garder. |

## Adresses

Toutes ces adresses commencent par `/api/sync` sur le serveur. L'application Windows a les siennes sous `/api/desktop/sync`, pour son écran Réglages.

| Adresse | Rôle |
|---|---|
| `GET /snapshot` | Copie complète de l'arbre (première copie, recopie). |
| `GET /changes?since=&epoch=` | Modifications du serveur depuis une position. |
| `POST /push` | Modifications du portable ; réponse : conflits, images manquantes. |
| `POST /media/:id` | Une image du portable, en base64, avec son empreinte (30 Mo au plus). |
| `GET` / `POST /devices`, `DELETE /devices/:id` | Portables (propriétaire, pas avec une clé). |
| `GET /conflicts`, `POST /conflicts/:id/restore` ou `/keep` | Conflits (propriétaire et éditeurs, pas avec une clé). |

La clé ouvre aussi deux adresses hors de `/api/sync` : `GET /api/media/:id/file`, pour télécharger une image, et `GET /api/auth/status`.

Le code est dans `apps/server/src/sync/` :
- `hub.ts` : le côté serveur ;
- `client.ts` : le côté portable ;
- `common.ts` : les deux.

Les tests de bout en bout (copie, échange dans les deux sens, conflit, rétablissement, clé retirée, arbre remplacé) sont dans `apps/server/test/sync.test.ts`.
