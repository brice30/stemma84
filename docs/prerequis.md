# Prérequis

*[English version](en/requirements.md)*

## 1. Une machine

Une seule suffit :

| Machine | Il faut | Guide |
|---|---|---|
| **PC Windows** | Windows 10 ou 11 | [Installer](installation-windows.md) |
| **NAS Synology** | DSM 7.2 et 1 Go de mémoire libre | [Installer](installation-synology.md) |
| **Serveur Linux** | Ubuntu ou Debian, et 2 Go de mémoire | [Installer](installation-linux-portainer.md) |

Elle doit être en 64 bits, comme presque toutes les machines récentes.

## 2. Un disque avec au moins 20 Go disponibles

Il doit contenir :

- l'installation ;
- la base de données ;
- les images d'actes et leurs sauvegardes : **au minimum 4 Go pour 1 000 images**.

Exemple réel : avec 1 800 images, les données occupent 3,7 Go et les sauvegardes 2,7 Go, sans compter l'installation. Si vous avez beaucoup plus d'images, prévoyez plus grand.

## 3. Pour l'IA, ou pour ouvrir l'arbre hors de chez vous

Rien de tout cela n'est utile si vous consultez l'arbre chez vous, sans IA.

- **Un nom de domaine**, par exemple `genealogie.example.org`.
- **Un certificat https** : il est **obligatoire pour l'IA**. Il est gratuit.
- **Un programme qui installe ce certificat** : déjà présent sur un Synology ; sous Linux, **Nginx Proxy Manager** (le plus simple) ou **Caddy**.
- **Les ports 80 et 443** de votre box, ouverts vers la machine.
- **Un téléphone** avec une application d'authentification, comme Google Authenticator.

Les étapes sont dans les guides : [Synology](installation-synology.md#ouvrir-le-nas-sur-internet), [Linux](installation-linux-portainer.md#serveur-loué-ou-ouvert-sur-internet).

> **Sans certificat**, une seule façon d'employer l'IA : l'application Claude d'un ordinateur, sur le même réseau que Stemma84. Voir [Travailler avec Claude](ia-mcp.md#2-brancher-claude).
