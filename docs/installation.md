# Installation

*[English version](en/installation.md)*

Vérifiez d'abord les [prérequis](prerequis.md). Choisissez ensuite votre machine, et suivez la page correspondante du début à la fin :

| Vous avez… | Page | Ce qu'il faut |
|---|---|---|
| un PC Windows | [Installer sur Windows](installation-windows.md) | un seul fichier à lancer, sans serveur |
| un NAS Synology | [Installer sur un NAS Synology](installation-synology.md) | Container Manager, tout à la souris |
| un serveur Linux, Proxmox, un serveur loué | [Installer sur un serveur Linux avec Portainer](installation-linux-portainer.md) | Docker et Portainer, ou la ligne de commande |

**Lequel choisir ?** Pour essayer, ou pour travailler seul, le PC Windows suffit. Un NAS ou un serveur permet d'ouvrir l'arbre depuis une tablette, un téléphone ou un autre ordinateur, et de le partager. On peut commencer sur le PC et le [relier à un serveur](application-windows.md) plus tard.

La suite de cette page vaut pour **tous les serveurs**, quelle que soit la façon de les installer. Stemma84 y est une image Docker toute faite, pour les processeurs Intel, AMD et ARM 64 bits. La même image est publiée à deux endroits : chez GitHub (`ghcr.io/brice30/stemma84`), pour Linux et Portainer, et sur Docker Hub (`kr0nos84/stemma84`), où Container Manager la trouve sur un Synology.

