# Installation

> **Avant d'ouvrir le serveur sur Internet** : créez le compte propriétaire, activez la double authentification et déclarez votre reverse proxy (`STEMMA_TRUST_PROXY`). Voir [sauvegarde-et-securite.md](sauvegarde-et-securite.md).

Stemma84 est publié sous forme d'**image Docker toute prête**, fabriquée par GitHub à chaque nouvelle version : `ghcr.io/brice30/stemma84`, pour les processeurs Intel/AMD et ARM. Il suffit du fichier `docker-compose.yml` ; le code n'a pas besoin d'être copié.

## Synology (Container Manager)

1. **Préparer le dossier** : avec File Station, créez par exemple `docker/stemma84`, et dedans deux dossiers vides, `data` et `sauvegardes`. Sur Synology, Docker ne les crée pas tout seul (erreur « Bind mount failed: … does not exist »).
2. **Y mettre `docker-compose.yml`** : téléchargez-le depuis la page GitHub du projet (ouvrez le fichier, puis bouton **Download raw file**) et envoyez-le dans `docker/stemma84`.
3. **Régler le port si besoin** : si le port 8484 est déjà pris sur le NAS, ouvrez `docker-compose.yml` et changez seulement le nombre de gauche dans `"8484:8484"` (par exemple `"8585:8484"`).
4. **Créer le projet** : Container Manager → **Projet** → **Créer**.
   - Nom du projet : `stemma84` ;
   - Chemin : le dossier `docker/stemma84` ;
   - Source : **Utiliser le fichier docker-compose.yml existant** ;
   - Suivant, puis **Terminé**. L'image se télécharge, puis le serveur démarre.
5. **Ouvrir l'application** : `http://<adresse-du-NAS>:8484` depuis un ordinateur du réseau local, et créez le **compte propriétaire**.

Les données arrivent dans `docker/stemma84/data` (base et médias) et les sauvegardes dans `docker/stemma84/sauvegardes`. Pour mettre les sauvegardes sur un autre disque ou volume, remplacez `./sauvegardes` dans `docker-compose.yml` par le chemin complet, par exemple `/volume2/sauvegardes/stemma84`.

**Mettre à jour** : faites d'abord une sauvegarde depuis Réglages → Sauvegardes. Puis dans Container Manager → **Projet** → `stemma84` → **Action** → **Arrêt**, puis **Action** → **Créer** : la dernière image est téléchargée et le serveur redémarre. Les dossiers `data` et `sauvegardes` ne sont pas touchés. Le numéro de la version installée s'affiche en haut à gauche, à côté du nom Stemma84 ; si la page ouverte dans le navigateur est plus ancienne que le serveur, un bouton orange propose de la recharger.

**Quand une nouvelle version est-elle prête ?** Après chaque envoi sur GitHub, l'onglet **Actions** du dépôt montre la vérification en cours ; l'image est publiée quand tout est vert (comptez 15 à 30 minutes).

**Ancienne installation** (construite à partir du code copié sur le NAS) : remplacez simplement `docker-compose.yml` par le nouveau, puis **Action** → **Arrêt**, puis **Action** → **Créer**. Les autres fichiers du code peuvent être supprimés, sauf `data` et `sauvegardes`.

## Autre machine avec Docker (Proxmox, serveur loué, PC)

Dans un dossier contenant `docker-compose.yml` et deux dossiers `data` et `sauvegardes` :

```
docker compose up -d
```

L'application répond sur `http://<adresse-de-la-machine>:8484`. Mise à jour : `docker compose up -d` (l'image la plus récente est téléchargée à chaque fois).

**Construire soi-même à partir du code** : clonez le dépôt et, dans `docker-compose.yml`, remplacez les lignes `image` et `pull_policy` par la section `build` indiquée en commentaire, puis `docker compose up -d --build`. La construction prend 5 à 15 minutes et télécharge les fichiers publics de l'Insee et de La Poste pour les catalogues.

## Accès depuis l'extérieur

1. Configurez votre reverse proxy (celui de DSM : Panneau de configuration → Portail de connexion → Avancé → Proxy inversé ; ou Nginx Proxy Manager, Caddy, Traefik…) pour envoyer votre nom de domaine en **HTTPS** vers le port 8484 de la machine. N'ouvrez jamais le port 8484 directement sur Internet.
2. Dans `docker-compose.yml`, enlevez le `#` devant `STEMMA_TRUST_PROXY` et mettez l'adresse du proxy vue du conteneur. Avec le proxy de DSM, c'est en général la passerelle du réseau Docker du projet ; on la lit dans Container Manager → **Réseau** (colonne passerelle, par exemple `172.18.0.1`). Reconstruisez ou redémarrez le projet.
3. La double authentification devient alors obligatoire pour le compte propriétaire : préparez l'application d'authentification de votre téléphone.

## Droits des dossiers

Le serveur tourne dans le conteneur avec un utilisateur sans privilèges (`node`, numéro 1000). Au démarrage, le conteneur donne automatiquement à cet utilisateur les dossiers de données et de sauvegardes, même créés par Docker ou par DSM.

## Réglages

| Variable | Rôle | Défaut |
|---|---|---|
| `STEMMA_PORT` | port d'écoute | `8484` |
| `STEMMA_HOST` | interface d'écoute (`0.0.0.0` dans Docker) | `127.0.0.1` |
| `STEMMA_DATA_DIR` | dossier de la base et des médias | `data` (`/data` dans Docker) |
| `STEMMA_WEB_DIR` | dossier de l'interface compilée, servie à la racine | aucun (réglé dans Docker) |
| `STEMMA_BACKUP_DIR` | dossier des sauvegardes, de préférence sur un autre disque | `<données>/backups` |
| `STEMMA_BACKUP_TIME` | heure de la sauvegarde quotidienne (fuseau `TZ`) | `03:00` |
| `STEMMA_BACKUP_KEEP` | sauvegardes gardées : quotidiennes / hebdomadaires / mensuelles | `7/4/12` |
| `STEMMA_TRUST_PROXY` | adresse du reverse proxy (IP ou plage) dont les en-têtes sont crus | aucune |
| `STEMMA_REQUIRE_2FA` | double authentification obligatoire pour le propriétaire | `true` si un proxy est déclaré |
| `STEMMA_SESSION_DAYS` | durée de « rester connecté » sans visite | `30` |

## Premier lancement

Ouvrez l'adresse du serveur : l'application demande de créer le **compte propriétaire**. Il n'y a aucun mot de passe par défaut.

## Mot de passe perdu

Sur le serveur (la double authentification peut être coupée en même temps si le téléphone est perdu) :

```
docker exec -it stemma84 npm run reset-password -w @stemma84/server -- <identifiant> [--disable-2fa]
```

Un mot de passe provisoire s'affiche ; il faudra le changer à la connexion suivante.

Pour changer le port vu de l'extérieur du conteneur, modifiez seulement la partie gauche de `ports` dans `docker-compose.yml` (par exemple `"9000:8484"`).

## Pour développer

Node.js 24 ou plus récent :

```
npm install
npm run dev:server     # API sur http://127.0.0.1:8484
npm run dev:web        # interface sur http://127.0.0.1:5173
```
