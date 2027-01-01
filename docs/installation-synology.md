# Installer sur un NAS Synology

*[English version](en/installation-synology.md)*

Tout se fait à la souris dans **Container Manager** : ni fichier à écrire, ni ligne de commande, ni SSH. Comptez une dizaine de minutes.

## Avant de commencer

Le détail est dans [Prérequis](prerequis.md). L'essentiel :

- Un NAS sous **DSM 7.2** ou plus récent, Intel, AMD ou ARM 64 bits, avec le paquet **Container Manager** (Centre de paquets).
- Un compte administrateur du NAS.
- Environ 1 Go de mémoire libre, et la place de vos images d'actes.

> Stemma84 s'installe ici en **conteneur simple**. N'utilisez pas l'onglet **Projet** de Container Manager : il laisse parfois derrière lui des conteneurs en double.

## Installer

### 1. Préparer les dossiers

Dans **File Station**, ouvrez le dossier partagé `docker`, créez-y `stemma84`, puis deux dossiers vides à l'intérieur :

- `data` : l'arbre et les images ;
- `sauvegardes` : les sauvegardes.

### 2. Télécharger l'image

Container Manager → **Registre** → cherchez `kr0nos84/stemma84` → **Télécharger**, étiquette `latest`.

### 3. Créer le conteneur

Onglet **Image** → choisissez `kr0nos84/stemma84:latest` → **Exécuter**. Réglez ensuite, page après page :

| Réglage | Valeur |
|---|---|
| Nom du conteneur | `stemma84` |
| Activer le redémarrage automatique | coché |
| Activer la limitation des ressources | recommandé, mémoire `1024` Mo |
| Port | port local `8484`, port du conteneur `8484` |
| Volume : `docker/stemma84/data` | `/data` |
| Volume : `docker/stemma84/sauvegardes` | `/backups` |
| Environnement | rien à ajouter ; `TZ` vaut déjà `Europe/Paris` |
| Réseau | `bridge` |

- **Port** : **tapez** le port local. Laissé sur « Auto », Container Manager en choisit un au hasard (`32768` par exemple) et l'application ne répond pas à l'adresse attendue. Si `8484` est déjà pris, mettez-en un autre, par exemple `8585`.
- **Mémoire** : la limite évite que le conteneur prenne la mémoire des autres applications du NAS. Stemma84 s'y adapte ([détail](installation.md#mémoire-et-images-dactes)). D'après Synology, cette limitation, une fois activée à la création, ne peut plus être désactivée ; sa valeur, elle, se change.
- **Volumes** : sans le dossier monté sur `/data`, l'arbre serait perdu à la première mise à jour. Vérifiez-le avant de terminer.

Terminez : le conteneur démarre.

### 4. Créer votre compte

1. Ouvrez `http://<adresse-du-NAS>:8484` depuis un ordinateur du réseau local.
2. Recopiez le **code d'installation**. Il est dans `docker/stemma84/data/code-installation.txt` (File Station), et dans le journal du conteneur : **Conteneur** → `stemma84` → **Détails** → **Journal**.
3. Choisissez l'identifiant et le mot de passe du **compte propriétaire**.

La suite est dans les [premiers pas](https://github.com/brice30/stemma84/wiki/Premiers-pas) : importer un GEDCOM, choisir l'individu principal, vérifier les sauvegardes.

## Changer le port, le réseau ou une variable

Onglet **Conteneur** → `stemma84` → **Action** → **Arrêter**, puis **Action** → **Modifier** (**Paramètres** sur certaines versions) : port local, réseau, limite de mémoire, dossiers et variables. Enregistrez, puis **Démarrer**. Vos données ne bougent pas.

- Le **port local** est celui qu'on tape dans le navigateur ; le port du conteneur reste `8484`.
- Avec le réseau **`host`**, il n'y a pas de correspondance de ports : le conteneur écoute directement sur le NAS. Pour en changer, réglez la variable `STEMMA_PORT` (par exemple `8585`).
- Toutes les variables possibles : [Réglages](installation.md#réglages).

## Mettre à jour

1. Onglet **Image** : « Mise à jour disponible » s'affiche à côté de `kr0nos84/stemma84`. Cliquez dessus, ou **Action** → **Mettre à jour**, et confirmez.
2. Container Manager télécharge la nouvelle image et recrée le conteneur avec les mêmes réglages.
3. Rechargez Stemma84 et vérifiez le numéro de version : sous l'écran de connexion, ou en haut à gauche une fois connecté.

Stemma84 fait une copie de la base avant de la modifier : voir [Revenir à la version précédente](installation.md#revenir-à-la-version-précédente).

### Stemma84 demande de créer un compte après une mise à jour

Ne le créez pas. L'arbre n'est pas effacé : le conteneur ne trouve plus son dossier de données et démarre sur une base vide.

1. Arrêtez le conteneur, puis **Action** → **Modifier**, volumes.
2. Vérifiez que `docker/stemma84/data` est monté sur `/data`, et `docker/stemma84/sauvegardes` sur `/backups`. Corrigez si besoin.
3. Redémarrez.

Quand le dossier des sauvegardes est bien relié mais pas celui des données, l'écran de création du compte le signale en rouge.

## Ouvrir le NAS sur Internet

À faire seulement si vous voulez ouvrir l'arbre hors de chez vous, ou y brancher Claude. Il faut un nom de domaine qui mène à votre box, et le port 443 de la box redirigé vers le NAS. **N'ouvrez jamais le port 8484 sur Internet.**

1. **Certificat** : Panneau de configuration → **Sécurité** → **Certificat** → ajoutez un certificat Let's Encrypt pour votre nom de domaine.
2. **Proxy inversé** : Panneau de configuration → **Portail de connexion** → **Avancé** → **Proxy inversé** → **Créer** :

   | | Source | Destination |
   |---|---|---|
   | Protocole | HTTPS | HTTP |
   | Nom d'hôte | `genealogie.example.org` | `localhost` |
   | Port | `443` | `8484` |

3. De retour dans **Certificat**, bouton des paramètres : donnez à `genealogie.example.org` le certificat créé.
4. Ouvrez `https://genealogie.example.org` avec le compte propriétaire et répondez **Oui, c'est elle** au bandeau. La double authentification devient alors obligatoire pour ce compte. Le détail est dans [Accès depuis l'extérieur](installation.md#accès-depuis-lextérieur).

## Venir d'une installation en projet

Jusqu'à la version 0.6.0, Stemma84 s'installait en **projet**. Pour passer au conteneur simple :

1. **Projet** → `stemma84` → **Arrêter**, puis **Action** → **Supprimer**. Ne cochez aucune case qui propose d'effacer des fichiers : le dossier `docker/stemma84` doit rester.
2. Onglet **Conteneur** : supprimez les conteneurs restants dont le nom contient `stemma84` (par exemple `xxxxxxxx_stemma84`). Vos données ne sont pas dans les conteneurs.
3. Reprenez [l'installation](#2-télécharger-limage) à l'étape 2, avec les **mêmes dossiers** `data` et `sauvegardes` : Stemma84 retrouve l'arbre, les comptes et les sauvegardes. Le fichier `docker-compose.yml` du dossier ne sert plus et peut être supprimé.

## En cas de problème

- **La page ne s'affiche pas** : vérifiez que le conteneur est en marche et que le port local est bien celui de l'adresse. Si le pare-feu de DSM est activé, autorisez ce port sur le réseau local.
- **Mot de passe perdu** : voir [Mot de passe perdu](installation.md#mot-de-passe-perdu), sans SSH.
- **Un message avec un code** : voir [En cas d'erreur](installation.md#en-cas-derreur).
