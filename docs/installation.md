# Installation

> **Avant d'ouvrir le serveur sur Internet** : créez le compte propriétaire, activez la double authentification et déclarez votre reverse proxy (`STEMMA_TRUST_PROXY`). Voir [sauvegarde-et-securite.md](sauvegarde-et-securite.md).

Stemma84 n'est pas encore publié sous forme d'image toute prête : Docker la construit à partir du code, au premier lancement. Comptez 5 à 15 minutes selon la machine ; la construction télécharge aussi les fichiers publics de l'Insee et de La Poste pour les catalogues (communes, prénoms…), il faut donc un accès à Internet.

## Synology (Container Manager)

1. **Récupérer le code** : sur la page GitHub du projet, bouton **Code** → **Download ZIP**. Décompressez-le.
2. **Le copier sur le NAS** : avec File Station, créez par exemple `docker/stemma84` et envoyez-y le contenu décompressé (le fichier `docker-compose.yml` doit se trouver directement dans `docker/stemma84`).
3. **Créer les dossiers de données** : dans `docker/stemma84`, créez deux dossiers vides, `data` et `sauvegardes`. Sur Synology, Docker ne les crée pas tout seul (erreur « Bind mount failed: … does not exist »).
4. **Régler le port si besoin** : si le port 8484 est déjà pris sur le NAS, ouvrez `docker-compose.yml` et changez seulement le nombre de gauche dans `"8484:8484"` (par exemple `"8585:8484"`).
5. **Créer le projet** : Container Manager → **Projet** → **Créer**.
   - Nom du projet : `stemma84` ;
   - Chemin : le dossier `docker/stemma84` ;
   - Source : **Utiliser le fichier docker-compose.yml existant** ;
   - Suivant, puis **Terminé**. La construction démarre ; suivez-la dans le journal du projet.
6. **Ouvrir l'application** : `http://<adresse-du-NAS>:8484` depuis un ordinateur du réseau local, et créez le **compte propriétaire**.

Les données arrivent dans `docker/stemma84/data` (base et médias) et les sauvegardes dans `docker/stemma84/sauvegardes`. Pour mettre les sauvegardes sur un autre disque ou volume, remplacez `./sauvegardes` dans `docker-compose.yml` par le chemin complet, par exemple `/volume2/sauvegardes/stemma84`.

**Mettre à jour** : remplacez les fichiers du dossier par ceux de la nouvelle version (sans toucher à `data` ni à `sauvegardes`), puis dans le projet : **Action** → **Construire**. Faites d'abord une sauvegarde depuis Réglages → Sauvegardes.

## Autre machine avec Docker (Proxmox, serveur loué, PC)

```
git clone https://github.com/brice30/stemma84.git
cd stemma84
docker compose up -d --build
```

L'application répond sur `http://<adresse-de-la-machine>:8484`. Mise à jour : `git pull` puis `docker compose up -d --build`.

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
