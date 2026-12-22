# Application Windows

L'application Windows met Stemma84 sur un portable, pour travailler **sans connexion** puis [synchroniser](synchronisation.md) avec le serveur. C'est la même interface et le même serveur que sur le NAS : rien à réapprendre.

## Installer

1. Ouvrir la page des versions du dépôt : <https://github.com/brice30/stemma84/releases>.
2. Télécharger `Stemma84-Setup-<version>.exe` dans la dernière version.
3. Le lancer. L'installateur n'est **pas signé** : Windows affiche « Windows a protégé votre ordinateur ». Cliquer sur **Informations complémentaires** puis **Exécuter quand même**.
4. L'installation se fait pour l'utilisateur courant (pas besoin d'être administrateur). Un raccourci « Stemma84 » est créé sur le bureau.

Pour mettre à jour, on télécharge et on lance l'installateur de la nouvelle version. Les données restent en place.

## Premier lancement

1. L'application demande de **créer un compte**, comme sur un serveur neuf. Ce compte local protège l'arbre si le portable est perdu ou volé ; choisissez un vrai mot de passe.
2. Réglages → **Synchronisation** : coller l'adresse du serveur et la clé de ce portable (voir [synchronisation.md](synchronisation.md), « Relier un portable »).
3. L'arbre et toutes les images sont copiés. Cela peut prendre un moment s'il y a beaucoup d'images.

Il faut ensuite que la version du serveur sache synchroniser (0.18.0 ou plus récente).

## Où sont les données

Dans `%APPDATA%\Stemma84\donnees` :
- `stemma84.db` : la base ;
- `medias\` : les images ;
- les sauvegardes automatiques ;
- `stemma84.log` : le journal.

Le menu **Fichier** de l'application ouvre ce dossier et le journal. Désinstaller l'application **ne supprime pas** ce dossier.

## Fonctionnement

- L'application est faite avec Electron. Elle lance le serveur de Stemma84 dans un processus à part, sur un port libre de `127.0.0.1` : il n'est joignable que depuis le portable lui-même, pas depuis le réseau.
- La fenêtre affiche l'interface servie par ce serveur. Les liens vers d'autres sites s'ouvrent dans le navigateur.
- Fermer la fenêtre arrête proprement le serveur.
- Les variables données au serveur sont les mêmes que dans Docker (voir [installation.md](installation.md)), plus quatre :
  - `STEMMA_DESKTOP=1` ajoute les adresses `/api/desktop/sync` ;
  - `STEMMA_MIGRATIONS_DIR` donne le dossier des migrations ;
  - `STEMMA_VERSION` donne la version ;
  - `STEMMA_CATALOGUES` donne le fichier des catalogues.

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
