# Sauvegardes et sécurité des accès

Un arbre représente des années de recherches : il ne doit jamais pouvoir être perdu, et il contient des données sur des personnes vivantes, qui ne doivent être vues que par ceux à qui on les montre.

> **État** : sauvegardes et connexion sont en place (version 0.1.0). Avant d'ouvrir le serveur sur Internet, déclarer le reverse proxy (`STEMMA_TRUST_PROXY`) : la double authentification devient alors obligatoire pour le propriétaire. Restent à venir : comptes éditeur et lecteur, liens de partage, jetons pour l'IA (interface), et la restauration d'une archive depuis l'interface.

## Sauvegardes

### Automatiques

- **Chaque jour**, à une heure réglable (3 h par défaut), le serveur fait une copie complète et cohérente de la base, même pendant qu'on s'en sert (commande SQLite `VACUUM INTO`, qui ne bloque pas le travail).
- **Les médias** sont sauvegardés en même temps, de façon incrémentale : seuls les fichiers nouveaux ou modifiés sont copiés, reconnus par leur empreinte SHA-256.
- **Avant chaque opération risquée**, une copie est faite automatiquement : import GEDCOM, fusion de personnes ou de sources, remplacement dans un dictionnaire, suppression en masse, restauration, mise à jour de l'application.
- **Conservation** : 7 sauvegardes quotidiennes, 4 hebdomadaires, 12 mensuelles (réglable). Les plus anciennes sont effacées automatiquement.
- **Dossier de destination réglable** (`STEMMA_BACKUP_DIR`), à placer de préférence sur un autre disque que les données. Sur un Synology, ce dossier peut ensuite être envoyé hors de la maison par Hyper Backup : une sauvegarde qui reste dans le même appareil ne protège ni du vol, ni de l'incendie.
- **Contrôle** : chaque sauvegarde est relue et vérifiée après écriture. Un échec s'affiche dans l'application (bandeau d'alerte), pas seulement dans un journal ; si aucune sauvegarde n'a réussi depuis plus de 48 h, l'alerte reste visible.

### À la demande

- **« Sauvegarder maintenant »**, dans les réglages et dans le menu Fichier.
- **« Télécharger une sauvegarde complète »** : une archive `.tar` (lisible par 7-Zip, Windows, macOS, Linux, sans limite de taille) contenant la base, les médias sous leur nom habituel, un manifeste avec les empreintes de chaque fichier et un mode d'emploi. Elle peut être **chiffrée par un mot de passe** (AES-256-GCM, fichier `.tar.chiffre`), utile pour la garder sur une clé USB ou un cloud ; on la déchiffre avec `npm run decrypt-backup -w @stemma84/server -- <fichier>`.
- **Export GEDCOM** à tout moment : ce n'est pas une sauvegarde complète (il ne contient ni les médias ni tout ce que Stemma84 sait), mais c'est une copie lisible par tous les logiciels de généalogie.

### Restauration

- Depuis l'application (propriétaire seulement) : liste des sauvegardes avec date, taille et nombre de personnes, puis « Restaurer ».
- Avant de restaurer, l'état actuel est lui-même sauvegardé : une restauration peut toujours être annulée.
- Une archive téléchargée peut être restaurée sur une autre installation (changement de NAS, passage sur un serveur loué) : serveur arrêté, remplacer `stemma84.db` et le dossier `media` par ceux de l'archive (mode d'emploi dans l'archive). La restauration d'une archive depuis l'interface viendra plus tard.
- Les médias absents de la sauvegarde restaurée ne sont jamais effacés : ils sont déplacés dans un dossier `media-retires-<date>`.
- **Test de restauration** : un bouton vérifie qu'une sauvegarde se relit entièrement sans rien remplacer.

### Application Windows hors ligne

La copie locale du portable est elle-même sauvegardée sur le portable, et le serveur garde l'historique des modifications synchronisées : un portable perdu ne fait perdre que ce qui n'a jamais été synchronisé.

## Sécurité des accès

### Comptes

- **Au premier lancement**, l'application demande de créer le compte propriétaire. Il n'existe **aucun mot de passe par défaut**.
- **Rôles** : propriétaire (tout, y compris réglages, comptes, sauvegardes), éditeur (saisie), lecteur (consultation).
- **Mots de passe** : 12 caractères minimum, jamais stockés en clair (empreinte `scrypt` avec sel), comparés en temps constant.
- **Double authentification (TOTP)** avec une application comme Google Authenticator ou celle intégrée au gestionnaire de mots de passe ; fortement recommandée, et exigée pour le propriétaire dès que le serveur est accessible depuis Internet. Des codes de secours sont fournis à l'activation.
- **Mot de passe oublié** : pas d'envoi par courriel (pas de serveur de messagerie à configurer) ; le propriétaire réinitialise le compte d'un membre, et le propriétaire lui-même le fait par une commande sur le serveur (voir [installation.md](installation.md)).
- **Changer de mot de passe** déconnecte les autres appareils.

### Connexion

- **Sessions** dans des cookies `HttpOnly`, `Secure`, `SameSite=Strict`, qui expirent après inactivité (réglable, 30 jours par défaut avec « rester connecté »). La liste des appareils connectés est visible et chaque session peut être fermée à distance.
- **Contre les essais de mots de passe** : après 5 échecs, attente croissante pour ce compte et cette adresse IP ; les échecs sont journalisés.
- **Protection CSRF** sur toutes les requêtes qui modifient des données.

### Partage avec la famille

- Par **compte lecteur**, ou par **lien de partage** en lecture seule, avec date d'expiration, révocable à tout moment.
- Les **personnes vivantes** (pas de décès, nées il y a moins de 100 ans) et les **fiches, sources, médias et notes privés** sont retirés **par le serveur** avant d'envoyer quoi que ce soit au lecteur : ils ne sont pas simplement cachés par l'affichage.

### Accès de l'IA (MCP)

- Par **jeton personnel**, créé par le propriétaire, révocable, avec une portée : lecture seule, ou lecture et propositions de modification.
- Les jetons sont stockés sous forme d'empreinte et ne sont montrés qu'une fois, à leur création.

### Le serveur

- **HTTPS** : assuré par le reverse proxy (celui du Synology, Nginx Proxy Manager, Caddy, Traefik…). L'application ne fait confiance aux en-têtes du proxy (`X-Forwarded-For`, `X-Forwarded-Proto`) que si on le lui indique (`STEMMA_TRUST_PROXY`), sinon un attaquant pourrait se faire passer pour une autre adresse.
- **Écoute** sur `127.0.0.1` par défaut hors Docker : rien n'est exposé sans le décider.
- **En-têtes de sécurité** : politique de contenu (CSP), interdiction d'affichage dans un cadre, HSTS derrière HTTPS. Seules exceptions : les images des fonds de carte, chargées depuis `tile.openstreetmap.org` et `data.geopf.fr` (IGN) ; ces services voient la zone de carte affichée, jamais les données de l'arbre.
- **Envois de fichiers** : taille limitée, type vérifié sur le contenu et pas seulement sur l'extension, noms nettoyés ; aucun chemin fourni par le navigateur n'est utilisé tel quel (pas de sortie du dossier des médias).
- **Journal d'activité** : connexions, échecs, création de comptes et de jetons, sauvegardes, restaurations, et toutes les modifications (table `change_log`), consultable par le propriétaire.
- **Dépendances** : `npm audit` à chaque version ; aucune version n'est annoncée prête si une faille connue reste ouverte.
- **Le conteneur** tourne avec un utilisateur sans privilèges (déjà le cas).

## Réglages

| Variable | Rôle | Défaut |
|---|---|---|
| `STEMMA_BACKUP_DIR` | dossier des sauvegardes | `<données>/backups` |
| `STEMMA_BACKUP_TIME` | heure de la sauvegarde quotidienne | `03:00` |
| `STEMMA_BACKUP_KEEP` | conservation quotidienne / hebdomadaire / mensuelle | `7/4/12` |
| `STEMMA_TRUST_PROXY` | adresse du reverse proxy autorisé | aucune |
| `STEMMA_SESSION_DAYS` | durée de « rester connecté » | `30` |
| `STEMMA_REQUIRE_2FA` | double authentification obligatoire pour le propriétaire | `true` si un proxy est déclaré |
