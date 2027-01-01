# Application Windows

*[English version](en/windows-app.md)*

L'application Windows met Stemma84 sur un PC. Elle s'emploie de deux façons :
- **seule** (autonome) : la base de données est sur le PC, sans serveur ;
- **reliée** à un serveur (NAS) : on travaille directement sur l'arbre du serveur, et, **sans connexion**, sur une copie qui est renvoyée au retour.

Le choix se fait à l'installation et se change ensuite dans le menu **Fichier → Mode de travail**. Aucune donnée n'est effacée par ce changement.

C'est la même interface et le même serveur que sur le NAS : rien à réapprendre. Les menus suivent la langue de Windows, puis celle choisie dans **Réglages → Affichage** (français ou anglais).

**L'installer, la mettre à jour, la lancer la première fois** : voir [Installer sur Windows](installation-windows.md).

![La même interface que sur un serveur](images/fr/individus.webp)

## Travailler relié au serveur

Le titre de la fenêtre dit toujours où l'on travaille : l'adresse du serveur, ou « copie de ce PC ».

- **Le serveur répond** : la fenêtre montre le serveur lui-même. Tout est enregistré directement chez lui, comme dans le navigateur ou sur la tablette. La copie du PC est mise à jour chaque minute, et une dernière fois à la fermeture.
- **Le serveur ne répond plus** : au bout d'une trentaine de secondes environ, l'application propose de **continuer sur la copie**. Ce qui était en cours de frappe et pas encore enregistré est perdu. Le même identifiant et le même mot de passe ouvrent la copie.
- **Le serveur répond de nouveau** : l'application propose de **reprendre sur le serveur** ; elle envoie d'abord vos modifications. Avec **Plus tard**, rien ne part encore ; elle le repropose à la prochaine coupure, au prochain lancement, ou par le menu.
- **Avant de partir sans connexion** : fermez l'application normalement (elle met la copie à jour), ou choisissez **Fichier → Travailler sur la copie de ce PC**. **Fichier → Travailler sur le serveur** fait l'inverse.

Une modification faite sur le serveur moins d'une minute avant une coupure peut manquer dans la copie ; elle n'est pas perdue, elle est toujours sur le serveur. Si un même champ a été modifié des deux côtés, la règle est celle de la [synchronisation](synchronisation.md) : la plus récente est gardée, l'autre est à revoir dans **Conflits**.

## Plusieurs arbres

L'application peut contenir plusieurs arbres indépendants, avec ou sans serveur : **Réglages → Arbres**, puis **Ajouter un arbre**. On passe de l'un à l'autre par la liste en haut de l'écran, et l'application rouvre le dernier utilisé. Chaque arbre a ses images et ses sauvegardes, et peut être relié à un serveur séparément des autres (un arbre seul, un autre synchronisé).

## Ce qui demande Internet

Tout le reste marche sans connexion. Seuls ces points en ont besoin :
- les **fonds de carte** de l'écran Lieux (OpenStreetMap, IGN) : hors ligne, le fond reste vide, un message le dit, et les lieux restent placés ;
- la **synchronisation** avec un serveur ;
- la **recherche de mise à jour** ;
- **Claude** (IA), qui travaille depuis Internet ;
- les liens vers les sites d'archives et le menu **Aide → Documentation en ligne** (l'aide de chaque écran, elle, est dans l'application).

## Où sont les données

Dans `%APPDATA%\Stemma84\donnees` :
- `stemma84.db` : la base ;
- `media\` : les images ;
- `arbres\<nom>\` : les autres arbres, chacun avec sa base et ses images ;
- `arbres-supprimes\` : les arbres supprimés, tant qu'on ne les efface pas ;
- les sauvegardes automatiques ;
- `stemma84.log` : le journal.

Le menu **Fichier** de l'application ouvre ce dossier et le journal. Désinstaller l'application **ne supprime pas** ce dossier.

## Fonctionnement

- L'application est faite avec Electron. Elle lance le serveur de Stemma84 dans un processus à part, sur un port libre de `127.0.0.1` : il n'est joignable que depuis le portable lui-même, pas depuis le réseau.
- La fenêtre affiche l'interface servie par ce serveur ou, en mode relié, celle du serveur distant. Les liens vers d'autres sites s'ouvrent dans le navigateur.
- Fermer la fenêtre arrête proprement le serveur, après un dernier échange en mode relié (30 secondes au plus).
- Le mode de travail est dans `%APPDATA%\Stemma84\mode.txt` (`alone` ou `server`). Le code du mode relié est dans `desktop/linked.cjs` et `desktop/main.cjs`.
- Les variables données au serveur sont les mêmes que dans Docker (voir [installation.md](installation.md)), plus six :
  - `STEMMA_DESKTOP=1` ajoute les adresses `/api/desktop/sync` ;
  - `STEMMA_MIGRATIONS_DIR` donne le dossier des migrations ;
  - `STEMMA_VERSION` donne la version ;
  - `STEMMA_CATALOGUES` donne le fichier des catalogues ;
  - `STEMMA_DESKTOP_MODE` donne le mode de travail ;
  - `STEMMA_DESKTOP_TOKEN` donne un secret tiré à chaque lancement, avec lequel l'application lance elle-même les échanges. Il ne permet rien d'autre.

## Fabriquer l'installateur

C'est fait automatiquement : à chaque envoi sur `main`, le travail « Application Windows » de la vérification GitHub fabrique l'installateur et le joint à la version `v<version>`.

À la main, sur un PC Windows avec Node.js 24, depuis la racine du projet :

```powershell
npm ci
npm run build --workspace @stemma84/web
npm run catalogues --workspace @stemma84/server
cd desktop
npm ci
npm run dist
```

L'installateur est écrit dans `desktop\release\`. `npm start` (dans `desktop\`) lance l'application sans l'installer.

Le dossier `desktop/` est à part des espaces de travail npm : Electron et l'outil de fabrication (electron-builder) n'alourdissent ni l'image Docker ni les tests. Le script `desktop/scripts/bundle.mjs` réunit le serveur en un seul fichier (esbuild), les migrations, l'interface construite et les catalogues dans `desktop/build/`.
