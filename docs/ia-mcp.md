# Travailler avec Claude (serveur MCP)

*[English version](en/ai-mcp.md)*

Stemma84 n'embarque aucune intelligence artificielle et ne demande aucune clé d'API. Il publie un **serveur MCP** (Model Context Protocol, le protocole ouvert qui relie un assistant à des outils). Un assistant comme Claude s'y branche pour :

- lire l'arbre : chercher une personne, lire sa fiche, son ascendance et sa descendance, un lien de parenté, les couples apparentés et les croisements entre branches (`list_related_couples`), les jumeaux et triplés (`list_multiple_births`), une chronologie, les sources et leurs transcriptions, les lieux, les recherches à faire, le journal des dépouillements, les conclusions des cas difficiles, les témoins et voisins qui reviennent (`get_entourage`), les corrections, le contrôle des données, le tableau de bord ;
- **proposer** des modifications : un événement trouvé dans un acte, une transcription, une recherche à faire, une correction… Rien ne change dans l'arbre tant que vous n'avez pas accepté la proposition dans Stemma84.

## 1. Créer un jeton

**Réglages → Accès de l'IA** (propriétaire, et éditeurs à qui il l'a permis) : donnez un nom au jeton (« Claude sur le PC du bureau ») et choisissez ce qu'il permet.

- **Lecture seule** : l'assistant lit l'arbre.
- **Lecture et propositions** : il peut aussi proposer des modifications.

Le jeton (il commence par `stemma84_`) n'est montré qu'une fois : copiez-le tout de suite. Créez un jeton par appareil ou par usage, et retirez-le quand il ne sert plus : il cesse aussitôt de marcher. La liste montre la dernière utilisation de chaque jeton.

Dans tous les cas, un jeton **ne modifie jamais une fiche directement**. Avec « lecture et propositions », l'assistant n'écrit seul que trois choses : son journal de recherches ; le statut, la note et la date de vérification des corrections, ce que vous pouvez annuler ; des images déposées dans le dossier d'import, hors de l'arbre. Un jeton n'atteint **que l'arbre** : ni les comptes, ni les sauvegardes, ni les autres jetons, ni l'export complet, ni l'historique, ni les portables reliés, ni les réglages.

Le connecteur décrit plus bas se passe de jeton.

## 2. Brancher Claude

Deux façons :

- **le connecteur** (OAuth) : Stemma84 est ajouté une fois pour toutes à votre compte Claude, et marche partout où vous utilisez ce compte, navigateur, tablette, téléphone et application pour ordinateur. Pas de jeton à copier : vous cliquez sur « Autoriser » dans Stemma84. Il faut que Stemma84 soit **en ligne, en https** ;
- **un jeton** collé dans la configuration de l'application Claude sur un ordinateur : marche aussi quand Stemma84 n'est joignable que sur le réseau de la maison.

### Le connecteur (navigateur, tablette, téléphone)