> **Avant d'ouvrir le serveur sur Internet** : créez le compte propriétaire, activez la double authentification et confirmez l'adresse du site (voir [Accès depuis l'extérieur](#accès-depuis-lextérieur)). Voir aussi [sauvegarde-et-securite.md](sauvegarde-et-securite.md).

## Premier lancement

Ouvrez l'adresse du serveur : l'application demande de créer le **compte propriétaire**. Il n'y a aucun mot de passe par défaut.

Elle demande aussi un **code d'installation**, une seule fois : il prouve que c'est bien vous qui avez installé le serveur, et empêche un inconnu de prendre l'arbre avant vous. Il est affiché dans le journal du conteneur et écrit dans `code-installation.txt`, dans le dossier des données. Le fichier disparaît une fois le compte créé. Un serveur qui n'écoute que sur son propre ordinateur n'en demande pas.

![L'accueil, une fois l'arbre importé](images/fr/tableau-de-bord.webp)

## Mettre à jour

La marche à suivre dépend de la machine : [Windows](installation-windows.md#mettre-à-jour), [Synology](installation-synology.md#mettre-à-jour), [Linux avec Portainer](installation-linux-portainer.md#mettre-à-jour). Dans tous les cas, l'arbre, les images et les sauvegardes restent en place.

Après la mise à jour d'un serveur, rechargez la page de Stemma84 (un bouton orange le propose si besoin) et vérifiez le **numéro de version** en haut à gauche.

**Être prévenu des nouvelles versions** : sur un Synology, Container Manager signale celles de l'image de Docker Hub. Ailleurs, [GitHub peut vous prévenir](installation-linux-portainer.md#mettre-à-jour). Si vous avez installé Stemma84 depuis l'autre adresse, ne changez rien : les deux reçoivent chaque version.

### Revenir à la version précédente

Avant de modifier la base, une nouvelle version en fait une **copie** dans `data/avant-mise-a-jour/`. Les trois dernières sont gardées ; une mise à jour qui échoue et recommence garde sa première copie. Pour revenir en arrière :

1. Arrêtez le conteneur.
2. Dans `data`, mettez `stemma84.db` de côté, ainsi que `stemma84.db-wal` et `stemma84.db-shm` s'ils existent. Copiez-y ensuite la copie voulue, renommée `stemma84.db`.
3. Redémarrez avec l'ancienne version, en remplaçant `latest` par son numéro dans le nom de l'image, par exemple `ghcr.io/brice30/stemma84:0.58.0` (ou `kr0nos84/stemma84:0.58.0` sur un Synology).

Ce qui a été saisi depuis la mise à jour n'est pas dans la copie. Une version trop ancienne refuse d'ouvrir une base plus récente, sans y toucher.

## Accès depuis l'extérieur

1. Configurez un **reverse proxy**, le programme qui reçoit les visites en https et les transmet à Stemma84 : il envoie votre nom de domaine en **HTTPS** vers le port 8484 de la machine. Le détail est donné pour [Synology](installation-synology.md#ouvrir-le-nas-sur-internet) et pour [Linux](installation-linux-portainer.md#serveur-loué-ou-ouvert-sur-internet). N'ouvrez jamais le port 8484 directement sur Internet.
2. Ouvrez Stemma84 à sa nouvelle adresse en https, avec le compte propriétaire. Un bandeau demande si c'est bien l'adresse de votre site : répondez **Oui, c'est elle**. Stemma84 retient l'adresse et le proxy, sans redémarrage.
3. La double authentification devient alors obligatoire pour le compte propriétaire : préparez l'application d'authentification de votre téléphone.

**Régler l'adresse par les variables** (facultatif) : elles l'emportent sur ce que vous confirmez dans l'application, et rendent aussi la double authentification obligatoire pour le propriétaire (sauf avec `STEMMA_REQUIRE_2FA=false`). Avec `STEMMA_TRUST_PROXY`, le bandeau ne s'affiche jamais. Avec `STEMMA_PUBLIC_URL` seule, il s'affiche une fois à cette adresse : répondez oui, pour que Stemma84 reconnaisse le proxy. Elles se règlent dans le conteneur ([Synology](installation-synology.md#changer-le-port-le-réseau-ou-une-variable), [Portainer](installation-linux-portainer.md#changer-le-port-ou-une-variable)), qu'on redémarre ensuite.

- `STEMMA_TRUST_PROXY` : l'adresse du proxy vue du conteneur. Avec le proxy de DSM et le réseau `bridge`, c'est la passerelle de ce réseau, qu'on lit dans Container Manager → **Réseau** (par exemple `172.17.0.1`). Avec un proxy lui-même en conteneur (Nginx Proxy Manager…), mettez la plage de son réseau (par exemple `172.17.0.0/16`).
- `STEMMA_PUBLIC_URL` : l'adresse https publique du site, sans `/` à la fin (`https://genealogie.example.org`). Le connecteur Claude en a besoin (voir [ia-mcp.md](ia-mcp.md)).

## Droits des dossiers

Le serveur tourne dans le conteneur avec un utilisateur sans privilèges (`node`, numéro 1000). Au démarrage, le conteneur donne automatiquement à cet utilisateur les dossiers de données et de sauvegardes, même créés par Docker ou par DSM.

Le dossier **`import`** du dossier de données (`docker/stemma84/data/import` sur un Synology) reçoit les images d'actes que vous voulez faire rattacher par Claude ([ia-mcp.md](ia-mcp.md)). Le conteneur le crée au démarrage, ouvert en écriture, pour que vous puissiez y copier des fichiers depuis File Station ou le partage réseau.

## Réglages

Tout est facultatif : ces variables d'environnement se règlent dans le conteneur, et chacune a une valeur par défaut.

| Variable | Rôle | Défaut |
|---|---|---|
| `STEMMA_PORT` | port d'écoute | `8484` |
| `STEMMA_HOST` | interface d'écoute (`0.0.0.0` dans Docker) | `127.0.0.1` |
| `STEMMA_DATA_DIR` | dossier de la base et des médias | `data` (`/data` dans Docker) |
| `STEMMA_WEB_DIR` | dossier de l'interface compilée, servie à la racine | aucun (réglé dans Docker) |
| `TZ` | fuseau horaire (heure des sauvegardes, journaux) | `Europe/Paris` dans l'image |
| `STEMMA_BACKUP_DIR` | dossier des sauvegardes, de préférence sur un autre disque | `/backups` si un dossier y est monté, sinon `<données>/backups` |
| `STEMMA_BACKUP_TIME` | heure de la sauvegarde quotidienne (fuseau `TZ`) | `03:00` |
| `STEMMA_BACKUP_KEEP` | sauvegardes gardées : quotidiennes / hebdomadaires / mensuelles | `7/4/12` |
| `STEMMA_TRUST_PROXY` | adresse du reverse proxy (IP ou plage) dont les en-têtes sont crus | aucune |
| `STEMMA_REQUIRE_2FA` | double authentification obligatoire pour le propriétaire | `true` si un proxy ou une adresse https est déclaré, ou l'adresse confirmée |
| `STEMMA_SETUP_CODE` | code d'installation choisi d'avance (8 lettres ou chiffres au moins), pour un hébergeur | tiré au sort |
| `STEMMA_SESSION_DAYS` | durée de « rester connecté » sans visite | `30` |
| `STEMMA_PUBLIC_URL` | adresse publique du site (`https://genealogie.example.org`), annoncée au connecteur Claude (voir [ia-mcp.md](ia-mcp.md)) | déduite de chaque requête |
| `STEMMA_IMAGE_MEMORY_MB` | mémoire réservée au traitement des images d'actes (Mo) | calculée : limite du conteneur moins 250 Mo, ou la moitié de la mémoire de la machine |
| `STEMMA_IMAGE_ENGINE` | `js` : traiter les images en JavaScript pur plutôt qu'avec sharp | sharp |
| `STEMMA_IMAGE_CACHE_MB` | taille du cache des images sur disque (`<données>/cache`) | `1024` |

### Mémoire et images d'actes

Ouvrir un scan pour l'IA (outil `view_image`) ou convertir un TIFF se fait avec **sharp** (libvips), qui réduit l'image dès sa lecture : une page entière de 28 millions de pixels revient en une fraction de seconde, avec une centaine de Mo de mémoire. Pour qu'un petit NAS ne soit jamais débordé :

- les images sont traitées dans des **processus à part** ; s'il en tombe un, seule l'image en cours échoue, le site et les autres outils continuent de répondre ;
- au démarrage, Stemma84 lit ce dont il dispose (`mem_limit` du conteneur, sinon la moitié de la mémoire du NAS, et le nombre de cœurs) et en déduit combien d'images traiter **en même temps** : autant que de cœurs moins un (un cœur reste au site et aux autres applications), 4 au plus. Sur un NAS à 2 cœurs, c'est une à la fois ; le journal l'indique (« Images : … moteur sharp, 1 image(s) à la fois … ») ;
- les autres demandes attendent leur tour 30 secondes au plus (sous le délai d'un reverse proxy), puis l'IA reçoit « serveur occupé, réessayez » ;
- un aperçu déjà fait est gardé dans `<données>/cache` (1 Go au plus) : la même demande revient aussitôt. Les vignettes sont à côté, dans `<données>/cache/vignettes` (une petite image par média), et se préparent une à une après le démarrage. Ce dossier peut être effacé à tout moment ; il n'est pas sauvegardé. Les fichiers d'origine ne sont jamais modifiés.

Si sharp ne peut pas se charger (machine imprévue), ou avec `STEMMA_IMAGE_ENGINE=js`, Stemma84 se rabat sur un décodage en JavaScript pur, beaucoup plus lent et gourmand (près d'un Go pour un grand scan) : une image à la fois, et une image trop grande pour la mémoire est refusée avec un message clair.

**Limite de mémoire.** Sur Synology : **Activer la limitation des ressources** dans les réglages du conteneur (à la création), limite de mémoire `1024` Mo. Ailleurs : `mem_limit: 1g`, déjà dans le texte à coller dans Portainer et dans `docker-compose.yml`. Sans limite, Stemma84 fonctionne aussi : il se règle alors sur la moitié de la mémoire de la machine.

**Contrôle de santé.** Il est inclus dans l'image : rien à régler, ni sur Synology ni ailleurs. Toutes les 30 secondes, Docker demande au serveur s'il répond (`/api/health`), avec 10 secondes pour répondre et une minute de grâce au démarrage ; après 3 échecs de suite, le conteneur est marqué « défaillant » (*unhealthy*), sinon « sain » (*healthy*). C'est une indication : Docker ne redémarre pas de lui-même un conteneur défaillant. Le redémarrage automatique (case de Container Manager, ou `restart: unless-stopped`) le relance s'il s'arrête, par exemple après un manque de mémoire. Le bloc `healthcheck` du `docker-compose.yml` d'exemple reprend les mêmes valeurs ; il n'est utile que pour les changer.

## Plusieurs arbres

Un même conteneur peut contenir plusieurs arbres indépendants : **Réglages → Arbres → Ajouter un arbre**. Rien n'est à changer dans le conteneur ni dans le reverse proxy : le port et l'adresse restent les mêmes, et chaque arbre ajouté est à `https://genealogie.example.org/arbres/<nom>/`.

- Données : `<données>/arbres/<nom>/`, et `<données>/arbres-supprimes/` pour ceux qu'on supprime.
- Sauvegardes : `<sauvegardes>/arbres/<nom>/`.
- Chaque arbre ouvert prend un peu de mémoire. Sur un petit NAS, quelques arbres ne posent pas de problème ; évitez d'en créer des dizaines.

## Sur un portable Windows (hors ligne)

Pour travailler sans connexion, [installez l'application Windows](installation-windows.md) sur le portable et choisissez **Relié à mon serveur Stemma84** : voir [application-windows.md](application-windows.md) et [synchronisation.md](synchronisation.md). Le serveur doit être en version 0.18.0 ou plus récente.

## Mot de passe perdu

**Avec une clé de secours** (créée d'avance dans **Réglages → Sécurité**) : cliquez sur **Mot de passe oublié ?** à la connexion, tapez la clé et choisissez un nouveau mot de passe. Rien à faire sur le serveur.

**Compte éditeur ou lecteur** : le propriétaire donne un nouveau mot de passe provisoire dans **Réglages → Comptes et partage**.

**Propriétaire sans clé de secours** : une commande à taper dans le conteneur. Ajoutez `--disable-2fa` à la fin pour couper aussi la double authentification, si le téléphone est perdu, et `--cut-access` pour retirer les accès de l'IA et les portables reliés, si vous craignez que quelqu'un soit entré :

```
su-exec node npm run reset-password -w @stemma84/server -- <identifiant>
```

- **Synology**, sans SSH : Container Manager → **Conteneur** → `stemma84` → **Action** → **Ouvrir le terminal** → **Créer** (sur d'autres versions : **Détails** → **Terminal**).
- **Portainer** : **Containers** → le conteneur `stemma84` → **Console**, commande `/bin/sh`, puis **Connect**.
- **En ligne de commande** : dans le dossier de `docker-compose.yml`, écrivez `sudo docker compose exec stemma84` devant la commande.

Un mot de passe provisoire s'affiche ; il faudra le changer à la connexion suivante.

L'application Windows **seule sur un PC** n'a pas de mot de passe.

## En cas d'erreur

Chaque message d'erreur se termine par son **code**, par exemple « (Code : backup_delete_failed) ». Une erreur imprévue du serveur donne aussi sa **cause** et une **référence** : « (Code : internal · cause : EACCES · référence : 3fa2c91b) ».

- **La référence** se retrouve dans le journal du serveur, sur la ligne qui commence par `[3fa2c91b]`, avec le détail complet. Synology : **Conteneur** → `stemma84` → **Détails** → **Journal**. Portainer : **Containers** → `stemma84` → **Logs**. Application Windows : **Fichier** → **Ouvrir le journal**.
- **Les causes les plus courantes** : `EACCES` ou `EPERM` (le conteneur n'a pas le droit d'écrire ou d'effacer dans un dossier : voir [Droits des dossiers](#droits-des-dossiers)), `ENOSPC` (disque plein), `ENOENT` (dossier absent ou non relié).
- **Code `network`** : le serveur n'a pas répondu (connexion coupée, conteneur arrêté ou en train de redémarrer).
- **Code `client`** : erreur dans la page elle-même ; recharger la page suffit en général.

Pour signaler un problème, recopiez le message avec son code et, s'il y en a une, la ligne du journal qui porte la référence.

Les dossiers que le NAS ajoute de lui-même dans le dossier des sauvegardes (`@eaDir` de l'indexation Synology, `#recycle`…) sont laissés tels quels : Stemma84 ne touche qu'à ses propres fichiers.

Pour lancer le code sans Docker : voir [CONTRIBUTING.md](../CONTRIBUTING.md#commandes).
