# Architecture

*[English version](en/architecture.md)*

## Vue d'ensemble

```
            ┌───────────────────────── Serveur (Docker sur NAS, Proxmox ou VPS) ─┐
 Navigateur │  ┌────────────┐   ┌──────────────┐   ┌────────────────────────┐   │
 iPad  ─────┼─▶│ interface  │──▶│  API HTTP    │──▶│ SQLite + dossier médias│   │
 famille    │  │ web (React)│   │  (Fastify)   │   │      (volume /data)    │   │
            │  └────────────┘   └──────┬───────┘   └────────────────────────┘   │
            └──────────────────────────┼───────────────────────────────────────┘
                                       │ synchronisation
            ┌──────────────────────────┼─────────── Application Windows ────────┐
            │  interface web ──▶ même serveur, en local ──▶ copie SQLite+médias│
            └──────────────────────────────────────────────────────────────────┘
 Claude ──▶ serveur MCP ──▶ API HTTP
```

- **Un seul code serveur.** Il tourne dans Docker sur le serveur, et le même code tourne à l'intérieur de l'application Windows, sur une copie locale des données. C'est ce qui rend le travail hors ligne possible sans écrire deux applications.
- **Un seul port.** En production, le serveur délivre aussi l'interface web : le reverse proxy n'a qu'une adresse à servir (port 8484 par défaut, réglable).
- **L'interface web** est la même partout : navigateur, iPad (installable comme une application), application Windows.
- **Le serveur MCP** traduit les demandes de l'IA en appels à l'API HTTP. Il n'accède jamais directement à la base. Ses outils sont dans `apps/mcp` ; le serveur Stemma84 les publie lui-même à l'adresse `/api/mcp`, protégée par un jeton d'accès : rien à installer à part. Les modifications de l'IA ne sont que des propositions, appliquées quand l'utilisateur les accepte ; seuls son journal de recherches et le statut des corrections s'écrivent aussitôt. Voir [ia-mcp.md](ia-mcp.md).

## Composants

| Dossier | Rôle | Technologies |
|---|---|---|
| `packages/core` | Modèle de données, règles métier pures (nommage des médias, lecture et écriture GEDCOM, calculs Sosa, contrôles de cohérence). Aucun accès disque ni réseau, donc facile à tester. | TypeScript |
| `apps/server` | API HTTP, base de données, stockage des médias, comptes et droits, synchronisation. | Node.js 24, Fastify, SQLite intégré à Node (`node:sqlite`) |
| `apps/web` | Interface utilisateur, en français et en anglais (`i18n.ts`, `i18n-en.ts` : la vérification des types échoue si un texte n'est pas traduit). | React, Vite |
| `desktop` | Application Windows : embarque le serveur et l'interface, fonctionne hors ligne. Hors des espaces de travail npm. Voir [application-windows.md](application-windows.md). | Electron, electron-builder, esbuild |
| `apps/mcp` | Outils MCP pour l'IA (lecture de l'arbre, propositions), publiés par le serveur à `/api/mcp`. | SDK MCP officiel |

Les raisons de ces choix sont dans [decisions/0001-choix-techniques.md](decisions/0001-choix-techniques.md).

## Données sur disque

Tout ce qui appartient à l'utilisateur est dans **un seul dossier** (`/data` dans Docker) :

```
data/
  stemma84.db            base SQLite
  media/                 fichiers, classés par type puis par département (voir nommage-des-medias.md)
  import/                images déposées, à rattacher à une source (à la main ou par l'IA)
  backups/               sauvegardes ; incoming/ : archives reçues, le temps de les lire
  catalogues-pays.db     pays téléchargés dans Réglages → Pays
  adresse.json           adresse https confirmée
  code-installation.txt  code demandé au premier lancement, effacé une fois le compte créé
  cache/images/          vignettes et images prêtes à afficher, refaites au besoin
  arbres/<id>/           un autre arbre : sa base, ses médias, son nom (arbre.json)
  arbres-supprimes/      arbres mis de côté, à remettre ou à effacer
```

Sauvegarder ce dossier suffit à tout sauvegarder. `STEMMA_BACKUP_DIR` met les sauvegardes ailleurs. Celles des autres arbres sont dans `arbres/<id>/`, à l'intérieur du dossier des sauvegardes.

## Plusieurs arbres

Un seul processus sert tous les arbres, sur un seul port. `TreeHost` (`apps/server/src/trees/host.ts`) ouvre pour chacun une instance complète : configuration, base, sauvegardes, serveur Fastify. Aucune requête ne peut donc mélanger deux arbres.

- L'arbre principal reste à la racine (`/`), dans le dossier de données lui-même : une installation existante ne change pas. Les autres sont à `/arbres/<id>/`, interface et API comprises.
- Chaque arbre a son cookie de session, ses comptes, ses jetons et ses clés de synchronisation. Seul le compte du propriétaire est recopié d'un arbre à l'autre (même identifiant, même mot de passe, même double authentification).
- Sont partagés : les pays téléchargés et la file de traitement des images, pour ménager la mémoire. Les sauvegardes quotidiennes sont décalées de 10 minutes par arbre.
- Un arbre qui ne s'ouvre pas (base abîmée) est signalé et n'empêche pas les autres de démarrer.
- L'API `/api/trees` est réservée au propriétaire de l'arbre principal et refusée aux jetons de l'IA.

## Droits d'accès