![Réglages → Accès de l'IA](images/fr/brancher-claude.webp)

Préparer Stemma84, une fois :

1. Mettez Stemma84 en ligne en https, par un hébergeur ou derrière un reverse proxy (celui du NAS par exemple) : voir [installation.md](installation.md#accès-depuis-lextérieur).
2. Ouvrez-le à cette adresse avec le compte propriétaire, et répondez **Oui, c'est elle** au bandeau qui demande si c'est bien l'adresse du site. C'est elle que Stemma84 annonce aux connecteurs. (Si la variable `STEMMA_PUBLIC_URL` du conteneur est remplie, c'est elle qui sert. Rien n'est demandé si `STEMMA_TRUST_PROXY` l'est.)
3. Dans **Réglages → Accès de l'IA**, le cadre **Connecteur Claude** montre l'adresse à donner à Claude : `https://genealogie.example.org/api/mcp`. Elle doit commencer par https.

Ajouter le connecteur dans Claude :

1. Sur **claude.ai**, dans un navigateur : **Paramètres → Connecteurs → Ajouter un connecteur personnalisé**.
2. Nom : « Stemma84 ». Adresse : celle du cadre (bouton Copier). Puis **Ajouter**.
3. Cliquez sur **Connecter** : la page **Autoriser l'accès à votre arbre** de Stemma84 s'ouvre. Connectez-vous si besoin avec le compte du **propriétaire**, ou d'un éditeur à qui il a permis de brancher son IA, choisissez **lecture et propositions** ou **lecture seule**, puis **Autoriser**. Vérifiez que le site de retour indiqué en gras est bien `claude.ai`.
4. De retour sur claude.ai, le connecteur est actif. Dans une discussion, sur n'importe quel appareil, vérifiez qu'il est activé dans le menu des outils, puis demandez « Avec Stemma84, fais-moi un résumé de mon arbre ».

Les libellés de claude.ai peuvent varier un peu. Avec un abonnement Team ou Enterprise, c'est un administrateur de l'organisation qui ajoute le connecteur.

Ce qui se passe derrière (OAuth 2.1, comme le demande le protocole MCP) : Claude lit la description du serveur (`/.well-known/oauth-protected-resource`, `/.well-known/oauth-authorization-server`), s'inscrit (`/oauth/register`), vous envoie sur la page d'autorisation (`/oauth/authorize`), puis échange le code reçu (preuve PKCE) contre un jeton d'accès d'une heure et un jeton de renouvellement de 90 jours (`/oauth/token`). Ces jetons ont les mêmes limites qu'un jeton créé à la main. Le cadre **Connecteurs autorisés** les liste ; **Retirer** coupe l'accès aussitôt. Chaque autorisation et chaque retrait sont notés dans le journal d'activité.

**Plusieurs arbres** : un connecteur ou un jeton n'ouvre qu'un seul arbre. Pour en brancher un autre, ouvrez-le et reprenez l'adresse de son cadre, par exemple `https://genealogie.example.org/arbres/cousins/api/mcp`. Donnez au connecteur un nom qui les distingue (« Stemma84 cousins »).

### Avec un jeton (application Claude sur ordinateur)

**Réglages → Accès de l'IA**, cadre **Brancher Claude, étape par étape**. Juste après la création d'un jeton, les textes à copier y sont **déjà remplis** avec l'adresse de votre serveur et le jeton ; il n'y a plus qu'à suivre les étapes numérotées. Le bouton « ? » de l'écran redit tout cela.

Avant de commencer :

- installez l'application **Claude** pour Windows ou Mac (claude.ai/download) et connectez-vous ;
- vérifiez que l'ordinateur où tourne Claude ouvre l'adresse de Stemma84 dans son navigateur. Hors de la maison, il faut l'adresse publique (https://…), pas celle du réseau local.

L'adresse du serveur MCP est celle de Stemma84 suivie de `/api/mcp`, par exemple `https://genealogie.example.org/api/mcp`.

#### Onglet Discussion de Claude

Claude passe par un petit relais, `mcp-remote`, qui demande **Node.js**.

1. Vérifiez que Node.js est installé : touche Windows, tapez « PowerShell », Entrée, puis `node -v` et Entrée. Un numéro comme « v24.11.0 » doit s'afficher. Sinon, installez-le depuis nodejs.org (version LTS, choix par défaut) et redémarrez l'ordinateur.
2. Dans Claude : **Paramètres** (en bas à gauche, votre nom, puis Paramètres ; ou Ctrl+virgule) → onglet **Développeur** → **Modifier la configuration**.
3. Un dossier s'ouvre avec le fichier `claude_desktop_config.json` : clic droit → **Ouvrir avec** → **Bloc-notes**.
4. Remplacez son contenu par le texte ci-dessous (copié depuis Stemma84, il est déjà rempli). S'il contenait déjà d'autres serveurs dans « mcpServers », ajoutez seulement le bloc « stemma84 » à côté.

```json
{
  "mcpServers": {
    "stemma84": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://genealogie.example.org/api/mcp", "--header", "Authorization:${STEMMA84_AUTH}"],
      "env": { "STEMMA84_AUTH": "Bearer stemma84_votre_jeton" }
    }
  }
}
```

   Pour une adresse en `http://` (réseau de la maison), `mcp-remote` demande en plus `"--allow-http"` juste après l'adresse ; le texte copié depuis Stemma84 l'ajoute de lui-même.
5. Enregistrez (Ctrl+S), fermez le Bloc-notes.
6. **Quittez complètement Claude** (clic droit sur son icône près de l'horloge → Quitter) et relancez-le.
7. Vérifiez : Paramètres → Développeur montre « stemma84 » en état « running ». Dans une nouvelle discussion, demandez « Avec Stemma84, fais-moi un résumé de mon arbre » et autorisez l'outil.

#### Onglet Code de Claude

1. Choisissez le dossier où vous ouvrez vos sessions Code pour la généalogie.
2. Dans le Bloc-notes, collez le texte ci-dessous (copié depuis Stemma84) et enregistrez-le dans ce dossier sous le nom `.mcp.json` (Type : **Tous les fichiers**).

```json
{
  "mcpServers": {
    "stemma84": {
      "type": "http",
      "url": "https://genealogie.example.org/api/mcp",
      "headers": { "Authorization": "Bearer stemma84_votre_jeton" }
    }
  }
}
```

3. Ouvrez une session Code sur ce dossier ; acceptez le serveur « stemma84 » quand Claude le propose.
4. Vérifiez en demandant « Avec Stemma84, fais-moi un résumé de mon arbre ».

Le jeton est écrit en clair dans ce fichier : ne mettez pas ce dossier sur un dépôt public ni dans un partage.

Si vous avez installé Claude Code en ligne de commande, `claude mcp add --transport http stemma84 <adresse> --header "Authorization: Bearer <jeton>"` fait la même chose.

#### Si ça ne marche pas

- **« stemma84 » n'apparaît pas** dans Paramètres → Développeur : le texte collé est mal formé ; recopiez-le en entier.
- **État « failed » ou erreur de connexion** : l'ordinateur ne joint pas l'adresse ; ouvrez-la dans son navigateur.
- **Erreur 401** : jeton faux ou retiré ; créez-en un autre.
- **Node.js introuvable** : installez-le, puis redémarrez l'ordinateur.

## 3. Ce que l'on peut demander

- « Trouve Jean DUPONT né vers 1825 et résume sa vie. »
- « Quels ancêtres n'ont pas d'acte de naissance sourcé sur les 6 premières générations ? »
- « Voici la transcription de l'acte de décès (cote, vue) : propose les événements à ajouter. »
- « Relis le contrôle des données et propose des corrections. »
- « Propose-moi des recherches et des corrections. »
- « Rattache les images du dossier d'import à leurs sources. »
- « Transcris l'acte de baptême de Jean DUPONT. » ; « Quels actes ont une image mais pas de transcription ? »

### Lire et transcrire les images des actes

Claude voit les images lui-même, par le connecteur : vous n'avez pas à les ouvrir dans Stemma84, ni à les lui envoyer.

- **list_media** liste les images de l'arbre avec leurs noms : le nom du fichier d'origine et celui du fichier rangé (dépôt, cote, vue, type d'acte, personne), la source, les personnes de l'acte et les autres actes de la même page. Il cherche dans ces noms et filtre par source, par sorte (actes, portraits ou images de lieux), ou les actes **pas encore transcrits**. **get_source** donne les images d'un acte ; **list_import_files** celles du dossier d'import.
- **view_image** ouvre une image : la page entière réduite (environ 1 500 pixels de côté), puis une **partie agrandie** pour lire l'écriture (`region` : gauche, haut, largeur, hauteur, en fractions de la page). Il peut aussi tourner l'image et passer en gris contrasté pour une encre pâle. Le serveur traite un petit nombre d'images à la fois, selon la machine (une seule sur un NAS à 2 cœurs) : demandées en parallèle, les autres attendent leur tour, et au-delà de 30 secondes l'IA reçoit « serveur occupé, réessayez ». Une image trop grande pour la mémoire du serveur est refusée avec un message (voir [installation.md](installation.md#mémoire-et-images-dactes)).
- Claude transcrit ligne à ligne, sans moderniser l'orthographe, avec les signes de la saisie de Stemma84 : [illisible], [?], [sic], […]. Une page porte souvent plusieurs actes : il ne transcrit que celui de la source.
- La transcription arrive comme une **proposition** (update_source) : rien n'est enregistré sans votre accord. Si la source en a déjà une, Claude montre les différences.
- Formats : les images rangées sont en JPEG ou en PNG, puisque Stemma84 convertit les TIFF et les BMP en les rangeant. Dans le dossier d'import, Claude lit aussi un TIFF (sa première page) ou un BMP. Un WebP léger s'affiche tel quel ; le PDF ne s'affiche pas.

Les images ouvertes par Claude font partie de la conversation, comme le reste (voir « Ce qui part chez Anthropic »).

### Les registres matricules

Claude lit aussi les fiches matricules : la page entière d'abord (souvent deux fiches sur une double page), puis la fiche par bandes. Il transcrit la fiche dans la source, puis propose les deux notes de la personne, rangées comme le formulaire **Registre matricule** les écrit : **Service militaire** (classe, numéro, bureau, instruction, conseil de révision, services, campagnes, blessures, décorations, localités) et **Description physique** (le signalement). Si les notes existent déjà, il propose de les compléter en gardant leur contenu. Il propose aussi l'événement **Service militaire** s'il manque, et signale les résidences et la profession que la fiche apporte, à vérifier avant de les ajouter. Voir [saisie.md](saisie.md#le-registre-matricule).

### Les articles de presse

Claude lit aussi les coupures de presse. Sur une page entière de journal, il cherche d'abord l'article, puis le transcrit seul dans la source (journal, date du numéro, page, colonne, genre). Ensuite il propose :

- de **relier chaque personne nommée** déjà dans l'arbre à l'article, avec son rôle tel que l'article le dit (« le défunt », « sa veuve ») ;
- une **recherche** pour chaque personne nommée absente de l'arbre, plutôt que de la créer : c'est à vous de décider ;
- les **événements** que l'article apprend (décès, obsèques, mariage, décoration), une **profession** ou un **domicile** à la date du numéro, chacun citant l'article ;
- une **note** qui résume un récit (fait divers, nécrologie, procès), avec le journal et la date.

Un avis paraît souvent quelques jours après l'événement : sans autre date, Claude écrit « avant le » suivi de la date du numéro. Voir [saisie.md](saisie.md#les-articles-de-presse).

### Les recherches et corrections que Claude propose

- **Les conclusions et l'entourage** : Claude lit vos conclusions avec la fiche et s'en tient à leur degré de certitude ; les conclusions privées lui sont cachées. `get_entourage` lui donne les témoins et voisins qui reviennent, comme pistes, jamais comme preuve de parenté. Il peut proposer une conclusion, voir [plus bas](#proposer-une-conclusion).
- **Chercher dans les actes** : demandez « dans quels actes parle-t-on d'un meunier ? » : `list_sources` avec `text` cherche dans les transcriptions et les notes et renvoie de courts extraits, sans ouvrir chaque acte. Les variantes confirmées des noms de famille comptent aussi.
- **Le journal des dépouillements** : Claude le lit (`list_search_log`) pour ne pas vous renvoyer vers un registre déjà parcouru. Dites-lui « j'ai parcouru les mariages de Saint-Fictif de 1793 à 1802, rien trouvé » : il propose la ligne (`create_search_log`) ou complète une ligne existante (`update_search_log`), que vous acceptez comme le reste.
- **Le journal de ses recherches** : Claude note chaque recherche qu'il fait (`log_ai_search`) et relit ce journal (`list_ai_searches`) avant d'en commencer une autre. Il ne refait pas la même, sauf si l'arbre a appris du nouveau depuis sur la personne ou ses proches ; il dit alors ce qui a changé. Ce journal s'écrit sans votre accord, car il est hors de l'arbre : vous le voyez dans **Suivi → Dépouillements → Par l'IA**, où vous pouvez effacer une ligne. Il faut un jeton « lecture et propositions ». Le journal n'est pas recopié dans l'application Windows reliée à un serveur.
- **Clore les corrections** : demandez « vérifie les corrections à faire et clos celles qui sont réglées ». Claude relit la fiche ou l'acte, puis clôt (`close_corrections`, 500 au plus à la fois) : **Corrigée** si le changement est bien dans l'arbre, **Sans suite** s'il n'y a rien à changer ou si vous l'avez décidé. Il donne chaque fois une note qui dit ce qu'il a vérifié. Il laisse ouverte une correction dont une proposition attend, dont une partie reste à faire ou qui laisse un doute. `reopen_corrections` remet à faire une correction close par erreur. Cela se fait sans votre accord, car seuls le statut, la note et la date de vérification changent. L'écran **Corrections** montre qui a clos la correction et quand (« Corrigée par… le… », « Sans suite, par… le… »), avec la note. Tout s'annule : une correction à la fois avec **Annuler**, dans cet écran, ou le lot entier dans l'**Historique des modifications**. Il faut un jeton « lecture et propositions ».
- **Les actes notariés** : demandez « détaille l'inventaire après décès de Jean d'après sa transcription ». Claude envoie l'acte entier en une proposition (`enter_deed`) : notaire, personnes, parts et biens. L'aperçu montre chaque ligne avant d'accepter. Il ne remplace jamais un acte que vous avez déjà détaillé, et un héritier inconnu reste une piste.
- **Les recensements** : `find_missing_censuses` dit à Claude dans quels recensements une personne devrait figurer et manque, `list_censuses` ce qui est déjà saisi et les images qui attendent, `get_census` lit un foyer. Demandez-lui par exemple « Lis le recensement de 1896 et propose le foyer Fictif » : il envoie le foyer entier en une proposition (`enter_census`). **Ouvrir et vérifier** ouvre la [page de saisie](saisie.md#saisir-un-recensement-par-foyer) préremplie à côté de l'image. Pour vérifier plusieurs foyers à la suite, ouvrez le menu **Recensements** et cliquez sur **Commencer** : les lignes sûres sont déjà cochées, vous répondez seulement aux questions en orange, puis **Conforme à l'image, suivant** enregistre et passe au foyer d'après ([saisie.md](saisie.md#vérifier-les-foyers-lus-par-lia)). **Plus tard** passe sans enregistrer. Si le foyer continue sur une autre page, Claude le dit (`pages`, 4 pages au plus) et donne la vue, le fichier ou l'adresse de chacune : Stemma84 les montre et les range toutes. Aucun lien de parenté n'est créé sans votre clic. Cette proposition ne s'accepte jamais d'un clic ni dans un lot. Ces outils cachent les personnes vivantes ou privées, et les noms sans fiche des recensements récents, même avec le jeton du propriétaire.

L'outil **find_leads** donne à Claude les pistes que Stemma84 repère lui-même. Claude les vérifie dans les actes, puis propose :

- des **recherches** : ce que vous devez chercher aux archives à partir de ce que l'arbre contient déjà. Ce peut être un acte manquant (naissance, mariage, décès… sans source), ou un parent ou un enfant nommé dans un acte transcrit mais absent de l'arbre ;
- des **corrections** : une source sans image de l'acte, un lien manquant (source rattachée à personne, acte qui nomme une personne de l'arbre sans lui être lié), une faute de saisie (nom, date ou lieu différent de l'acte), une incohérence du contrôle des données.

Chaque proposition arrive dans l'écran **Propositions de l'IA** ; une fois acceptée, elle devient une ligne de l'écran Recherches ou Corrections. Vos propres notes, notes de recherche comprises, restent des notes : Claude peut s'en servir comme pistes, mais il ne les transforme pas en recherches ou en corrections à votre place.

### Rattacher des images d'actes

Pour un grand nombre d'images d'actes (téléchargées aux archives, scannées), il n'est pas nécessaire de les envoyer une par une :

1. Copiez-les dans le dossier **`import`** du dossier de données, par exemple `docker/stemma84/data/import` sur un Synology (File Station, Synology Drive ou le partage réseau). Les sous-dossiers sont permis. Stemma84 crée ce dossier au démarrage.
2. Demandez à Claude : « Rattache les images du dossier d'import à leurs sources. »
3. Claude lit la liste des fichiers (outil **list_import_files**) avec ce que Stemma84 comprend de chaque nom : la cote et la vue, ou la personne et le type d'acte, comme **Rattacher un dossier** dans l'écran Médias ([nommage-des-medias.md](nommage-des-medias.md)). Il vérifie dans l'arbre, puis propose pour chaque fichier l'opération **attach_media** :
   - vers une **source existante** (`sourceId`), quand une seule correspond : l'image y est rangée ;
   - vers un **événement sans source** (`eventId`) : la source sera créée, citée sur l'événement, et l'image y sera rangée.

   Quand plusieurs sources sont possibles sans moyen de choisir, il vous le dit au lieu de proposer.

   Les fichiers d'un **même acte** (recto et verso, vues successives) partent dans **une seule proposition**, avec `files` au lieu de `file`, dans leur ordre. Ils vont tous dans la même source, et chaque image s'y range à sa place d'après son nom.

   Un `eventId` dont l'événement a **déjà une source** est refusé dès la proposition, avec la liste de ses sources : Claude doit alors choisir la bonne avec `sourceId`. Il peut aussi ajouter `newSource: true` pour créer quand même une autre source, quand celle qui existe n'est pas l'acte (un recensement cité pour une naissance, par exemple). Une fois la proposition acceptée, la réponse indique la source où l'image a été rangée (`sourceId`) et si elle vient d'être créée (`sourceCreated`).

   Quand l'acte est **peut-être déjà dans l'arbre** sans être cité sur l'événement (même cote et même vue, ou un titre qui nomme la personne), la proposition est refusée aussi (`source_may_exist`), avec les sources possibles, pour que Claude vérifie. S'il propose quand même une nouvelle source (`newSource: true`), **c'est vous qui choisissez** : la carte montre les actes possibles, et **Accepter** attend que vous disiez lequel utiliser, ou d'en créer un nouveau. L'acte choisi reçoit l'image et il est cité sur l'événement. **Accepter la sélection** laisse ces propositions de côté. C'est pareil pour une image téléchargée (`fetch_media`).
4. Dans **Propositions de l'IA**, **Voir l'image** montre le fichier avant de décider. En acceptant, l'image est rangée et renommée dans les médias comme les autres ([nommage-des-medias.md](nommage-des-medias.md)), puis retirée du dossier d'import.

Contrôles à l'acceptation : si le fichier n'est plus dans le dossier, ou si la source visée a déjà cette image (même contenu, quel que soit son nom), la proposition passe « à revoir » et rien n'est ajouté. Une image identique rangée pour un **autre acte** est acceptée : une page de registre porte souvent plusieurs actes, et chacun a sa copie, à son nom. Le dossier d'import n'est pas sauvegardé : gardez vos originaux tant qu'ils n'ont pas été rattachés.

Pour l'instant, seules les images d'actes sont concernées : Claude laisse de côté les coupures de presse et les photos de famille.

### Télécharger l'image d'un acte trouvé en ligne

Quand Claude trouve un acte sur un site d'archives, demandez-lui de récupérer l'image. Il propose alors l'opération **fetch_media** : l'adresse de l'image, et la source où la ranger (ou l'événement sans source, dont la source sera créée avec sa cote, sa vue, son dépôt et le lien de la page). Dans **Propositions de l'IA**, **Voir l'image sur…** ouvre l'image sur le site avant de décider. Quand vous acceptez, votre serveur la télécharge, la range et la renomme comme les autres.

- **Cela ne marche pas partout.** Il faut que le site donne une adresse directe pour l'image. Beaucoup ne la montrent que dans leur visionneuse, demandent d'accepter des conditions ou refusent les téléchargements automatiques. Stemma84 ne contourne pas ces refus : la proposition passe « à revoir » avec l'explication, et il reste à télécharger l'image vous-même pour la déposer sur l'acte.
- **Conditions du site** : vérifiez qu'elles permettent de télécharger et de réutiliser l'image.
- **Limites** : 10 images par proposition, 30 Mo chacune (JPEG, PNG, WebP, TIFF, BMP ou PDF). Le serveur doit avoir accès à Internet. Il n'envoie ni compte ni cookie, et refuse les adresses du réseau de la maison.
- L'image ne passe pas par Claude : la télécharger ne consomme presque rien sur votre forfait. La lui faire lire ou transcrire, oui.

### Envoyer une image depuis la conversation

Vous pouvez aussi joindre l'image d'un acte à la conversation, depuis une tablette ou un téléphone, et demander à Claude de l'ajouter. Avec l'outil **upload_import_file**, il la dépose dans le dossier d'import, puis propose de la rattacher (**attach_media**). L'arbre ne change que lorsque vous acceptez.

- **Il faut que l'assistant ait accès au fichier lui-même**, avec un outil qui exécute du code (à activer dans ses réglages). Voir l'image ne suffit pas : sans cet outil, déposez-la vous-même sur l'acte.
- **C'est très coûteux, et vous êtes prévenu avant** : l'image passe par la conversation, en morceaux, à raison d'environ 700 jetons par Ko. Une page de registre de 500 Ko en prendrait plus de 300 000, souvent plus que ce que permet une conversation : ce moyen convient surtout aux petites images. Au-delà de 20 Ko, l'assistant doit vous annoncer la taille et le coût estimé, puis attendre votre accord ; sans lui, Stemma84 refuse l'envoi (`upload_costly`). Déposer l'image vous-même sur l'acte, ou la faire télécharger par le serveur (ci-dessus), ne consomme presque rien.
- **Contrôles** : l'accès doit être « lecture et propositions ». L'image n'apparaît qu'entière, une fois son empreinte et son format vérifiés ; aucun fichier n'est écrasé. Limite de 30 Mo. Un envoi interrompu est effacé après une heure.
- Un compte limité à une branche ne peut pas déposer d'image dans ce dossier, commun à tout l'arbre.

### Les dépôts d'archives

**list_repositories** donne à Claude les dépôts de l'arbre. Quand un acte qu'il propose vient d'archives absentes de l'arbre (archives municipales, un autre département, le Service historique de la Défense), il ne laisse pas la source sans dépôt : il le nomme dans la proposition (`newRepository` : nom, type, département), et le dépôt est créé quand vous acceptez, ou repris s'il existe déjà sous ce nom. Il peut aussi proposer un dépôt seul (**create_repository**) ou corriger un dépôt existant (**update_repository** : site, adresse électronique, département). Les dépôts se revoient dans **Réglages → Dictionnaires**.

**Lieux.** **list_places** donne à Claude les lieux de l'arbre. Plusieurs lieux portent souvent le même nom (Vienne en Isère et Vienne en Autriche) : dans un événement, il passe le lieu de l'arbre quand il y est, sinon le nom avec le département (`placeDepartment`, en France) ou le pays (`placeCountry`), d'après l'acte ; le lieu est créé à l'acceptation, ou repris s'il existe déjà. Il peut aussi proposer un lieu seul (**create_place** : nom, pays, département, coordonnées) ou corriger un lieu existant (**update_place**), par exemple un lieu étranger rangé à tort en France. Comme le reste, ce sont des propositions : rien ne change avant que vous les acceptiez.

### Cote et vue d'après les liens

Les liens des actes en ligne contiennent souvent la cote et la vue de l'image affichée (`FRAD030_5E1234_0071.jpg`, `cote=`, `vue=`). **find_leads** liste les sources dont le lien donne une cote ou une vue absente ou différente de la fiche (`corrections.linkClues`, avec `fromLink`). Claude propose alors **update_source** avec la cote ou la vue, en citant le lien ; il signale un écart plutôt que de remplacer une cote déjà saisie sans raison.

### L'ordre des images des actes

« Vérifie l'ordre des images de mes actes » : Claude appelle **check_image_order**. L'outil liste les actes dont les images ne suivent pas les noms des fichiers d'origine (vues, recto et verso, folios), avec l'ordre actuel et l'ordre attendu. **get_source** donne aussi les images d'un acte dans leur ordre, avec leur nom d'origine. Claude propose ensuite :
- **reorder_images** : toutes les images de la source, dans le bon ordre (`mediaIds`) ;
- **move_image** : une image rangée dans le mauvais acte, vers une autre source (`sourceId`, et `before` pour sa place) ;
- **add_participant** : relie à un acte une personne de l'arbre qui y est nommée sans en être le sujet (témoin, parrain, marraine, déclarant, officiant, autre), avec une précision. **update_participant** change le rôle, **remove_participant** retire le lien. **get_source** et **get_person** donnent ces liens (`mentions`) ;
- **remove_image** : retire une image de son acte (`targetId` = l'image). L'acte, ses citations et sa transcription restent, comme la même page rangée dans un autre acte. À préférer à **move_image** quand le bon acte a déjà cette page ;
- **reuse_image** : une page déjà dans l'arbre, rattachée aussi à un autre acte (`targetId` = la source, `mediaId` = l'image). **get_source** donne, pour chaque image, les autres actes de la même page (`otherActs`), et `pageSuggestions` : les pages déjà rangées pour un autre acte de la même cote et de la même vue.

Comme toujours, rien ne change avant votre accord. Les actes dont les noms ne disent rien de l'ordre ne sont pas signalés.

### Des propositions vérifiées dès leur envoi

Chaque opération n'accepte que ses propres champs, listés dans la description de **propose_change** (par exemple `kind` pour une source : civil, parish, military, notarial, census, press, other). Un champ inconnu (`path` au lieu de `file`, une faute de frappe) est refusé tout de suite, avec la liste des champs acceptés : Claude corrige sa proposition au lieu de la laisser échouer au moment où vous l'acceptez. Les propositions enregistrées avant cette règle restent applicables.

## Bien utiliser l'IA : trouver plus, dépenser moins

Écrivez **bonjour stemma84** à Claude : il donne un guide (une discussion par tâche, quel modèle, les demandes à copier, les gestes qui économisent des jetons) et les trois premières discussions à ouvrir d'après ce qui attend dans votre arbre. Le même guide se lit, sans rien coûter, dans **Réglages → Accès de l'IA → Bien utiliser l'IA**. À la première utilisation, Claude le signale en une ligne.

Les consignes que Stemma84 donne à Claude sont courtes ; le détail (images, recherches, sources, matricules, recensements, presse, actes notariés) est lu seulement quand il en a besoin.

## 4. Accepter ou refuser les propositions

**Suivi → Propositions de l'IA** (le menu affiche le nombre de propositions en attente). Chaque proposition dit **ce qu'elle fait**, **pourquoi** (l'acte, la cote, la vue, le raisonnement), quel jeton l'a faite, et le détail des champs.

![Les propositions, avec l'acte dont elles viennent](images/fr/propositions.webp)

- **L'acte** d'où vient la proposition est montré sous la raison : son titre, son dépôt, sa cote et sa vue, la vignette de sa première image, et **L'acte en ligne** quand la source a un lien. **Voir l'acte** ouvre l'image en grand, zoomable, avec la transcription à côté, pour comparer la lecture de Claude à l'acte. Claude nomme l'acte qu'il a lu (`sourceId` de **propose_change**) ; s'il ne le fait pas, Stemma84 le retrouve quand l'opération le désigne (source modifiée ou citée, sources de l'événement modifié, citation retirée).

- **Lecture à vérifier** : quand Claude n'a pas pu lire avec certitude un mot, un chiffre, un nom ou une date, il le dit (`doubt` : « le prénom peut se lire Jean ou Jeanne »). La proposition le montre dans un encadré orange, et l'image de l'acte en grand. Vérifiez sur l'acte avant d'accepter, ou refusez.

- **Aperçu** montre ce que l'accepter changerait : chaque fiche touchée (ajoutée, modifiée ou retirée), champ par champ, avant et après, changements automatiques compris (lieu créé, titre de source recalculé). La proposition est jouée « à blanc » sur une copie de l'arbre en mémoire : rien n'est enregistré, et une proposition qui échouerait le dit d'avance. Pour une image (rattacher, réutiliser), l'aperçu dit dans quelle source elle sera rangée ; l'image se voit avec **Voir l'image**.

- **Accepter** applique la modification avec votre compte, exactement comme une saisie à la main : mêmes contrôles (une date illisible est refusée), modification versionnée et inscrite au journal.
- Si Stemma84 refuse la saisie, la proposition passe **« à revoir »** avec la raison : vous pouvez la réessayer (après avoir corrigé la fiche) ou la refuser.
- **Refuser** l'écarte ; elle reste visible dans « propositions déjà traitées ». L'assistant voit le sort de ses propositions et évite de les refaire.
- **Dans l'ordre** : les propositions s'acceptent de haut en bas, dans l'ordre où l'IA les a pensées. L'IA peut ainsi proposer ensemble une nouvelle personne et ses événements. Quand l'une en demande une autre, elle dit laquelle (« À décider avant ») et ne s'accepte pas tant que l'autre attend.
- **Filtrer** : au-dessus de la liste, des boutons ne montrent qu'un genre de propositions : **Recensements** (foyers à saisir, et tout ce qui touche un recensement), **Images**, **Événements**… avec leur nombre. **Tout cocher** ne prend alors que celles qui sont affichées.
- **Plusieurs à la fois** : cochez des propositions (ou **Tout cocher**), puis **Accepter la sélection** ou **Refuser la sélection**. Elles sont appliquées l'une après l'autre ; celles que Stemma84 refuse passent « à revoir » sans arrêter les autres.
  - **Le lot continue si vous changez d'écran** : le menu montre son avancement (« 3/10 ») à côté de Propositions de l'IA, et l'écran reprend où il en est quand vous y revenez.
  - Fermer ou recharger l'onglet pendant le lot demande confirmation, car la suite ne serait pas envoyée ; ce qui est déjà accepté le reste. Relancez simplement le lot ensuite.
  - Une même proposition n'est jamais appliquée deux fois, même acceptée en même temps depuis deux onglets : la seconde demande est refusée tant que la première n'est pas finie.
- **Purger l'historique** : **Purger…**, à côté de « propositions déjà traitées », supprime les propositions acceptées ou refusées. On les supprime toutes, ou seulement celles décidées depuis plus de 30, 90, 180 ou 365 jours. Le nombre concerné s'affiche avant de confirmer. Pour n'en supprimer que certaines, chaque proposition traitée a son bouton **Supprimer**. Rien ne change dans l'arbre : ce qu'elles ont modifié reste, avec sa trace au journal d'activité. Les propositions en attente ou à revoir ne se suppriment pas : on les refuse. L'assistant ne voit plus les propositions supprimées et pourrait refaire une proposition refusée puis purgée.

Le propriétaire et les éditeurs peuvent accepter ou refuser. Un éditeur limité à une branche ne voit et ne décide que les propositions de sa propre IA. Celle-ci ne peut ni se servir du dossier d'import ou télécharger une image, ni créer une personne ou une source seule (sans la relier à sa branche), ni saisir un recensement ou un acte notarié, ni écrire dans le journal des dépouillements, ni modifier un lieu ou un dépôt.

Seules les opérations de saisie courantes sont possibles : créer ou modifier une personne, un événement, une note, une conclusion, une source, un lieu, un dépôt d'archives, une recherche ou une ligne du journal des dépouillements ; créer une correction ; citer une source ; ajouter un parent, un conjoint ou un enfant ; relier une personne nommée dans un acte ; saisir un recensement ou un acte notarié ; ranger les images des actes.

Les propositions ne suppriment presque rien. Six suppressions seulement sont possibles :

- une **citation erronée** (`delete_citation`) : l'événement et la source restent ; c'est ce qu'il faut pour corriger une source citée par des événements sans rapport, que le Contrôle des données signale ;
- le **lien d'une personne nommée dans un acte** (`remove_participant`) : la personne et l'acte restent ;
- l'**image d'un acte** (`remove_image`, `targetId` = l'image) : elle quitte cet acte seulement, son fichier est gardé, et le retrait s'annule depuis l'historique ; la proposition montre l'image visée ;
- des **recherches** (`delete_research`) : une seule (`targetId`) ou une liste (`ids`, 500 au plus) en une seule proposition ; l'événement, la source et les citations restent, et la suppression s'annule depuis l'historique. Claude a pour consigne de ne pas proposer les « Introuvable », sauf à votre demande ;
- un **foyer de recensement saisi en double** (`delete_household`), voir ci-dessous ;
- un **acte en double resté vide** (`delete_source`), voir ci-dessous.

### Proposer une conclusion

Pour une filiation incertaine ou des actes qui se contredisent, demandez par exemple « Propose une conclusion : qui est le père de Jean DUPONT ? ». Claude relit la fiche et les actes, puis propose une conclusion (`create_conclusion`) ou complète celle qui existe (`update_conclusion`).

- **La carte la montre en entier** : la question, le degré de certitude, les preuves pour et contre avec leurs actes, le texte. Un clic sur un acte l'ouvre. Pour une modification, la conclusion d'aujourd'hui est à côté de celle proposée.
- **Chacune se décide à part** : **Accepter la sélection** laisse les conclusions de côté.
- Claude doit donner au moins une preuve et un degré, et a pour consigne de citer aussi ce qui contredit sa réponse. Il ne déduit jamais une parenté du seul nom de famille.
- Une conclusion **ne change aucun lien** de l'arbre. Claude ne peut ni en supprimer, ni lire ou modifier une conclusion privée.
- Une fois acceptée, elle n'est pas privée : le récit de famille la reprend, et ceux qui voient la fiche la lisent. Vous pouvez la corriger ou la rendre privée depuis la fiche.

### Supprimer un acte en double

Un même acte se retrouve parfois deux fois dans les sources, l'un des deux étant resté vide. Claude peut proposer de supprimer celui-là (`delete_source` : `targetId` = le doublon, `keepSourceId` = l'acte à garder), une proposition par doublon. Demandez-lui par exemple « Cherche les actes en double » : le Contrôle des données les lui signale.

1. **Accepter** ne supprime rien : il ouvre la comparaison, « Sera supprimé » et « Sera gardé », avec le titre, le type, la date, la cote, la vue, les images, les citations, les personnes nommées, la date de création et l'origine quand l'historique la connaît. Les différences ressortent en couleur.
2. **Oui, supprimer ce doublon** le supprime. L'acte gardé n'est pas modifié, et la suppression s'annule depuis l'historique.

- L'acte à supprimer doit être **vide** : s'il lui reste une image, une citation, une transcription, des notes, une recherche qui l'a trouvé ou un foyer recensé, la proposition est refusée, avec ce qui reste. Claude propose alors d'abord de déplacer ce contenu, ou de supprimer le foyer en double. Le contrôle est refait à la seconde confirmation.
- **Accepter la sélection** laisse ces propositions de côté et le dit : chacune se confirme à part.
- Le serveur vérifie la seconde confirmation (`confirmation_required` sinon), et un jeton d'assistant ne peut donner aucune des deux.

### Supprimer un foyer en double

Quand un ménage a été saisi deux fois, Claude peut proposer de supprimer celui de trop (`delete_household` : `targetId` = l'identifiant du foyer, sans autre champ). **Accepter** montre le foyer et sa source ; **Oui, supprimer ce foyer** le supprime. Seuls le foyer et ses lignes partent, et la suppression s'annule depuis l'historique. **Accepter la sélection** laisse aussi ces propositions de côté. Voir [la saisie](saisie.md#supprimer-un-foyer-en-double).

Si la source du foyer est elle-même en double, Claude propose de la supprimer ensuite, une fois le foyer supprimé.

## Ce qui part chez Anthropic

Ce que Claude lit dans votre arbre (fiches, sources, transcriptions, images des actes qu'il ouvre) fait partie de la conversation et est donc envoyé à Anthropic, comme tout ce que vous tapez dans Claude. Le jeton agit au nom de la personne qui l'a créé, avec ses limites (une branche, s'il y a lieu). Celui du propriétaire voit aussi **les personnes vivantes** et les données privées. Deux exceptions : les conclusions privées lui sont cachées, et les outils de recensement masquent les personnes vivantes ou privées. Pour un usage où cela ne convient pas, ne branchez pas Claude, ou demandez-lui de ne travailler que sur une branche ancienne.

## Pour les développeurs

- Les outils sont dans [apps/mcp](../apps/mcp/src/index.ts) (paquet `@stemma84/mcp`, SDK MCP officiel). Ils n'accèdent jamais à la base : chaque outil appelle l'API HTTP avec le jeton de l'utilisateur.
- Le serveur les publie à `POST /api/mcp` ([routes/mcp.ts](../apps/server/src/routes/mcp.ts)), transport « Streamable HTTP » sans session, réponses JSON. Les appels internes passent par la même API (`app.inject`), donc par les mêmes contrôles que le navigateur.
- Le dossier d'import (`<données>/import`) est lu par `GET /api/media/import` et rangé par `POST /api/media/import/attach`, l'opération `attach_media` ([routes/media-import.ts](../apps/server/src/routes/media-import.ts)). `POST /api/media/import/fetch` (`fetch_media`) télécharge d'abord l'image ([media/remote-image.ts](../apps/server/src/media/remote-image.ts)) : adresses publiques seulement, contrôlées à la connexion et à chaque redirection.
- Les images pour l'IA : `GET /api/media` (list_media) et `GET /api/media/:id/preview` ou `GET /api/media/import/preview?path=` (view_image). L'aperçu est un JSON avec l'image en base64. Paramètres : `max`, `region=gauche,haut,largeur,hauteur`, `rotate`, `enhance=1`. La réduction et le recadrage se font avec sharp ([media/sharp-ops.ts](../apps/server/src/media/sharp-ops.ts)), livré compilé pour Docker (Intel et ARM) et pour l'application Windows ; à défaut, en JavaScript pur ([media/image-ops.ts](../apps/server/src/media/image-ops.ts)). Ils se font dans des processus à part, en nombre limité selon la machine, avec un cache sur disque ([media/image-jobs.ts](../apps/server/src/media/image-jobs.ts)). Réponses possibles en plus : 503 `server_busy` (réessayer), 503 `image_failed` ou `image_timeout`, 422 `image_too_large_for_server`.
- L'ordre des images : `GET /api/media/order-check` (outil check_image_order), `POST /api/sources/:id/images/order` (reorder_images) et `POST /api/media/:id/place` (move_image), dans [routes/media.ts](../apps/server/src/routes/media.ts).
- Un jeton ne lit que les adresses de l'arbre (liste `TOKEN_ALLOWED`) et peut appeler `POST /api/mcp`. Un jeton « propositions » peut en plus appeler `POST /api/proposals`, `/api/media/import/upload`, `/api/ai-searches`, `/api/corrections/close` et `/api/corrections/reopen` ([auth/guard.ts](../apps/server/src/auth/guard.ts)).
- Une proposition est un appel de l'API mis en attente (table `proposals`, migrations 011, 013 et 019 ; champs permis par opération : `OPERATION_FIELDS` du paquet MCP). Le serveur vérifie que la méthode et le chemin correspondent exactement à l'une des opérations prévues (`OPERATIONS` du paquet MCP), puis l'acceptation rejoue l'appel avec la session de la personne qui accepte ([routes/proposals.ts](../apps/server/src/routes/proposals.ts)).
