# Premiers pas

De l'installation à un arbre utilisable, dans l'ordre.

*[English version](Getting-started)*

## 1. Installer

Vérifiez d'abord les [prérequis](Prérequis).

- **Sur un PC Windows** : [Installer sur Windows](Installer-sur-Windows). C'est le plus simple pour essayer, et tout marche sans Internet, sauf les fonds de carte et l'IA.
- **Sur un NAS Synology** : [Installer sur un NAS Synology](Installer-sur-Synology). **Sur un serveur Linux** : [Installer sur Linux avec Portainer](Installer-sur-Linux). L'arbre est alors accessible depuis un ordinateur, une tablette ou un téléphone.

On peut commencer sur le PC et [le relier à un serveur](Synchroniser-un-portable) plus tard. Attention : l'arbre du serveur remplace alors celui du PC.

## 2. Créer le compte propriétaire

À la première ouverture, Stemma84 demande un identifiant et un mot de passe. Il n'y a aucun mot de passe par défaut. Sur un serveur, il demande aussi le **code d'installation**, affiché dans le journal du conteneur et dans le fichier `code-installation.txt` du dossier des données. L'application Windows seule sur un PC s'ouvre sans compte ni mot de passe : passez à la suite. Si le serveur doit être ouvert sur Internet, lisez d'abord [Sauvegardes et sécurité](Sauvegardes-et-sécurité).

## 3. Faire entrer votre arbre

- **Vous avez déjà un arbre** : exportez-le en GEDCOM depuis votre logiciel, puis **Outils → Import / export GEDCOM**. Voir [Import et export GEDCOM](Import-et-export-GEDCOM).
- **Vous partez de zéro** : **Individus → Nouvelle personne**, puis ajoutez les parents, conjoints et enfants depuis sa fiche.

![L'écran d'import](../images/fr/gedcom.webp)

## 4. Choisir l'individu principal

C'est la personne dont on compte les ancêtres, en général vous. Sur l'**Accueil**, tuile **Ancêtres**, cliquez sur **Choisir l'individu principal…**. Les numéros Sosa, les générations et le tableau de bord en dépendent.

![Les ancêtres de l'individu principal, en éventail](../images/fr/arbre-eventail.webp)

## 5. Faire le tour de ce qui a été importé

1. L'**Accueil** montre les chiffres ; un clic sur l'un d'eux ouvre les personnes concernées.
2. **Outils → Contrôle des données** signale les dates impossibles et les doublons. Voir [Le contrôle des données](Le-contrôle-des-données).
3. **Lieux** place les communes sur la carte. Voir [Les lieux et la carte](Les-lieux-et-la-carte).

![Le contrôle des données après un import](../images/fr/controle.webp)

## 6. Travailler vos sources

1. Sur la fiche d'une personne, cliquez sur **Modifier**, puis ajoutez une source à un événement et déposez l'image de l'acte.
2. Notez ce qui reste à trouver dans **Suivi → Recherches**. Voir [Les recherches à faire](Les-recherches-à-faire).

![Un acte saisi à côté de son image](../images/fr/saisir-un-acte.webp)

## 7. Vérifier les sauvegardes

Elles se font seules chaque jour. Gardez-en une copie sur un autre disque, et regardez de temps en temps la tuile **Sauvegarde** de l'accueil. Voir [Les sauvegardes](Les-sauvegardes).

![Les sauvegardes](../images/fr/sauvegardes.webp)
