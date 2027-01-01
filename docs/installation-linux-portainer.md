# Installer sur un serveur Linux avec Portainer

*[English version](en/installation-linux-portainer.md)*

Pour un PC, une machine virtuelle, un serveur Proxmox ou un serveur loué, sous **Ubuntu** ou **Debian**. **Portainer** est une page web qui pilote Docker : après deux commandes à coller, tout se fait à la souris.

Sans Portainer, voir [En ligne de commande](#sans-portainer-en-ligne-de-commande), plus bas.

## Avant de commencer

- Une machine 64 bits (Intel, AMD ou ARM), avec 2 Go de mémoire de préférence.
- Un compte qui a le droit d'employer `sudo`.
- Si Docker a été installé par **snap** sous Ubuntu, retirez-le d'abord : Portainer ne le prend pas en charge.

> **Serveur loué, joignable d'Internet** : lisez d'abord [Serveur loué](#serveur-loué-ou-ouvert-sur-internet). Les étapes 2 et 4 y sont un peu différentes.

**Sous Proxmox** : une machine virtuelle Debian ou Ubuntu est le plus simple. Dans un conteneur LXC, activez l'option **Nesting** (**Options** → **Features**), sans quoi Docker ne démarre pas. Ensuite, les étapes sont les mêmes.

## Installer

### 1. Installer Docker

Ouvrez le Terminal (Ctrl+Alt+T), ou connectez-vous au serveur. Collez ces lignes, appuyez sur Entrée et donnez votre mot de passe Linux quand il est demandé (rien ne s'affiche pendant la frappe, c'est normal) :

```bash
sudo apt update && sudo apt install -y curl
curl -fsSL https://get.docker.com | sudo sh
```

### 2. Installer Portainer

Si vous l'avez déjà, passez à l'étape 4.

```bash
sudo docker volume create portainer_data
sudo docker run -d --name portainer --restart=always -p 9443:9443 -v /var/run/docker.sock:/var/run/docker.sock -v portainer_data:/data portainer/portainer-ce:lts
```

Puis affichez son **jeton d'installation** (« setup token »), demandé à l'étape suivante :

```bash
sudo docker logs portainer 2>&1 | grep setup_token
```

### 3. Ouvrir Portainer

Vous avez **5 minutes** à partir du démarrage de Portainer pour créer son compte.

1. Dans un navigateur, ouvrez `https://<adresse-de-la-machine>:9443` (sur la machine elle-même : `https://localhost:9443`). Le navigateur signale un certificat inconnu : c'est attendu, continuez.
2. Collez le jeton dans **Setup token**, choisissez un identifiant et un mot de passe d'au moins 12 caractères.
3. Passez la page **Edge Compute** (**Skip**) si elle s'affiche, puis **Get Started** et ouvrez l'environnement **local**.

**Trop tard ?** Redémarrez Portainer, puis relisez le jeton avec la commande de l'étape 2 (prenez le dernier affiché) :

```bash
sudo docker restart portainer
```

### 4. Créer la pile Stemma84

**Stacks** → **Add stack**. Nom : `stemma84`. Choisissez **Web editor**, collez le texte ci-dessous, puis **Deploy the stack** :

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

L'arbre et les images seront dans `/opt/stemma84/data`, les sauvegardes dans `/opt/stemma84/sauvegardes`. Les dossiers sont créés tout seuls. Pour mettre les sauvegardes sur un autre disque, ce qui est préférable, changez la partie gauche de la ligne qui finit par `:/backups`.

N'ajoutez pas de ligne `container_name` : un nom fixe peut empêcher Docker de remplacer le conteneur à la mise à jour.

### 5. Créer votre compte

1. Dans Portainer : **Containers** → le conteneur `stemma84` → **Logs**. Notez le **code d'installation**.
2. Ouvrez `http://<adresse-de-la-machine>:8484`, tapez le code et créez le **compte propriétaire**.

La suite est dans les [premiers pas](https://github.com/brice30/stemma84/wiki/Premiers-pas) : importer un GEDCOM, choisir l'individu principal, vérifier les sauvegardes.

## Changer le port ou une variable

**Stacks** → `stemma84` → **Editor**. Modifiez le texte, puis **Update the stack**. Vos données ne bougent pas.

- **Port** : changez le nombre de gauche dans `"8484:8484"` (par exemple `"8585:8484"`).
- **Variables** : ajoutez une ligne sous `environment`. La liste est dans [Réglages](installation.md#réglages).
- **Réseau** : pour rejoindre un réseau existant (celui de votre reverse proxy, par exemple), ajoutez `networks: [nom_du_reseau]` sous le service et, à la fin du texte, `networks: { nom_du_reseau: { external: true } }`.

## Mettre à jour

1. **Stacks** → `stemma84` → **Editor** → **Update the stack**.
2. Dans la fenêtre de confirmation, activez l'option qui retélécharge l'image (**Re-pull image**), puis confirmez. Sans elle, Portainer garde l'ancienne version.
3. Rechargez Stemma84 et vérifiez le numéro de version : sous l'écran de connexion, ou en haut à gauche une fois connecté.

Si votre version de Portainer ne montre pas cette option, ouvrez **Containers** → le conteneur `stemma84` → **Recreate**, qui la propose aussi.

Stemma84 fait une copie de la base avant de la modifier : voir [Revenir à la version précédente](installation.md#revenir-à-la-version-précédente).

## Serveur loué, ou ouvert sur Internet

Sur une machine joignable d'Internet, ne laissez ni Portainer ni Stemma84 ouverts à tous, et ne tapez aucun mot de passe de Stemma84 avant que son adresse soit en https. Le pare-feu `ufw` n'arrête pas les ports publiés par Docker : c'est l'adresse `127.0.0.1`, devant le port, qui les ferme.

**Portainer** (étape 2) : écrivez `-p 127.0.0.1:9443:9443` à la place de `-p 9443:9443`. Depuis votre ordinateur, ouvrez ensuite un passage vers le serveur, et laissez cette fenêtre ouverte :

```bash
ssh -L 9443:localhost:9443 <utilisateur>@<adresse-du-serveur>
```

Portainer est alors à `https://localhost:9443`, dans votre navigateur.

**Stemma84** (étape 4) : écrivez `"127.0.0.1:8484:8484"` à la place de `"8484:8484"`.

**Le https** : il faut un nom de domaine qui mène au serveur, et les ports 80 et 443 ouverts. Avec Caddy, qui obtient et renouvelle le certificat tout seul :

```bash
sudo apt install -y caddy
echo 'genealogie.example.org {
  reverse_proxy 127.0.0.1:8484
}' | sudo tee /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

Remplacez `genealogie.example.org` par votre nom de domaine. La deuxième commande remplace les réglages de Caddy : si vous l'employez déjà pour d'autres sites, ajoutez plutôt ces lignes à son fichier. Nginx Proxy Manager ou Traefik conviennent aussi.

Ouvrez enfin `https://genealogie.example.org`, créez le compte (étape 5) et répondez **Oui, c'est elle** au bandeau : voir [Accès depuis l'extérieur](installation.md#accès-depuis-lextérieur).

## Sans Portainer, en ligne de commande

Installez Docker (étape 1), puis :

```bash
mkdir -p ~/stemma84/data ~/stemma84/sauvegardes
cd ~/stemma84
curl -fsSLO https://raw.githubusercontent.com/brice30/stemma84/main/docker-compose.yml
sudo docker compose up -d
sudo docker compose logs
```

La dernière commande affiche le code d'installation. Ouvrez ensuite `http://<adresse-de-la-machine>:8484`.

Tous les réglages sont dans le fichier `docker-compose.yml`. Après une modification, relancez `sudo docker compose up -d`. Il désigne l'image par son adresse chez GitHub, `ghcr.io/brice30/stemma84` : c'est la même que `kr0nos84/stemma84`.

**Mettre à jour**, dans le même dossier :

```bash
sudo docker compose pull && sudo docker compose up -d
```

La première commande télécharge la dernière image, la seconde remplace le conteneur. Les dossiers `data` et `sauvegardes` ne sont pas touchés.

**Construire l'image soi-même** : clonez le dépôt et, dans `docker-compose.yml`, remplacez les lignes `image` et `pull_policy` par la section `build` donnée en commentaire, puis `sudo docker compose up -d --build`. Comptez 5 à 15 minutes ; les fichiers publics de l'Insee et de La Poste sont téléchargés au passage.

## En cas de problème

- **La page ne s'affiche pas** : dans **Containers**, vérifiez que le conteneur est en marche, et lisez ses **Logs**.
- **Le port est déjà pris** (« port is already allocated ») : changez le nombre de gauche, voir [plus haut](#changer-le-port-ou-une-variable).
- **Un conteneur nommé `xxxxxxxx_stemma84` reste après une mise à jour** : une ancienne version du fichier fixait le nom. Supprimez la ligne `container_name: stemma84`, retirez ce conteneur dans **Containers**, puis **Update the stack**. Vos données ne sont pas dans le conteneur.
- **Mot de passe perdu** : voir [Mot de passe perdu](installation.md#mot-de-passe-perdu).
- **Un message avec un code** : voir [En cas d'erreur](installation.md#en-cas-derreur).
