# Installer sur Windows

*[English version](en/installation-windows.md)*

Un seul fichier à lancer : il contient tout. C'est le plus simple pour essayer Stemma84, et il n'y a pas besoin de serveur.

## Avant de commencer

Le détail est dans [Prérequis](prerequis.md). L'essentiel :

- Un PC sous **Windows 10 ou 11**, 64 bits, Intel ou AMD.
- Pas besoin d'être administrateur, ni d'installer autre chose.
- À décider : travailler **seul sur ce PC**, ou **relié** à un serveur Stemma84 que vous avez déjà ([Synology](installation-synology.md) ou [Linux](installation-linux-portainer.md)). Ce choix se change plus tard.

## Installer

1. Ouvrez la [page des versions](https://github.com/brice30/stemma84/releases/latest) et téléchargez `Stemma84-Setup-<version>.exe`.
2. Lancez le fichier. Il n'est **pas signé** : Windows affiche « Windows a protégé votre ordinateur ». Vérifiez qu'il vient bien de la page des versions, puis cliquez sur **Informations complémentaires** et **Exécuter quand même**.
3. Gardez l'installation pour vous seul (choix proposé au départ), puis le dossier indiqué.
4. Page **Mode de travail** : choisissez **Seul sur ce PC** ou **Relié à mon serveur Stemma84**.
5. Terminez. Un raccourci « Stemma84 » est sur le bureau, et la dernière page propose de lancer l'application. Elle rappelle aussi, avec un lien, comment participer au projet ou le soutenir ; rien ne s'ouvre sans un clic.

![L'application, une fois l'arbre importé](images/fr/individus.webp)

## Premier lancement

### Seul sur ce PC

L'arbre s'ouvre directement : **ni compte à créer, ni mot de passe**. Rien ne passe par un service en ligne.

L'arbre est protégé par votre session Windows : toute personne qui l'utilise peut l'ouvrir. Mettez donc un mot de passe à Windows, et activez BitLocker si le PC peut être perdu ou volé. Une version plus ancienne demandait un mot de passe : il est retiré à la première ouverture.

- Saisir l'arbre directement, ou importer un fichier GEDCOM (écran **Import / export GEDCOM**) venu d'un autre logiciel ou d'une clé USB.
- Les sauvegardes automatiques se font sur le PC, dans le [dossier des données](application-windows.md#où-sont-les-données). Copiez-les de temps en temps sur un autre support (clé USB, disque externe) : si le disque du PC lâche, elles disparaissent avec lui.
- On peut relier l'application à un serveur plus tard : menu **Fichier → Mode de travail**. L'arbre du serveur remplace alors celui du PC, qui est d'abord sauvegardé. Pour garder les deux, créez d'abord un arbre vide dans **Réglages → Arbres** et reliez celui-là.

### Relié à mon serveur

1. Indiquer l'adresse du serveur, puis l'**identifiant et le mot de passe du navigateur** (compte de propriétaire, avec le code de double authentification s'il est actif). Il n'y a ni compte à créer ni clé à copier.
2. L'arbre et toutes les images sont copiés sur le PC. Cela peut prendre un moment s'il y a beaucoup d'images ; laissez l'application ouverte.
3. La fenêtre s'ouvre ensuite sur le serveur, où l'on se connecte une fois, comme dans le navigateur (cocher **Rester connecté** évite de recommencer).

Mettez le serveur dans la même version que l'application. Le mot de passe changé sur le serveur suit sur le PC à partir de la version 0.32.0 du serveur.

## Mettre à jour

Téléchargez l'installateur de la nouvelle version, fermez Stemma84, puis lancez-le. Les données restent en place, et le mode de travail aussi.

### Savoir si l'application est à jour

- **Toute seule** : au lancement, une fois par jour au plus, l'application regarde si une nouvelle version est parue. Elle ne le dit que s'il y en a une, et propose de la télécharger, de voir les nouveautés, d'y revenir plus tard ou d'ignorer cette version.
- **À la demande** : menu **Aide → Rechercher une mise à jour**, ou le bouton de **Réglages → À propos**.
- Pour couper la vérification automatique : décocher **Aide → Vérifier chaque jour**.

Rien ne s'installe sans vous : le fichier se télécharge dans le navigateur, et vous le lancez après avoir fermé Stemma84. L'application lit seulement le numéro de la dernière version sur GitHub ; elle n'envoie rien de votre arbre ni de votre compte. Sans connexion, la vérification est passée sans message.

## Sur un PC sans connexion Internet

L'installateur contient tout : l'application, son serveur, l'interface, le traitement des images et les catalogues de référence. Il ne télécharge rien, ni pendant l'installation ni ensuite.

1. Sur un PC connecté, télécharger `Stemma84-Setup-<version>.exe` et le copier sur une clé USB.
2. Sur le PC sans connexion, lancer le fichier depuis la clé (ou après l'avoir copié).
3. Hors ligne, Windows ne peut pas consulter SmartScreen : il affiche un avertissement (« éditeur inconnu » ou « SmartScreen est inaccessible »). Choisir **Exécuter** ou **Exécuter quand même**.

Rien d'autre n'est à installer : ni Node.js, ni Visual C++, ni .NET, ni navigateur.

## Installation silencieuse (sans questions)

Pour installer sans aucune fenêtre (plusieurs PC, script) :

```powershell
.\Stemma84-Setup-<version>.exe /S
```

Pour choisir le dossier, ajouter `/D=` en dernier, avec le chemin complet, sans guillemets même s'il contient des espaces :

```powershell
.\Stemma84-Setup-<version>.exe /S /D=C:\Programmes\Stemma84
```

Sans `/D=`, l'application va dans `%LOCALAPPDATA%\Programs\Stemma84`. Le raccourci du bureau est créé de même. Une mise à jour se fait par la même commande. Le mode de travail n'est pas demandé : l'application pose la question à son tout premier lancement.

## Désinstaller

**Paramètres** de Windows → **Applications** → **Applications installées** → **Stemma84** → **Désinstaller**. Votre arbre n'est **pas supprimé** : il reste dans `%APPDATA%\Stemma84\donnees`. Pour l'effacer aussi, supprimez ce dossier vous-même, après en avoir gardé une copie si besoin.

La suite (travail relié au serveur, emplacement des données, ce qui demande Internet) est dans [application-windows.md](application-windows.md).
