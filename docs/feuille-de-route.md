# Feuille de route

## Phase 1 : fondations *(en cours)*

- [x] Dépôt, licence, règles de contribution
- [x] Modèle de données et schéma de la base
- [x] Règles de nommage des médias, avec tests
- [x] Serveur minimal (santé, base, migrations) et interface minimale
- [x] Image Docker, port réglable
- [x] GEDCOM de test fictif reproduisant un export Heredis
- [x] Catalogues de référence livrés à l'installation (communes, prénoms, pays, métiers)
- [ ] Publication sur GitHub

## Phase 2 : le cœur (modules indépendants, menés en parallèle)

À faire **en premier**, avant tout accès depuis Internet (voir [sauvegarde-et-securite.md](sauvegarde-et-securite.md)) :

- [x] **Sauvegardes** : quotidienne automatique, avant chaque opération risquée, à la demande, archive téléchargeable chiffrable, restauration, alerte en cas d'échec.
- [x] **Comptes et connexion** : compte propriétaire au premier lancement, mots de passe protégés, double authentification avec codes de secours, sessions, protection contre les essais de mots de passe, en-têtes de sécurité, journal d'activité.
- [x] **Préférences** de l'arbre (comme Heredis), contrôles de cohérence, définition de l'événement complet, exceptions de majuscules.

Puis :

- **GEDCOM** : lecture et écriture 5.5.1, dates (y compris républicaines), conservation des balises inconnues, rapport d'import, détection des doublons.
- **Médias** : ajout de fichiers, renommage, empreinte, rattachement automatique d'un dossier existant à partir des noms de fichiers.
- **Individus et arbre** : fiche, bandeau d'état (saisi / sourcé) mis à jour en direct, arbre navigable (clic : centrer, double-clic : ouvrir).
- **Sources et transcriptions** : saisie, visionneuse d'image à côté du texte.
- **Tableau de bord et statistiques** : tuiles et graphiques (voir [interface.md](interface.md)).
- **Recherches et corrections** : tableaux triables et filtrables, création automatique des recherches pour les événements non sourcés.

## Phase 3 : partage, hors ligne et IA

- Comptes éditeur et lecteur, liens de partage, masquage des personnes vivantes par le serveur.
- Restauration d'une archive téléchargée depuis l'interface ; écran des jetons d'accès pour l'IA.
- Synchronisation et application Windows hors ligne.
- Serveur MCP pour travailler avec Claude.
- Interface en anglais.
