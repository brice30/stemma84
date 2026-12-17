# Installation

> **Important** : tant que les comptes ne sont pas disponibles, ne pas ouvrir le serveur sur Internet. Voir [sauvegarde-et-securite.md](sauvegarde-et-securite.md).

> Le projet est en construction : ces instructions décrivent l'installation du squelette actuel.

## Avec Docker (Synology, Proxmox, serveur loué)

1. Récupérez le dépôt sur la machine (ou copiez-le sur le NAS).
2. Dans le dossier du dépôt :

   ```
   docker compose up -d --build
   ```

3. L'application répond sur le port **8484** de la machine : `http://<adresse-de-la-machine>:8484`.
4. Les données (base et médias) sont dans le dossier `data/` à côté de `docker-compose.yml`. **Sauvegardez ce dossier.**

### Synology

Dans **Container Manager** → **Projet** → **Créer**, choisissez le dossier du dépôt et le fichier `docker-compose.yml`, puis lancez le projet.

### Proxmox

Dans une VM ou un conteneur LXC où Docker est installé, suivez les étapes générales ci-dessus.

### Accès depuis l'extérieur

Configurez votre reverse proxy (celui de DSM, Nginx Proxy Manager, Caddy, Traefik…) pour envoyer votre nom de domaine en HTTPS vers le port 8484 de la machine. N'exposez jamais le port 8484 directement sur internet sans HTTPS.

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