- **Propriétaire** : tout.
- **Éditeur** : modifie l'arbre, ne gère pas les comptes. Il ne branche son IA que si le propriétaire l'a permis.
- **Lecteur** (famille), par compte ou par lien de partage : consulte uniquement ; il peut écrire un message au propriétaire si celui-ci l'a permis. Les personnes vivantes et tout ce qui est marqué « privé » sont retirés par le serveur, sauf ce que le propriétaire choisit de lui montrer ; le serveur lui répond depuis une copie de la base où ces données ne figurent pas (voir [sauvegarde-et-securite.md](sauvegarde-et-securite.md), « Partage avec la famille », pour la règle qui décide qui est vivant).

Un compte d'éditeur ou de lecteur, ou un lien de partage, peut être **limité à une branche** : les ancêtres, les descendants ou la famille d'une personne. Le reste de l'arbre ne lui est ni montré ni ouvert à la modification, et son IA suit la même limite.

## Synchronisation (travail hors ligne)

Le but : travailler sur le portable sans connexion, en salle d'archives, puis retrouver ses modifications sur le serveur, et inversement.

1. **Identifiants universels.** Chaque enregistrement reçoit un identifiant unique (UUID) créé par l'appareil qui le crée. Deux appareils hors ligne ne peuvent donc pas créer deux fiches avec le même numéro.
2. **Journal des modifications.** Chaque modification est inscrite dans la table `change_log` avec une horloge logique hybride (une date précise complétée d'un compteur, qui reste cohérente même si l'horloge d'un appareil est un peu fausse).
3. **Échange.** À la reconnexion, l'application envoie ses modifications depuis la dernière synchronisation et reçoit celles du serveur.
4. **Conflits.** Si le même champ a été modifié des deux côtés, la modification la plus récente l'emporte, **et l'autre est conservée dans une liste de conflits** que l'utilisateur peut consulter et rétablir. Rien n'est perdu silencieusement.
5. **Suppressions.** Une suppression est un marquage (`deleted_at`), pour pouvoir être transmise aux autres appareils.
6. **Médias.** Les fichiers sont transférés séparément, identifiés par leur empreinte SHA-256 : un fichier déjà présent n'est jamais renvoyé.

L'iPad travaille connecté au serveur. Le détail (clé d'un portable, ordre de l'échange, conflits, recopie) est dans [synchronisation.md](synchronisation.md).

## Couples apparentés et naissances multiples

`apps/server/src/persons/related.ts` calcule les liens de sang, `births.ts` les naissances multiples ; les routes sont dans `routes/related.ts` (`/api/related/…`) et l'une d'elles, `/marks`, donne aux écrans tous leurs repères.

- **Chemins** : pour chaque ancêtre commun, les paires de lignées qui n'ont que lui en commun. Un ancêtre des ancêtres communs n'est donc pas recompté. Deux époux ancêtres ensemble forment un seul lien.
- **Coefficient** : calculé à part, par la récurrence du coefficient de parenté, exacte même quand les liens sont très nombreux ; la liste des liens montrés, elle, est limitée.
- **Boucles de filiation** (données abîmées par un import) : le lien fautif est ignoré pendant le calcul.
- **Cache** : en mémoire, un par base ouverte. Après une écriture, la filiation, les unions et les dates sont comparées à celles du calcul précédent ; seules les personnes changées et leur descendance sont recalculées. Un lecteur a sa propre base sans les personnes masquées, donc son propre cache : rien n'y transparaît d'un lien passant par une personne masquée.
- **Statut** : seules les décisions de l'utilisateur sont enregistrées (table `multiple_births`) ; ce qui est détecté ne l'est jamais.

## Import GEDCOM

- Les balises comprises sont converties dans le modèle.
- Les balises propres à Heredis connues sont lues (`_FNA` état des recherches, `_RECH` recherches et notes de recherche, `_CREA`…) ; les balises non comprises sont conservées telles quelles dans la table `gedcom_extras` et réécrites à l'export.
- GEDCOM 7.0 : un fichier 7.0 est ramené à la forme 5.5.1 avant l'import (`v7-read.ts`), et l'export est converti en 7.0 à la fin (`v7-write.ts`, d'après les tables de la norme, `v7-schema.ts`). Voir [gedcom.md](gedcom.md).
- Une archive (`.gdz`, `.zip`) est envoyée en flux sur le disque, dans le dossier d'attente des sauvegardes, puis lue un fichier à la fois (`apps/server/src/media/unzip.ts`). Après l'arbre, les images sont rangées en plusieurs requêtes de quelques secondes, pour qu'un proxy ne coupe pas ; l'archive est effacée à la fin, ou au bout de deux heures.
- L'export (`packages/core/src/gedcom/export.ts`) écrit du GEDCOM en UTF-8. Ce que GEDCOM ne prévoit pas (étiquettes de la fiche, fiche terminée, Sosa ; type, vue, numéro d'acte, nature et classement d'une source) va dans une balise `_STEMMA`, relue par l'import et ignorée par les autres logiciels. Les images des lieux sont dans des fiches `_LOC`. Les images sont citées par leur chemin dans le dossier des médias (`OBJE.FILE`), précédé de `media/` dans l'archive ZIP (écrite en flux par `apps/server/src/media/zip.ts`). Les balises de Heredis lues à l'import (`_CLS`, `_ULS`, `_ETI`, `PLAC._SUBMAP`, `EMAIL`) sont réécrites telles quelles. Un test vérifie qu'un fichier importé, exporté puis réimporté donne le même arbre.
- Le GEDCOM de Heredis ne contient pas les liens vers les médias : **Rattacher un dossier**, dans l'écran Médias, lit les noms des fichiers (dépôt, cote, vue, type d'acte, nom) et propose où va chacun ; l'utilisateur valide.
