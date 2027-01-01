# Sauvegardes et sécurité des accès

*[English version](en/backups-and-security.md)*

Un arbre représente des années de recherches : il ne doit jamais pouvoir être perdu, et il contient des données sur des personnes vivantes, qui ne doivent être vues que par ceux à qui on les montre.

> Avant de mettre le serveur sur Internet, ouvrez-le en https et confirmez son adresse dans le bandeau qui s'affiche (ou déclarez le reverse proxy, `STEMMA_TRUST_PROXY`) : la double authentification devient alors obligatoire pour le propriétaire.

## Sauvegardes

![Réglages → Sauvegardes](images/fr/sauvegardes.webp)

### Automatiques

- **Chaque jour**, à une heure réglable (3 h par défaut), le serveur fait une copie complète et cohérente de la base, même pendant qu'on s'en sert (commande SQLite `VACUUM INTO`, qui ne bloque pas le travail).
- **Les médias** sont sauvegardés en même temps, de façon incrémentale : seuls les fichiers nouveaux ou modifiés sont copiés, reconnus par leur empreinte SHA-256. Les copies déjà rangées sont relues ; une copie abîmée est refaite, et signalée par un avertissement sur la sauvegarde.
- **Complète ou légère** : l'interrupteur **Sauvegarde complète** (**Réglages → Sauvegardes**, activé au départ, propre à chaque arbre) peut être désactivé pour ne plus garder les images en double. L'original sert alors de copie : il est relu chaque nuit, et mis de côté dans les sauvegardes s'il est effacé ou remplacé depuis Stemma84. En contrepartie, le dossier des sauvegardes ne contient plus les images : une panne du disque des données, ou un fichier effacé à la main, ne se rattrape qu'avec une sauvegarde complète téléchargée. Si Hyper Backup ou un autre outil copie vos sauvegardes hors de la maison, il doit alors copier aussi le dossier des données.
- **Avant chaque opération risquée**, une copie est faite automatiquement : import GEDCOM, fusion de personnes ou de sources, remplacement dans un dictionnaire, suppression en masse, restauration. Pour les fusions, remplacements et suppressions en masse, qui s'annulent aussi dans l'Historique, une sauvegarde de moins d'une heure suffit ; si elle échoue, l'opération se fait quand même et le bandeau d'alerte s'affiche.
- **Avant une mise à jour de l'application**, la base seule est copiée, sans les images, dans `avant-mise-a-jour` du dossier de données. Les 3 dernières copies sont gardées. Elles ne figurent pas dans la liste des sauvegardes : on les remet à la main (voir [installation.md](installation.md#revenir-à-la-version-précédente)).
- **Conservation** : 7 sauvegardes quotidiennes, 4 hebdomadaires, 12 mensuelles (réglable), les 10 dernières faites avant une opération et les 3 dernières faites avant une restauration. Les plus anciennes sont effacées automatiquement. Celles faites à la demande et les archives importées restent.
- **Verrou** : une sauvegarde verrouillée (**Réglages → Sauvegardes**, « Verrouiller ») n'est jamais effacée automatiquement, et doit être déverrouillée avant d'être supprimée. Elle ne prend la place d'aucune autre.
- **Espace disque** : **Réglages → Espace disque** montre la place libre, en Go et en pourcentage, sur le disque des données et sur celui des sauvegardes s'il est différent. Un bandeau prévient le propriétaire : orange sous 10 % et 50 Go libres, rouge sous 5 % et 10 Go.
- **Dossier de destination réglable** (`STEMMA_BACKUP_DIR`), à placer de préférence sur un autre disque que les données. Sur un Synology, ce dossier peut ensuite être envoyé hors de la maison par Hyper Backup : une sauvegarde qui reste dans le même appareil ne protège ni du vol, ni de l'incendie.
- **Contrôle** : chaque sauvegarde est relue et vérifiée après écriture. Un échec s'affiche dans l'application (bandeau d'alerte), pas seulement dans un journal ; si aucune sauvegarde n'a réussi depuis plus de 48 h, l'alerte reste visible.

### À la demande

- **Sauvegarder maintenant**, dans **Réglages → Sauvegardes**.
- **Télécharger une sauvegarde complète** : une archive `.tar` (lisible par 7-Zip, Windows, macOS, Linux, sans limite de taille) contenant la base, les médias sous leur nom habituel, un manifeste avec les empreintes de chaque fichier et un mode d'emploi. Elle peut être **chiffrée par un mot de passe** de 12 caractères au moins (AES-256-GCM, fichier `.tar.chiffre`), utile pour la garder sur une clé USB ou un cloud ; on la déchiffre avec `npm run decrypt-backup -w @stemma84/server -- <fichier>`.
- **Rappel** : l'accueil propose au propriétaire de télécharger une sauvegarde complète quand la dernière date de plus d'un mois (ou de 3 mois, ou jamais : **Me le rappeler sur l'accueil**). Seul un téléchargement allé au bout compte.
- **Export GEDCOM** à tout moment : ce n'est pas une sauvegarde complète (il ne contient pas tout ce que Stemma84 sait), mais c'est une copie lisible par tous les logiciels de généalogie.

### Restauration

- Depuis l'application (propriétaire seulement) : liste des sauvegardes avec date, taille et nombre de personnes, puis **Restaurer**.
- Avant de restaurer, l'état actuel est lui-même sauvegardé : une restauration peut toujours être annulée.
- **Une archive téléchargée** (sur ce serveur ou un autre : changement de NAS, passage sur un serveur loué) se restaure depuis l'application : **Réglages → Sauvegardes → Importer une archive**. Le fichier est envoyé (barre de progression, sans limite de taille côté Stemma84), déchiffré si besoin avec son mot de passe, puis **vérifié** : chaque fichier doit correspondre à l'empreinte notée dans l'archive, la base doit se relire entièrement et ne pas venir d'une version plus récente de Stemma84. L'archive apparaît alors dans la liste (« archive importée ») **sans rien changer à l'arbre** ; on la restaure ensuite avec « Restaurer », comme les autres, ce qui sauvegarde d'abord l'état actuel. Les archives importées sont gardées comme les sauvegardes à la demande.
- **Images abîmées** : une image dont la copie est abîmée ou absente n'empêche pas la restauration. Elle est reprise dans les médias actuels si elle y est encore ; sinon, l'application la nomme. Seule une base abîmée fait refuser la restauration, sans rien changer.
- **Comptes et accès** : une sauvegarde du même arbre ne touche ni aux comptes, ni aux mots de passe, ni aux liens de partage, ni aux accès de l'IA et des portables, ni aux messages de la famille : ce qui a été retiré depuis ne revient pas. L'archive d'un **autre** arbre ou d'un autre serveur (nouveau NAS) apporte les siens : on se reconnecte avec ceux qui étaient valables quand elle a été faite (l'application le rappelle avant de restaurer). Seule exception : l'archive d'un PC sans mot de passe garde les identifiants du serveur où on la restaure.
- Derrière un reverse proxy, une grosse archive peut dépasser la taille d'envoi qu'il autorise (`client_max_body_size` de Nginx, par exemple) : il faut alors l'augmenter, ou restaurer à la main : serveur arrêté, remplacer `stemma84.db` et le dossier `media` par ceux de l'archive (mode d'emploi dans l'archive).
- Un envoi non importé reste dans le dossier `incoming` des sauvegardes. S'il a plus de deux heures, il est effacé au début de l'envoi suivant.
- Les médias absents de la sauvegarde restaurée ne sont jamais effacés : ils sont déplacés dans un dossier `media-retires-<date>`.
- **Test de restauration** : le bouton **Vérifier** contrôle qu'une sauvegarde se relit entièrement, sans rien remplacer.

### Plusieurs arbres

Chaque arbre a ses propres sauvegardes, dans `arbres/<nom>` du dossier des sauvegardes, et se restaure sans toucher aux autres. La sauvegarde de l'arbre principal ne contient pas les autres arbres : pour télécharger une archive de chacun, ouvrez-le puis allez dans **Réglages → Sauvegardes**. Un arbre supprimé est mis de côté, et ses sauvegardes restent même après **Effacer pour de bon**.

### Application Windows hors ligne

La copie locale du portable est elle-même sauvegardée sur le portable, et le serveur garde l'historique des modifications synchronisées : un portable perdu ne fait perdre que ce qui n'a jamais été synchronisé.

## Sécurité des accès

### Comptes

![Réglages → Comptes et partage](images/fr/comptes.webp)

- **Au premier lancement**, l'application demande de créer le compte propriétaire. Il n'existe **aucun mot de passe par défaut**.
- **Rôles** : propriétaire (tout, y compris réglages, comptes, sauvegardes), éditeur (saisie), lecteur (consultation). Un éditeur voit les personnes vivantes et les données privées. L'import et l'export GEDCOM sont réservés au propriétaire.
- **Mots de passe** : 12 caractères minimum, jamais stockés en clair (empreinte `scrypt` avec sel), comparés en temps constant.
- **Double authentification (TOTP)** avec une application comme Google Authenticator ou celle intégrée au gestionnaire de mots de passe ; fortement recommandée. Elle est exigée pour le propriétaire dès que l'adresse du site est confirmée dans le bandeau, que `STEMMA_TRUST_PROXY` ou une adresse https dans `STEMMA_PUBLIC_URL` est remplie, ou que `STEMMA_REQUIRE_2FA` vaut `true`. Dix codes de secours sont fournis à l'activation.
- **Comptes des autres personnes** : le propriétaire les crée dans **Réglages → Comptes et partage**, avec le rôle éditeur ou lecteur. Le serveur donne un **mot de passe provisoire**, montré une seule fois, que la personne doit changer à sa première connexion. Le propriétaire peut changer le rôle, désactiver le compte (ses appareils sont aussitôt déconnectés), le réactiver ou le supprimer. Il n'y a qu'un propriétaire, qui ne peut pas être modifié depuis cet écran.
- **Accès limité à une branche** : un compte ou un lien peut n'ouvrir qu'une branche. Le serveur répond alors depuis une copie de l'arbre réduite à cette branche : le reste n'est jamais envoyé. Les modifications sont contrôlées trois fois : seules les opérations de saisie sont ouvertes ; aucun identifiant envoyé ne doit désigner quelque chose hors de la branche ; et avant de valider, chaque ligne changée est relue, un seul écart annulant tout. Relier deux personnes ne peut pas ouvrir une autre partie de l'arbre. La synchronisation, qui recopie tout l'arbre, est fermée à ces comptes.
- **Mot de passe oublié** : pas d'envoi par courriel (pas de serveur de messagerie à configurer) ; le propriétaire donne au membre un nouveau mot de passe provisoire (bouton « Nouveau mot de passe »), et le propriétaire change le sien par une commande sur le serveur (voir [installation.md](installation.md#mot-de-passe-perdu)). Plus simple : chacun peut créer d'avance une **clé de secours** (**Réglages → Sécurité**), montrée une seule fois et stockée sous forme d'empreinte. Elle permet de choisir un nouveau mot de passe à l'écran de connexion, une seule fois ; tous les appareils sont alors déconnectés, le code du téléphone reste demandé, et les essais ratés sont ralentis comme ceux de la connexion.
- **Application Windows seule sur un PC** : pas de mot de passe, c'est la session Windows qui protège l'arbre. La fenêtre de l'application s'ouvre avec un secret changé à chaque lancement ; un navigateur ou un autre programme n'entre pas par la même adresse. Une archive faite sur ce PC et restaurée sur un serveur garde l'identifiant et le mot de passe du serveur.
- **Changer de mot de passe** déconnecte les autres appareils, mais pas l'IA ni les portables reliés, qui n'emploient pas le mot de passe. Si vous craignez qu'un inconnu soit entré, cochez **Couper aussi les accès de l'IA et les portables reliés** : ils sont retirés dans tous vos arbres. Synchronisez d'abord vos portables ; il faudra les relier de nouveau, et rebrancher Claude. La même case est proposée avec la clé de secours. Quand le propriétaire donne un nouveau mot de passe à un membre, l'IA que celui-ci a branchée est coupée d'office.
- **Plusieurs arbres** : les comptes et les liens de partage n'existent que dans l'arbre où ils ont été créés. Seul le compte du propriétaire est le même partout ; il change de mot de passe ou se déconnecte partout à la fois.

### Connexion

![Réglages → Sécurité](images/fr/securite.webp)

- **Sessions** dans des cookies `HttpOnly`, `SameSite=Strict`, et `Secure` quand le site est ouvert en https. Avec « rester connecté », elles expirent après 30 jours sans visite (réglable) ; sinon, après 12 heures au plus. Chacun voit la liste de ses propres appareils connectés (**Réglages → Appareils connectés**) et peut les déconnecter à distance.
- **Contre les essais de mots de passe** : après 5 échecs, attente croissante (une heure au plus) pour cette adresse IP. Le compte lui-même n'est fermé qu'après 50 échecs, toutes adresses confondues, pour qu'un inconnu ne puisse pas vous en priver ; une adresse d'où vous vous êtes connecté depuis moins de 90 jours reste alors ouverte. Les échecs sont journalisés.
- **Protection CSRF** sur toutes les requêtes qui modifient des données.

### Partage avec la famille

- Par **compte lecteur**, ou par **lien de partage** en lecture seule : une adresse à envoyer, sans compte ni mot de passe, valable 7 jours, 30 jours, un an ou jusqu'à ce qu'on la retire ; on peut la suspendre ou la supprimer à tout moment. Le lien contient un jeton aléatoire de 256 bits, placé après le `#` de l'adresse : il n'est jamais envoyé dans les journaux des serveurs web ni des proxys, et l'application l'efface de la barre d'adresse dès qu'elle l'a lu. Le serveur n'en garde que l'empreinte : un lien perdu ne se retrouve pas, on en crée un autre. Chaque lien est un compte lecteur sans mot de passe : ses ouvertures sont au journal d'activité, avec sa dernière visite. Si vous ouvrez un lien dans un navigateur où vous êtes déjà connecté, Stemma84 demande d'abord : **Rester connecté** ou **Ouvrir le lien**, qui vous déconnecte de cet arbre dans ce navigateur.
- **Messages de la famille** (« Je sais quelque chose ») : la seule écriture ouverte à un lecteur, et seulement si le propriétaire l'a permise pour ce compte ou ce lien (fermée au départ).
  - Le message attend hors de l'arbre, dans une table à part. Rien n'entre dans l'arbre avant la décision du propriétaire, seul à lire les messages. L'IA n'y a pas accès.
  - Texte seul, 4 000 caractères au plus, sans fichier. Il s'affiche tel quel, sans mise en forme ni lien cliquable ; les caractères invisibles sont retirés.
  - Limites : 20 messages par heure et par adresse IP, 50 par jour et par accès, 300 en attente au total.
  - Une fiche masquée répond comme une fiche inconnue : le message ne permet pas de deviner qui est caché.
  - L'adresse IP n'est pas gardée avec le message ; la réception est au journal d'activité, comme les connexions.
- Un lecteur ne peut **rien modifier**, ni exporter l'arbre en GEDCOM, ni voir les sauvegardes.
- Les **personnes vivantes** et les **fiches, sources, médias, événements et notes privés** sont retirés **par le serveur** avant d'envoyer quoi que ce soit au lecteur, sauf ce que le propriétaire choisit de montrer pour ce compte ou ce lien (trois choix séparés, tous masqués au départ : personnes vivantes ; fiches privées ; événements, sources, médias et notes privés) : ils ne sont pas simplement cachés par l'affichage. Est tenue pour vivante une personne dont on n'a **aucun indice de décès** : ni décès, inhumation ou crémation (même sans date), ni naissance ou baptême d'il y a 100 ans ou plus, ni mariage (ou autre événement de couple) d'il y a 80 ans ou plus, ni enfant né il y a 80 ans ou plus. Une date imprécise compte par le plus tard qu'elle permet : « entre 1920 et 1960 » vaut 1960, « vers 1920 » vaut 1925, et « après 1920 » ne prouve rien. Une personne sans aucune date est donc tenue pour vivante : dans le doute, on cache. Une **source que rien ne cite** est masquée aussi : on ne sait pas de qui elle parle. Ces deux durées et le cas des personnes sans aucune date se règlent dans **Réglages → Comptes et partage** (préférences de l'arbre) ; tout changement est au journal d'activité.
- **Comment** : pour un lecteur, le serveur répond depuis une **copie de la base en mémoire** d'où tout cela a été effacé ([privacy/reader-view.ts](../apps/server/src/privacy/reader-view.ts)) : les personnes cachées avec leurs noms, événements, notes, photos, citations, recherches et corrections ; leurs lignes dans les recensements et les actes notariés ; les biens des actes notariés récents, ou qui nomment une personne cachée ; la date et le lieu des unions où l'un des conjoints est caché (l'autre conjoint et les enfants visibles restent) ; les sources qui ne servaient qu'à des personnes cachées (leur titre porte le nom de la personne) et leurs images ; les lieux qui ne servent plus à rien de visible, avec leurs images ; les dictionnaires de saisie ; tout ce qui a été supprimé ; l'historique des modifications, les propositions et les recherches de l'IA, le journal des dépouillements, les récits enregistrés, les messages de la famille, les comptes et les sessions. Toutes les routes de lecture passent par cette copie, y compris celles des images : un écran ajouté plus tard ne peut pas, par oubli, montrer ce qui doit rester masqué. Il y a une copie par combinaison de choix utilisée. La copie est refaite dès que l'arbre a changé (et au 1er janvier, quand des personnes atteignent 100 ans).
- **Ce qui peut encore se lire** : un acte commun à une personne montrée et à une personne cachée reste visible. Son titre et ses noms de fichiers ne nomment plus la personne cachée, mais **son image et sa transcription restent entières** : son nom peut s'y lire. Pour l'éviter, marquez la source comme privée. Une correction rattachée à une personne montrée se lit aussi : n'y nommez pas de personne vivante. Celles qui ne sont rattachées à personne sont cachées, sauf à un lecteur qui voit tout.

### Accès de l'IA (MCP)

- Pour le propriétaire, et pour les éditeurs à qui il l'a permis (case « Peut brancher son IA »). L'IA d'un compte a exactement ses limites : limitée à une branche, elle ne lit et ne propose que pour cette branche.
- Par **jeton personnel**, créé dans **Réglages → Accès de l'IA**, retirable à tout moment ; la liste montre la dernière utilisation de chacun.
- Le jeton s'envoie dans l'en-tête `Authorization: Bearer stemma84_…` au serveur MCP (`/api/mcp`). Il agit au nom de la personne qui l'a créé, mais **sur l'arbre seulement** : il ne peut atteindre ni les comptes, ni les sauvegardes, ni les autres jetons, ni l'export complet, ni l'historique, ni les portables reliés, ni les réglages (refus `token_not_allowed`), même s'il était volé.
- **Deux portées** : « lecture seule », ou « lecture et propositions ». Aucun jeton ne modifie une fiche directement (refus `read_only_token`) : une proposition attend dans Suivi → Propositions de l'IA que le propriétaire ou un éditeur l'accepte ; elle est alors appliquée avec son compte, avec les contrôles habituels. Les propositions ne touchent que la saisie courante de l'arbre, et cinq suppressions seulement sont possibles (voir [ia-mcp.md](ia-mcp.md#4-accepter-ou-refuser-les-propositions)).
- **Ce que l'IA écrit sans accord**, avec la portée « lecture et propositions » : son journal de recherches ; le statut, la note et la date de vérification des corrections, ce qui s'annule ; des images déposées dans le dossier d'import, hors de l'arbre.
- Ce que l'assistant lit part dans la conversation, chez son éditeur (Anthropic pour Claude), personnes vivantes comprises : voir [ia-mcp.md](ia-mcp.md).
- Les jetons sont stockés sous forme d'empreinte et ne sont montrés qu'une fois, à leur création. Leur création et leur retrait sont au journal d'activité.
- Par **connecteur** (OAuth 2.1) : un assistant comme claude.ai s'inscrit seul (`/oauth/register`), ce qui ne lui donne aucun accès ; seul le **propriétaire**, ou un éditeur à qui il a permis de brancher son IA, peut l'autoriser, une fois connecté (double authentification comprise si elle est activée), sur la page « Autoriser l'accès à votre arbre », qui montre en gras le site vers lequel le navigateur repartira. Les adresses de retour sont fixées à l'inscription (https, ou http vers l'ordinateur lui-même) ; la preuve PKCE (S256) est obligatoire ; un code ne sert qu'une fois et dure 10 minutes. Le connecteur reçoit des jetons d'une heure, avec exactement les limites d'un jeton personnel, et un jeton de renouvellement de 90 jours remplacé à chaque usage. **Retirer** dans Réglages → Accès de l'IA coupe tout aussitôt. Autorisations et retraits sont au journal d'activité.

### Le serveur

- **HTTPS** : assuré par le reverse proxy (celui du Synology, Nginx Proxy Manager, Caddy, Traefik…). L'application ne fait confiance aux en-têtes du proxy (`X-Forwarded-For`, `X-Forwarded-Proto`) que si le propriétaire a confirmé l'adresse du site en passant par lui, ou si on le lui indique (`STEMMA_TRUST_PROXY`), sinon un attaquant pourrait se faire passer pour une autre adresse.
- **Code d'installation** : la création du compte propriétaire demande un code, lisible seulement par celui qui a installé le serveur (journal du conteneur, ou fichier `code-installation.txt` du dossier des données, effacé une fois le compte créé). Il n'est pas demandé par l'application Windows, ni par un serveur qui n'écoute que sur sa propre machine, sans proxy. Les essais sont ralentis comme ceux d'un mot de passe.
- **Écoute** sur `127.0.0.1` par défaut hors Docker : rien n'est exposé sans le décider.
- **En-têtes de sécurité** : politique de contenu (CSP), interdiction d'affichage dans un cadre, HSTS derrière HTTPS. Seules exceptions : les images des fonds de carte, chargées depuis `tile.openstreetmap.org` et `data.geopf.fr` (IGN) ; ces services voient la zone de carte affichée, jamais les données de l'arbre.
- **Envois de fichiers** : taille limitée, type vérifié sur le contenu et pas seulement sur l'extension, noms nettoyés ; aucun chemin fourni par le navigateur n'est utilisé tel quel (pas de sortie du dossier des médias).
- **Journal d'activité** : connexions (y compris par lien de partage), échecs, création, modification et suppression de comptes, de liens et de jetons, sauvegardes et restaurations. Le propriétaire y lit les 300 dernières lignes. Les modifications de l'arbre sont à part, dans **Suivi → Historique des modifications**.
- **Dépendances** : `npm audit` à chaque version ; aucune version n'est annoncée prête si une faille connue reste ouverte.
- **Le conteneur** tourne avec un utilisateur sans privilèges.

## Réglages

| Variable | Rôle | Défaut |
|---|---|---|
| `STEMMA_BACKUP_DIR` | dossier des sauvegardes | `/backups` si un dossier y est monté, sinon `<données>/backups` |
| `STEMMA_BACKUP_TIME` | heure de la sauvegarde quotidienne | `03:00` |
| `STEMMA_BACKUP_KEEP` | conservation quotidienne / hebdomadaire / mensuelle | `7/4/12` |
| `STEMMA_TRUST_PROXY` | adresse du reverse proxy autorisé | aucune |
| `STEMMA_SESSION_DAYS` | durée de « rester connecté » | `30` |
| `STEMMA_PUBLIC_URL` | adresse publique (https), pour le connecteur Claude | déduite de la requête |
| `STEMMA_REQUIRE_2FA` | double authentification obligatoire pour le propriétaire | `true` si un proxy ou une adresse https est déclaré, ou l'adresse confirmée |
| `STEMMA_SETUP_CODE` | code d'installation choisi d'avance (8 lettres ou chiffres au moins) | tiré au sort |
