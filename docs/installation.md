# Installation

*[English version](en/installation.md)*

> **Avant d'ouvrir le serveur sur Internet** : créez le compte propriétaire, activez la double authentification et confirmez l'adresse du site (voir [Accès depuis l'extérieur](#accès-depuis-lextérieur)). Voir [sauvegarde-et-securite.md](sauvegarde-et-securite.md).

Stemma84 est publié sous forme d'**image Docker toute prête**, fabriquée par GitHub à chaque nouvelle version : `ghcr.io/brice30/stemma84`, pour les processeurs Intel/AMD et ARM. Le code n'a pas besoin d'être copié : sur Synology, tout se fait dans Container Manager ; ailleurs, il suffit du fichier `docker-compose.yml`.

## Synology (Container Manager)

Sur Synology, Stemma84 est un **conteneur simple**, créé et réglé entièrement dans Container Manager : pas de projet, pas de fichier, pas de SSH. Le port, le réseau et les variables se modifient à tout moment dans Container Manager.

### Installer

1. **Préparer les dossiers** : avec File Station, créez `docker/stemma84`, et dedans deux dossiers vides, `data` et `sauvegardes`.
2. **Télécharger l'image** : Container Manager → **Registre** → cherchez `kr0nos84/stemma84` → **Télécharger**, étiquette `latest`.
3. **Créer le conteneur** : onglet **Image** → choisissez `kr0nos84/stemma84:latest` → **Exécuter**.
   - Nom du conteneur : `stemma84` ;
   - cochez **Activer le redémarrage automatique** ;
   - conseillé : cochez **Activer la limitation des ressources** et mettez la **limite de mémoire** à `1024` Mo. Stemma84 lit cette limite au démarrage et s'y adapte ; elle empêche surtout le conteneur de prendre la mémoire de Plex ou de Drive. Voir [Mémoire et images d'actes](#mémoire-et-images-dactes) ;
   - **Paramètres de port** : port du conteneur `8484`, et **tapez** le port local `8484` (ou un autre s'il est déjà pris). Laissé sur « Auto », Container Manager choisit un port au hasard (`32768` par exemple) et l'application ne répond pas à l'adresse attendue ;
   - **Paramètres de volume** (Ajouter un dossier) : `docker/stemma84/data` monté sur `/data`, et `docker/stemma84/sauvegardes` monté sur `/backups` ;
   - **Environnement** : rien à ajouter. Les variables utiles sont déjà remplies par l'image (`TZ` = `Europe/Paris`, à changer si vous êtes dans un autre fuseau) et les sauvegardes vont d'elles-mêmes dans le dossier monté sur `/backups`. Les autres variables possibles sont dans [Réglages](#réglages). *(Image 0.6.0 et avant : ajoutez vous-même `TZ` = `Europe/Paris` et `STEMMA_BACKUP_DIR` = `/backups`.)*
   - **Réseau** : laissez `bridge`.
   - Terminez : le conteneur démarre.
4. **Ouvrir l'application** : `http://<adresse-du-NAS>:8484` depuis un ordinateur du réseau local, et créez le **compte propriétaire**. Le **code d'installation** demandé se lit dans l'onglet **Journal** du conteneur, ou avec File Station dans `docker/stemma84/data/code-installation.txt`.

La base et les médias sont dans `docker/stemma84/data`, les sauvegardes dans `docker/stemma84/sauvegardes`. Pour mettre les sauvegardes sur un autre volume, montez un dossier de ce volume sur `/backups`.

### Changer le port, le réseau ou une variable

Onglet **Conteneur** → `stemma84` → **Arrêter**, puis **Action** → **Modifier** : port local, réseau, limite de mémoire (`bridge`, `host` ou un réseau que vous avez créé), dossiers et variables. Enregistrez, puis **Démarrer**. Vos données ne bougent pas.

- Le **port local** est celui qu'on tape dans le navigateur ; le port du conteneur reste `8484`.
- En réseau **`host`**, il n'y a pas de correspondance de ports : le conteneur écoute directement sur le port du NAS. Pour en changer, réglez la variable `STEMMA_PORT` (par exemple `8585`).

### Mettre à jour sur Synology

Quand une version sort, l'onglet **Image** affiche « Mise à jour disponible » à côté de `kr0nos84/stemma84`. Cliquez sur **Mettre à jour** : Container Manager télécharge la nouvelle image et recrée le conteneur avec les mêmes réglages. Vérifiez ensuite le numéro de version : il s'affiche sous l'écran de connexion, et en haut à gauche une fois connecté.

**Stemma84 demande de créer un compte après une mise à jour ?** Ne le créez pas : l'arbre n'est pas effacé, c'est le conteneur qui ne trouve plus son dossier de données (il démarre alors sur une base vide). Une mise à jour ne supprime jamais la base ; une copie en est même faite avant chaque changement de version. Arrêtez le conteneur → **Action** → **Modifier** → **Paramètres de volume** : vérifiez que `docker/stemma84/data` est bien monté sur `/data` (et `docker/stemma84/sauvegardes` sur `/backups`), corrigez, puis redémarrez. Quand le dossier des sauvegardes est relié mais pas celui des données, l'écran de création le signale en rouge.

### Venir d'une installation en projet

Si Stemma84 a été installé comme **projet** (versions jusqu'à 0.6.0) :

1. **Projet** → `stemma84` → **Arrêter**, puis **Action** → **Supprimer**. Ne cochez aucune case qui proposerait d'effacer des fichiers : le dossier `docker/stemma84` doit rester.
2. Onglet **Conteneur** : supprimez les conteneurs restants dont le nom contient `stemma84` (par exemple `xxxxxxxx_stemma84`). Vos données ne sont pas dans les conteneurs.
3. Suivez [Installer](#installer) à partir de l'étape 2, avec les **mêmes dossiers** `data` et `sauvegardes` : Stemma84 retrouve l'arbre, les comptes et les sauvegardes. Le fichier `docker-compose.yml` du dossier ne sert plus et peut être supprimé.

**Quand une nouvelle version est-elle prête ?** Après chaque envoi sur GitHub, l'onglet **Actions** du dépôt montre la vérification en cours ; l'image est publiée quand tout est vert (comptez 15 à 30 minutes).

## Proxmox et autres machines avec Docker

Dans une VM ou un conteneur LXC avec Docker (ou un serveur, un PC), le plus simple est le fichier `docker-compose.yml` : mettez-le dans un dossier avec deux dossiers vides `data` et `sauvegardes`, puis :

```
docker compose up -d
```

L'application répond sur `http://<adresse-de-la-machine>:8484`. Tous les réglages sont dans ce fichier, modifiable avec n'importe quel éditeur ; relancez `docker compose up -d` après une modification.

- **Port** : changez le nombre de gauche dans `"8484:8484"` (par exemple `"8585:8484"`).
- **Réseau** : par défaut, Docker crée un réseau pour Stemma84. Pour le relier à un réseau existant (celui de votre reverse proxy, par exemple), ajoutez sous le service `networks: [nom_du_réseau]` et, en fin de fichier, `networks: { nom_du_réseau: { external: true } }`. Pour écouter directement sur la machine, remplacez la section `ports` par `network_mode: host` et réglez `STEMMA_PORT`.
- **Variables** : section `environment` (liste dans [Réglages](#réglages)).
- **Mettre à jour** : voir [Mettre à jour](#mettre-à-jour).

Pour tout faire à la souris, comme dans Container Manager, installez **Portainer** (ou un outil semblable) : ports, réseau, variables et mise à jour se règlent dans son interface.

**Construire soi-même à partir du code** : clonez le dépôt et, dans `docker-compose.yml`, remplacez les lignes `image` et `pull_policy` par la section `build` indiquée en commentaire, puis `docker compose up -d --build`. La construction prend 5 à 15 minutes et télécharge les fichiers publics de l'Insee et de La Poste pour les catalogues.

## Pas à pas sur Ubuntu

Pour un PC, une machine virtuelle ou un serveur loué sous Ubuntu. La première méthode se fait presque entièrement **à la souris**.

> **Serveur loué sur Internet** (OVH, par exemple) : n'y tapez aucun mot de passe tant que l'adresse n'est pas en https, et ne laissez pas les ports 8484 et 9443 ouverts à tous. Voir [Accès depuis l'extérieur](#accès-depuis-lextérieur). Le pare-feu `ufw` ne bloque pas les ports publiés par Docker : écrivez `"127.0.0.1:8484:8484"` à la place de `"8484:8484"` quand le reverse proxy est sur la même machine.

### À la souris, avec Portainer

Portainer est une page web qui pilote Docker. Si vous l'avez déjà, passez à l'étape 3.

1. **Ouvrir le Terminal** (Ctrl+Alt+T), ou se connecter au serveur, et installer Docker. Collez les lignes, validez avec Entrée et donnez votre mot de passe Ubuntu quand il est demandé (rien ne s'affiche pendant la frappe, c'est normal) :

```bash
sudo apt update && sudo apt install -y curl
curl -fsSL https://get.docker.com | sudo sh
```

2. **Installer Portainer**, de la même façon. C'est la dernière fois que le Terminal sert :

```bash
sudo docker volume create portainer_data
sudo docker run -d --name portainer --restart=always -p 9443:9443 -v /var/run/docker.sock:/var/run/docker.sock -v portainer_data:/data portainer/portainer-ce:lts
```

3. Dans un navigateur, ouvrez `https://<adresse-de-la-machine>:9443` (sur la machine elle-même : `https://localhost:9443`). Le navigateur signale un certificat inconnu : c'est attendu, continuez. Créez le compte administrateur de Portainer sans attendre (au-delà de quelques minutes, il faut redémarrer Portainer), puis choisissez l'environnement **local**.
4. **Stacks** → **Add stack**. Nom : `stemma84`. Dans **Web editor**, collez le texte ci-dessous, puis **Deploy the stack** :

```yaml
services:
  stemma84:
    image: kr0nos84/stemma84:latest
    restart: unless-stopped
    init: true
    stop_grace_period: 20s
    mem_limit: 1g
    ports:
      - "8484:8484"
    volumes:
      - /opt/stemma84/data:/data
      - /opt/stemma84/sauvegardes:/backups
    environment:
      - TZ=Europe/Paris
      - STEMMA_BACKUP_DIR=/backups
```

5. **Containers** → icône du journal (**Logs**) à côté de Stemma84 : notez le **code d'installation**.
6. Ouvrez `http://<adresse-de-la-machine>:8484`, saisissez le code et créez le compte propriétaire.

L'arbre et les images sont dans `/opt/stemma84/data`, les sauvegardes dans `/opt/stemma84/sauvegardes`. Pour mettre à jour : **Stacks** → `stemma84` → **Editor** → **Update the stack**, avec *Re-pull image*.

### En ligne de commande

Installez Docker (étape 1 ci-dessus), puis :

```bash
mkdir -p ~/stemma84/data ~/stemma84/sauvegardes
cd ~/stemma84
curl -fsSLO https://raw.githubusercontent.com/brice30/stemma84/main/docker-compose.yml
sudo docker compose up -d
sudo docker compose logs
```

La dernière commande affiche le code d'installation. Ouvrez ensuite `http://<adresse-de-la-machine>:8484`.

## Mettre à jour

Sur Synology, voir [Mettre à jour](#mettre-à-jour-sur-synology) : un clic dans Container Manager.

Ailleurs, Docker ne met pas les conteneurs à jour tout seul : on le fait quand on le décide, dans le dossier qui contient `docker-compose.yml` (ou avec le bouton équivalent de Portainer) :

```
docker compose pull && docker compose up -d
```

(`sudo` devant chaque `docker` si votre compte n'est pas dans le groupe docker, comme sur Synology.) La première commande télécharge la dernière image, la seconde remplace le conteneur ; les dossiers `data` et `sauvegardes` ne sont pas touchés. Ensuite :

- rechargez la page de Stemma84 (un bouton orange le propose si besoin) et vérifiez le **numéro de version** affiché en haut à gauche ;
- avant de modifier la base, la nouvelle version en fait une **copie** dans `data/avant-mise-a-jour/` (les trois dernières sont gardées ; une mise à jour qui échoue et recommence garde sa première copie). Pour revenir en arrière : arrêtez le conteneur, remplacez `data/stemma84.db` par une de ces copies renommée `stemma84.db`, puis redémarrez-le avec l'ancienne version. Une version trop ancienne refuse d'ouvrir une base plus récente, sans y toucher.

Avec Portainer, c'est **Stack** → **Update the stack** avec l'option *Re-pull image*.

**Être prévenu des nouvelles versions** : Container Manager (onglet **Image**), Portainer et la plupart des outils signalent « mise à jour disponible » pour les images de **Docker Hub**. Utilisez donc l'image `kr0nos84/stemma84:latest` (Docker Hub) plutôt que `ghcr.io/brice30/stemma84:latest` ; les deux sont identiques.

**Publier aussi sur Docker Hub** (propriétaire du dépôt, une seule fois) : créez un compte sur hub.docker.com, puis un jeton d'accès (**Account settings → Personal access tokens**, droits *Read & Write*). Dans le dépôt GitHub, **Settings → Secrets and variables → Actions → New repository secret** : `DOCKERHUB_USERNAME` (le nom du compte) et `DOCKERHUB_TOKEN` (le jeton). À la publication suivante, l'image part aussi sur Docker Hub.

**Nom du conteneur** (fichier `docker-compose.yml`) : Docker le nomme `stemma84-stemma84-1` (nom du dossier, du service, puis un numéro). Le fichier ne fixe volontairement pas de nom (`container_name`) : un nom fixe empêche Docker de remplacer le conteneur quand l'ancien n'est pas encore parti, et il reste alors un conteneur au nom bizarre `xxxxxxxx_stemma84`. Si vous aviez copié une ancienne version du fichier, **supprimez la ligne `container_name: stemma84`**.

**Si un conteneur nommé `xxxxxxxx_stemma84` reste quand même**, dans le dossier du projet (vos données ne sont pas dans le conteneur, elles ne bougent pas) :

```
docker compose down
docker rm -f $(docker ps -aq --filter "name=stemma84")
docker compose up -d
```

Ces conteneurs renommés apparaissaient surtout sur Synology avec un projet : c'est pourquoi Stemma84 s'y installe désormais en conteneur simple.

## Accès depuis l'extérieur

1. Configurez votre reverse proxy (celui de DSM : Panneau de configuration → Portail de connexion → Avancé → Proxy inversé ; ou Nginx Proxy Manager, Caddy, Traefik…) pour envoyer votre nom de domaine en **HTTPS** vers le port 8484 de la machine. N'ouvrez jamais le port 8484 directement sur Internet.
2. Ouvrez Stemma84 à sa nouvelle adresse en https, avec le compte propriétaire. Un bandeau demande si c'est bien l'adresse de votre site : répondez **Oui, c'est elle**. Stemma84 retient l'adresse et le proxy, sans redémarrage.
3. La double authentification devient alors obligatoire pour le compte propriétaire : préparez l'application d'authentification de votre téléphone.

**Régler l'adresse par les variables** (facultatif) : si l'une des deux est remplie, elles l'emportent et le bandeau ne s'affiche jamais. Un serveur déjà réglé ainsi n'a rien à changer. Sur Synology : conteneur arrêté → **Action** → **Modifier** → variables d'environnement ; ailleurs, dans `docker-compose.yml`.

- `STEMMA_TRUST_PROXY` : l'adresse du proxy vue du conteneur. Avec le proxy de DSM et le réseau `bridge`, c'est la passerelle de ce réseau, qu'on lit dans Container Manager → **Réseau** (par exemple `172.17.0.1`). Avec un proxy lui-même en conteneur (Nginx Proxy Manager…), mettez la plage de son réseau (par exemple `172.17.0.0/16`).
- `STEMMA_PUBLIC_URL` : l'adresse https publique du site, sans `/` à la fin (`https://genealogie.example.org`). Le connecteur Claude en a besoin (voir [ia-mcp.md](ia-mcp.md)).

Redémarrez le conteneur.

## Droits des dossiers

Le serveur tourne dans le conteneur avec un utilisateur sans privilèges (`node`, numéro 1000). Au démarrage, le conteneur donne automatiquement à cet utilisateur les dossiers de données et de sauvegardes, même créés par Docker ou par DSM.

Le dossier **`import`** du dossier de données (`docker/stemma84/data/import` sur un Synology) reçoit les images d'actes que vous voulez faire rattacher par Claude ([ia-mcp.md](ia-mcp.md)). Le conteneur le crée au démarrage, ouvert en écriture, pour que vous puissiez y copier des fichiers depuis File Station ou le partage réseau.

## Réglages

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
| `STEMMA_REQUIRE_2FA` | double authentification obligatoire pour le propriétaire | `true` si un proxy est déclaré ou l'adresse confirmée |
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

**Limite de mémoire.** Sur Synology : **Activer la limitation des ressources** dans les réglages du conteneur (à la création, ou conteneur arrêté → **Action** → **Modifier**), limite de mémoire `1024` Mo. Ailleurs : `mem_limit: 1g` dans `docker-compose.yml` (déjà dans le fichier d'exemple). Sans limite, Stemma84 fonctionne aussi : il se règle alors sur la moitié de la mémoire de la machine.

**Contrôle de santé.** Il est inclus dans l'image : rien à régler, ni sur Synology ni ailleurs. Toutes les 30 secondes, Docker demande au serveur s'il répond (`/api/health`), avec 10 secondes pour répondre et une minute de grâce au démarrage ; après 3 échecs de suite, le conteneur est marqué « défaillant » (*unhealthy*), sinon « sain » (*healthy*). C'est une indication : Docker ne redémarre pas de lui-même un conteneur défaillant. Le redémarrage automatique (case de Container Manager, ou `restart: unless-stopped`) le relance s'il s'arrête, par exemple après un manque de mémoire. Le bloc `healthcheck` du `docker-compose.yml` d'exemple reprend les mêmes valeurs ; il n'est utile que pour les changer.

## Premier lancement

Ouvrez l'adresse du serveur : l'application demande de créer le **compte propriétaire**. Il n'y a aucun mot de passe par défaut.

Elle demande aussi un **code d'installation**, une seule fois : il prouve que c'est bien vous qui avez installé le serveur, et empêche un inconnu de prendre l'arbre avant vous. Il est affiché dans le journal du conteneur (`docker compose logs`) et écrit dans `code-installation.txt`, dans le dossier des données. Le fichier disparaît une fois le compte créé. Un serveur qui n'écoute que sur son propre ordinateur n'en demande pas.

![L'accueil, une fois l'arbre importé](images/fr/tableau-de-bord.webp)

## Plusieurs arbres

Un même conteneur peut contenir plusieurs arbres indépendants : **Réglages → Arbres → Ajouter un arbre**. Rien n'est à changer dans le conteneur ni dans le reverse proxy : le port et l'adresse restent les mêmes, et chaque arbre ajouté est à `https://genealogie.example.org/arbres/<nom>/`.

- Données : `<données>/arbres/<nom>/`, et `<données>/arbres-supprimes/` pour ceux qu'on supprime.
- Sauvegardes : `<sauvegardes>/arbres/<nom>/`.
- Chaque arbre ouvert prend un peu de mémoire. Sur un petit NAS, quelques arbres ne posent pas de problème ; évitez d'en créer des dizaines.

## Sur un portable Windows (hors ligne)

Pour travailler sans connexion, installez l'application Windows sur le portable et reliez-la au serveur : voir [application-windows.md](application-windows.md) et [synchronisation.md](synchronisation.md). Le serveur doit être en version 0.18.0 ou plus récente.

## Mot de passe perdu

**Avec une clé de secours** (créée d'avance dans **Réglages → Sécurité**) : cliquez sur **Mot de passe oublié ?** à la connexion, tapez la clé et choisissez un nouveau mot de passe. Rien à faire sur le serveur.

**Compte éditeur ou lecteur** : le propriétaire donne un nouveau mot de passe provisoire dans **Réglages → Comptes et partage**.

**Propriétaire sans clé de secours** : une commande sur le serveur.

Sur Synology, sans SSH : Container Manager → **Conteneur** → `stemma84` → **Détails** → onglet **Terminal** → **Créer**, puis tapez (la double authentification peut être coupée en même temps si le téléphone est perdu) :

```
su-exec node npm run reset-password -w @stemma84/server -- <identifiant> [--disable-2fa]
```

Ailleurs, dans le dossier de `docker-compose.yml` :

```
docker compose exec stemma84 npm run reset-password -w @stemma84/server -- <identifiant> [--disable-2fa]
```

Un mot de passe provisoire s'affiche ; il faudra le changer à la connexion suivante.

Pour changer le port vu de l'extérieur du conteneur, modifiez seulement la partie gauche de `ports` dans `docker-compose.yml` (par exemple `"9000:8484"`).

## En cas d'erreur

Chaque message d'erreur se termine par son **code**, par exemple « (Code : backup_delete_failed) ». Une erreur imprévue du serveur donne aussi sa **cause** et une **référence** : « (Code : internal · cause : EACCES · référence : 3fa2c91b) ».

- **La référence** se retrouve dans le journal du serveur, sur la ligne qui commence par `[3fa2c91b]`, avec le détail complet. Sur Synology : Container Manager → **Conteneur** → `stemma84` → **Journal**.
- **Les causes les plus courantes** : `EACCES` ou `EPERM` (le conteneur n'a pas le droit d'écrire ou d'effacer dans un dossier : voir [Droits des dossiers](#droits-des-dossiers)), `ENOSPC` (disque plein), `ENOENT` (dossier absent ou non relié).
- **Code `network`** : le serveur n'a pas répondu (connexion coupée, conteneur arrêté ou en train de redémarrer).
- **Code `client`** : erreur dans la page elle-même ; recharger la page suffit en général.

Pour signaler un problème, recopiez le message avec son code et, s'il y en a une, la ligne du journal qui porte la référence.

Les dossiers que le NAS ajoute de lui-même dans le dossier des sauvegardes (`@eaDir` de l'indexation Synology, `#recycle`…) sont laissés tels quels : Stemma84 ne touche qu'à ses propres fichiers.

## Pour développer

Node.js 24 ou plus récent :

```
npm install
npm run dev:server     # API sur http://127.0.0.1:8484
npm run dev:web        # interface sur http://127.0.0.1:5173
```
