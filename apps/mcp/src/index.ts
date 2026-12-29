/**
 * Outils MCP de Stemma84 : ce qu'un assistant comme Claude peut faire avec l'arbre.
 *
 * Ce paquet ne touche jamais la base : chaque outil appelle l'API HTTP de
 * Stemma84 (fonction `api` fournie par l'appelant), avec le jeton d'accès de
 * l'utilisateur. Les règles de l'API s'appliquent donc telles quelles : droits,
 * personnes vivantes cachées aux lecteurs, jeton limité à l'arbre…
 *
 * Deux familles d'outils :
 *   - lecture (tout jeton) : chercher et lire les personnes, l'ascendance, les
 *     liens de parenté, les sources et leurs transcriptions, les lieux, les
 *     recherches et corrections, le contrôle des données, le tableau de bord,
 *     les fichiers du dossier d'import (images d'actes à rattacher) ;
 *   - propositions (jeton « lecture et propositions ») : `propose_change`
 *     enregistre une modification à valider ; rien ne change dans l'arbre tant
 *     que l'utilisateur ne l'a pas acceptée dans Stemma84 (écran Propositions).
 *
 * Le serveur Stemma84 publie ces outils à l'adresse /api/mcp (voir
 * apps/server/src/routes/mcp.ts et docs/ia-mcp.md).
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { MILITARY_NOTE, PHYSICAL_FIELDS, PHYSICAL_NOTE, SERVICE_FIELDS } from "@stemma84/core";

/** Rubriques d'une note de registre matricule, telles que Stemma84 les relit (packages/core/src/military.ts). */
const rubrics = (fields: readonly { fr: string }[]) => fields.map((f) => `« **${f.fr}** : … »`).join(", ");

/** Appel de l'API HTTP de Stemma84 avec le jeton de l'utilisateur. */
export type ApiCaller = (method: "GET" | "POST", path: string, body?: unknown) => Promise<{ status: number; data: unknown }>;

export interface ServerOptions {
  /** Version de Stemma84, montrée à l'assistant. */
  version: string;
  /** Le jeton permet-il de proposer des modifications ? */
  canPropose: boolean;
}

/** Ce que l'assistant lit en se connectant : à quoi sert ce serveur et comment s'en servir. */
const INSTRUCTIONS = `Stemma84 est un logiciel de généalogie (arbre familial français : actes d'état civil et registres paroissiaux, dates du calendrier républicain possibles).
- Commencez par search_persons pour trouver une personne et son identifiant, puis get_person pour sa fiche complète (événements, sources citées, parents, unions, enfants).
- Consanguinité, implexe, « nos familles se croisent-elles ? » : list_related_couples. Jumeaux, triplés : list_multiple_births. Un lien n'est donné que s'il est établi dans l'arbre ; n'en déduisez jamais un du seul nom de famille.
- Les sources (actes) ont une transcription, une cote et une vue : get_source.
- Personnes nommées dans un acte sans en être le sujet (témoins, parrain, marraine, déclarant, officiant, parent cité) : si elles sont dans l'arbre, proposez add_participant sur l'événement de l'acte. Un même nom ne suffit pas : vérifiez l'âge, le métier, le domicile ou la parenté écrits dans l'acte, et dites dans doubt ce qui reste incertain. Regardez d'abord mentions (get_source) pour ne pas refaire un lien. Pour la presse, cite_source reste la règle.
- Lire et transcrire un acte : vous voyez les images vous-même, sans que l'utilisateur ait à les ouvrir. list_media liste les images de l'arbre avec leurs noms (filtre untranscribed : les actes pas encore transcrits) ; get_source donne celles d'un acte ; list_import_files celles du dossier d'import. view_image montre d'abord la page entière réduite (une image à la fois : le serveur n'en traite que peu en même temps, ne les demandez pas en parallèle) ; lisez ensuite l'écriture partie par partie (region, en bandes horizontales d'un quart ou d'un cinquième de la page, plus petites pour un passage difficile ; enhance pour une encre pâle, rotate pour une page de travers). Transcrivez ligne à ligne, sans moderniser l'orthographe, avec les conventions de Stemma84 : [illisible], [?] après un mot douteux, [sic], […] pour un passage omis. Une page porte souvent plusieurs actes : ne transcrivez que celui de la source. Proposez ensuite update_source avec transcription, et dans la raison la cote, la vue et ce qui reste douteux. Si la source a déjà une transcription, montrez les différences au lieu de la remplacer sans le dire. Les recherches à faire et les corrections à apporter sont listées par list_research et list_corrections. Ce qui a déjà été parcouru aux archives, avec ou sans résultat, est dans list_search_log : consultez-le avant de conseiller un registre à dépouiller ou de proposer une recherche. Quand l'utilisateur vous dit avoir dépouillé un registre, proposez create_search_log ; n'en proposez jamais pour un registre qu'il n'a pas parcouru lui-même, et ne tenez pas la lecture d'un seul acte pour le dépouillement d'un registre.
- Pour proposer des recherches et des corrections, partez de find_leads, puis vérifiez dans les actes (get_source, get_person) :
  · recherche (create_research) : ce que l'utilisateur doit chercher aux archives à partir de l'existant : un acte manquant (naissance, mariage, décès…), un enfant ou un parent nommé dans un acte transcrit mais absent de l'arbre ;
  · correction (create_correction) : une source sans image de l'acte, un lien manquant (source rattachée à personne, acte qui nomme une personne de l'arbre sans lui être lié), une faute de saisie (nom, date, lieu différents de l'acte), une incohérence de check_data.
  Regardez d'abord list_research, list_corrections et list_proposals pour ne rien proposer deux fois.
- Images d'actes à rattacher : l'utilisateur copie ses fichiers dans le dossier d'import du serveur. list_import_files les liste, avec ce que Stemma84 lit dans leur nom (match : source trouvée, événement sans source, plusieurs sources possibles, rien, ou « known » déjà dans l'arbre). Pour chaque fichier, vérifiez avec get_source ou get_person, puis proposez l'opération attach_media (une proposition par fichier) : sourceId quand la source existe, eventId quand l'événement n'a pas encore de source (elle sera créée et citée ; un événement qui a déjà une source est refusé : prenez alors sourceId). Statut « confirm », ou refus source_may_exist : l'acte est peut-être déjà dans l'arbre, cité nulle part ; lisez les sources données. Si c'est lui, proposez attach_media avec sourceId, puis cite_source pour le citer sur l'événement ; sinon eventId avec newSource: true. Ne créez jamais un second acte sans l'avoir vérifié. Ne proposez rien pour un fichier « known » ou déjà « proposed ». Si plusieurs sources sont possibles et que rien ne permet de choisir, dites-le à l'utilisateur au lieu de proposer. Le TIFF et le BMP sont acceptés : Stemma84 les convertit en JPEG en les rangeant (un TIFF de plusieurs pages donne une image par page) ; rien à signaler à l'utilisateur. Ignorez les coupures de presse et les photos de famille : seules les images d'actes sont concernées pour l'instant. Dans la raison, donnez le nom du fichier et ce qui le rattache (cote, vue, personne, type d'acte).
- Image d'un acte trouvé en ligne : quand l'utilisateur demande de récupérer l'image, proposez fetch_media avec l'adresse directe de l'image (celle du fichier JPEG, PNG, TIFF ou PDF, par exemple une adresse IIIF), relevée sur la page de l'acte ; ne la devinez pas, et ne donnez pas l'adresse de la visionneuse. Le serveur de l'utilisateur la télécharge à l'acceptation, sans compte ni cookie. Ne le proposez pas pour un site qui demande une connexion, des conditions à accepter ou un contrôle anti-robot, ni quand ses conditions interdisent le téléchargement automatique : donnez le lien de la page à l'utilisateur, qui téléchargera l'image et la déposera sur l'acte ou dans le dossier d'import. Si vous avez déjà le fichier de l'image (l'utilisateur vous l'a joint, et vous pouvez lire ses octets avec un outil d'exécution de code), déposez-le avec upload_import_file, après avoir annoncé à l'utilisateur ce que cela coûterait en jetons et obtenu son accord si l'image dépasse 20 Ko, puis proposez attach_media avec le chemin rendu. N'inventez jamais ces octets : sans accès au fichier lui-même, demandez à l'utilisateur de le déposer. Même chose si la proposition échoue (list_proposals : fetch_refused, fetch_not_image) ; ne cherchez pas à contourner le refus.
- Ordre des images d'un acte (recto puis verso, vues successives) : check_image_order liste les actes dont les images ne suivent pas les noms des fichiers d'origine, avec l'ordre attendu ; get_source donne les images d'un acte dans leur ordre (images, avec originalName et view) et imageOrder quand l'ordre semble faux. Vérifiez les noms (une vue 0071 avant 0072, un recto avant le verso), puis proposez reorder_images (toutes les images de la source, dans le bon ordre). Une image rangée dans le mauvais acte se déplace avec move_image ; si le bon acte a déjà cette page (images[].otherActs), ou si l'image n'a rien à faire dans l'acte, retirez-la avec remove_image, après l'avoir regardée (view_image).
- Une page de registre porte souvent plusieurs actes (un baptême et une sépulture sur la même vue). Chaque acte a alors sa propre image, copie de la même page rangée sous son nom : images[].otherActs (get_source) dit quels autres actes partagent la page. Quand get_source donne pageSuggestions (même cote, même vue, déjà rangée pour un autre acte) et que vous lisez l'acte sur cette page, proposez reuse_image (targetId = la source, mediaId) plutôt que de demander un nouveau fichier. attach_media accepte aussi un fichier identique à une image d'un autre acte ; il n'est refusé que si la source visée a déjà cette page (already_attached). Pour rattacher plusieurs fichiers d'un même acte depuis le dossier d'import, faites une seule proposition attach_media avec « files » (dans l'ordre) plutôt qu'une par fichier : elles iront dans la même source.
- Cote et vue d'après le lien : beaucoup de liens d'archives contiennent le nom de l'image affichée (« FRAD030_5E1234_0071.jpg » : cote 5 E 1234, vue 71) ou des paramètres « cote= », « vue= ». find_leads les liste (corrections.linkClues) quand ils manquent ou diffèrent de la source ; proposez update_source avec callNumber et/ou view en citant le lien dans la raison. Si la source a déjà une cote différente, signalez l'écart plutôt que de remplacer sans raison.
- Dépôts d'archives : list_repositories donne ceux de l'arbre (nom, type, département, nombre de sources). Quand l'acte que vous proposez vient d'un dépôt absent de l'arbre (des archives municipales, un autre département, un service d'archives militaires), ne laissez pas la source sans dépôt : mettez newRepository {name, kind, departmentCode} dans create_source, update_source ou le newSource de cite_source ; le dépôt est créé à l'acceptation, ou repris s'il existe déjà sous ce nom. Nommez-le comme le service se nomme (« Archives départementales du Gard », « Archives municipales de Nîmes », « Service historique de la Défense »). Pour corriger un dépôt existant (site, adresse électronique, département) : update_repository.
- Lieux : list_places donne ceux de l'arbre. Plusieurs lieux portent souvent le même nom (Vienne en Isère, Vienne en Autriche ; Saint-Martin dans bien des départements) : dans create_event et update_event, passez placeId quand le lieu est déjà dans l'arbre ; sinon placeName avec placeDepartment (en France) ou placeCountry (ailleurs), d'après l'acte, pour ne pas le confondre avec un homonyme. create_place crée un lieu seul ; update_place corrige un lieu existant (pays, département, coordonnées), par exemple un lieu étranger rangé à tort en France.
- Une source citée par des événements sans rapport (check_data : unrelated_citations, par exemple deux mariages de couples différents pour un seul acte de mariage) a sans doute une citation erronée ; seules les preuves directes comptent. Lisez l'acte avec get_source, puis proposez delete_citation (targetId = l'identifiant de la citation dans get_source) pour celle qui ne correspond pas, en donnant la cote et la vue dans la raison.
- Acte en double (check_data : duplicate_sources, même dépôt, même cote, même vue) : une page porte souvent plusieurs actes, ce n'est donc qu'un signalement. Lisez les deux avec get_source (titre, numéro, date, images, citations, createdAt et origin). Si c'est bien le même acte, proposez delete_source pour celui qui est vide (targetId), avec keepSourceId, et dites dans la raison pourquoi c'est le même. S'il lui reste quelque chose, proposez d'abord de le déplacer vers le bon acte (move_image, cite_source puis delete_citation, update_source), et delete_source seulement une fois ces propositions acceptées ; s'il ne reste qu'une recherche, signalez-le à l'utilisateur.
- Registres matricules (source de type military, événement MILI) : une fiche occupe souvent une moitié de double page ; regardez la page entière, puis lisez la fiche par bandes (état civil et signalement en haut, détail des services au milieu, localités successives à droite ou en bas). Transcrivez-la dans la source, puis proposez deux notes de la personne, à part des autres (create_note, ou update_note si elles existent déjà : get_person les montre) :
  · note « ${MILITARY_NOTE.fr} » : ${rubrics(SERVICE_FIELDS)} ;
  · note « ${PHYSICAL_NOTE.fr} » : ${rubrics(PHYSICAL_FIELDS)}.
  Une rubrique par ligne, son nom en gras suivi de « : », dans cet ordre ; une rubrique de plusieurs lignes (détail des services, localités) continue sur les lignes suivantes, sans ligne vide ; omettez une rubrique que la fiche ne donne pas. Recopiez les mentions comme elles sont écrites. Gardez ce qu'une note existante contient d'autre. Proposez aussi l'événement MILI (date d'incorporation, corps dans details) s'il manque, avec la source citée, et signalez dans la raison les résidences (RESI) et la profession que la fiche apporte, sans les créer sans les vérifier.
- Recensements : find_missing_censuses dit quelles listes chercher pour une personne, list_censuses ce qui est déjà saisi et les images qui attendent (toEnter). Pour saisir un foyer : ouvrez l'image (view_image, puis agrandissez ligne par ligne), lisez tout le ménage, cherchez chaque personne avec search_persons, puis une seule proposition enter_census avec le ménage entier. Recopiez le lien avec le chef comme il est écrit, sans en déduire de parenté ; dites dans doubt, ligne par ligne, ce qui se lit mal. Une image trouvée en ligne se récupère avec fetch_media, une fois la source créée.
- Articles de presse (source de type press) : document = titre du journal, documentDate = date du numéro, page, pressColumn (colonne), articleGenre (birth, marriage, death, obituary, news, legal, military, honour, other), url = lien Gallica ou RetroNews, transcription = le texte de l'article recopié tel qu'il est imprimé. Titre : « Genre - Journal - date » (« Avis de décès - Le Petit Exemple - 14 juillet 1934 »). Sur une page entière de journal, cherchez d'abord l'article (view_image puis zoom par zones) et transcrivez seulement lui. Ensuite :
  · chaque personne nommée déjà dans l'arbre : cite_source avec personId, sourceId = l'article, evidence direct, note = son rôle dans l'article comme il est écrit (« le défunt », « sa veuve », « son gendre ») ; l'article apparaît alors sur sa fiche et sur la frise chronologique ;
  · une personne nommée absente de l'arbre : create_research (ce qu'il faut chercher pour la relier, l'acte attendu), pas create_person ; l'utilisateur la crée s'il le veut ;
  · ce que l'article apprend : un événement (create_event : décès, obsèques BURI, mariage, décoration EVEN…) daté d'après l'article et citant l'article, une profession (OCCU) ou un domicile (RESI) à la date du numéro ;
  · un récit (fait divers, nécrologie, procès) : une note de la personne (create_note) qui le résume en citant le journal et la date, sans le recopier en entier.
  Un avis paraît souvent quelques jours après l'événement : écrivez « avant le 14 juillet 1934 » quand l'article ne donne pas la date.
- Pour débarrasser l'utilisateur des recherches terminées, à sa demande : list_research (status found), puis une seule proposition delete_research avec la liste ids. Ne proposez pas de supprimer les introuvables (not_found) : leurs notes disent où l'on a déjà cherché.
- Les notes de la fiche, dont les notes de recherche, sont celles de l'utilisateur : servez-vous-en comme pistes, mais ne les transformez pas en recherches ou en corrections à sa place.
- Vous ne modifiez jamais l'arbre directement. Avec un jeton qui le permet, propose_change enregistre une proposition que l'utilisateur accepte ou refuse dans Stemma84. Expliquez toujours la raison et la source (cote, vue, acte) de chaque proposition, et donnez sourceId (l'acte lu) : l'utilisateur voit alors l'acte à côté de la proposition. Quand un mot, un chiffre, un nom ou une date reste douteux à la lecture, dites-le dans doubt (« le nom peut se lire DUPONT ou DUPOND ») au lieu de choisir en silence : la proposition est alors signalée à vérifier sur l'acte.
- Les dates s'écrivent comme dans l'application : « 12 mars 1825 », « vers 1790 », « avant 1802 », « 13 frimaire an II ».`;

/** Texte sans accents ni majuscules, pour chercher. */
const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

const text = (value: unknown) => ({ content: [{ type: "text" as const, text: typeof value === "string" ? value : JSON.stringify(value, null, 1) }] });
const failure = (message: string) => ({ isError: true, content: [{ type: "text" as const, text: message }] });

/** Opérations que l'assistant peut proposer, et l'appel de l'API qui les appliquera une fois acceptées. */
export const OPERATIONS = {
  create_person: { method: "POST", path: () => "/api/persons", target: false, fields: "given, surname, sex (M, F ou U) ; sa naissance est créée vide, create_event BIRT la complète" },
  update_person: {
    method: "PATCH",
    path: (id: string) => `/api/persons/${id}`,
    target: true,
    fields: "given, surname, nickname, sex, occupation, title, isPrivate, isComplete, tags",
  },
  add_relative: {
    method: "POST",
    path: (id: string) => `/api/persons/${id}/relatives`,
    target: true,
    fields:
      "relation (father, mother, partner, child, sibling), puis personId (quelqu'un de l'arbre) ou newPerson {given, surname, sex} ; familyId (couple déjà existant, pour un enfant), kind (married, unmarried, unknown), childRelation (biological, adopted, foster, legitimated, unknown)",
  },
  create_event: {
    method: "POST",
    path: () => "/api/events",
    target: false,
    fields:
      "personId ou familyId, type (code GEDCOM : BIRT, BAPM, DEAT, BURI, MARR, OCCU, RESI, CENS…), date, placeName (commune) ou placeId, placeDepartment (code du département français, « 38 ») ou placeCountry (« Autriche ») pour dire lequel des lieux de ce nom (créé s'il manque), placeDetail (hameau, rue), age (âge de la personne écrit dans l'acte : « 35 ans », « 3 mois »), husbandAge et wifeAge (âges des époux dans un acte de mariage), details, notes, label (pour une profession, OCCU : le métier, un événement par métier)",
  },
  update_event: { method: "PATCH", path: (id: string) => `/api/events/${id}`, target: true, fields: "date, placeName ou placeId, placeDepartment ou placeCountry, placeDetail, age, husbandAge, wifeAge, details, notes, label, researchState" },
  create_note: { method: "POST", path: () => "/api/notes", target: false, fields: "personId ou familyId, title, text" },
  update_note: { method: "PATCH", path: (id: string) => `/api/notes/${id}`, target: true, fields: "title, text" },
  create_source: {
    method: "POST",
    path: () => "/api/sources",
    target: false,
    fields: "title, titleAuto (true : titre recalculé automatiquement ; false : titre gardé tel quel), kind (civil, parish, military, notarial, census, press, other), nature (original, copy, index, transcription, other), repositoryId (dépôt d'archives de l'arbre, voir list_repositories) ou newRepository {name, kind (AD, AM, AN, SHD, press, private, online, other), departmentCode, website} pour un dépôt absent de l'arbre (créé à l'acceptation, ou repris s'il existe déjà sous ce nom), callNumber (cote), view (vue), recordNumber (numéro d'acte), url, documentDate (pour la presse : date du numéro), transcription, author, document (pour la presse : titre du journal), page, pressColumn (colonne), articleGenre (presse : birth, marriage, death, obituary, news, legal, military, honour, other), classification, notes, certainty (0 à 3), isPrivate",
  },
  update_source: {
    method: "PATCH",
    path: (id: string) => `/api/sources/${id}`,
    target: true,
    fields: "title, titleAuto (true : titre recalculé automatiquement ; false : titre gardé tel quel), kind (civil, parish, military, notarial, census, press, other), nature (original, copy, index, transcription, other), repositoryId (dépôt d'archives de l'arbre, voir list_repositories) ou newRepository {name, kind (AD, AM, AN, SHD, press, private, online, other), departmentCode, website} pour un dépôt absent de l'arbre (créé à l'acceptation, ou repris s'il existe déjà sous ce nom), callNumber (cote), view (vue), recordNumber (numéro d'acte), url, documentDate (pour la presse : date du numéro), transcription, author, document (pour la presse : titre du journal), page, pressColumn (colonne), articleGenre (presse : birth, marriage, death, obituary, news, legal, military, honour, other), classification, notes, certainty (0 à 3), isPrivate ; seuls les champs donnés changent",
  },
  cite_source: {
    method: "POST",
    path: () => "/api/citations",
    target: false,
    fields: "eventId (ou personId, familyId), sourceId (source existante) ou newSource {title, kind, callNumber, view, repositoryId ou newRepository {name, kind, departmentCode}}, quality (0 à 3), evidence (direct, indirect, negative, unknown), note",
  },
  add_participant: {
    method: "POST",
    path: () => "/api/participants",
    target: false,
    fields:
      "eventId (l'événement que prouve l'acte : citations[].eventId de get_source), personId (une personne déjà dans l'arbre), role (witness : témoin, godfather : parrain, godmother : marraine, declarant : déclarant, officiant, other : autre personne citée), note (comme l'acte le dit : « oncle de l'époux, 45 ans, cultivateur »). Relie à l'acte une personne qui y est nommée sans en être le sujet",
  },
  update_participant: {
    method: "PATCH",
    path: (id: string) => `/api/participants/${id}`,
    target: true,
    fields: "role, note ; targetId = le lien (mentions[].id de get_source ou de get_person)",
  },
  remove_participant: {
    method: "DELETE",
    path: (id: string) => `/api/participants/${id}`,
    target: true,
    fields: "aucun (fields vide) ; targetId = le lien (mentions[].id de get_source ou de get_person). La personne et l'acte restent",
  },
  create_repository: {
    method: "POST",
    path: () => "/api/repositories",
    target: false,
    fields: "name (« Archives départementales du Gard »), kind (AD, AM, AN, SHD, press, private, online, other), departmentCode (« 30 », pour AD et AM), website, email. Un dépôt du même nom existe déjà : il est repris, sans doublon",
  },
  create_place: {
    method: "POST",
    path: () => "/api/places",
    target: false,
    fields:
      "name (« Vienne »), country (« France » par défaut, sinon « Autriche », « Italie »…), departmentCode (« 38 », en France seulement), departmentName, regionName, postalCode, gps (« 48.2082, 16.3738 »). Un lieu de même nom, département et code postal existe déjà : il est repris, sans doublon",
  },
  update_place: {
    method: "PATCH",
    path: (id: string) => `/api/places/${id}`,
    target: true,
    fields:
      "name, country, departmentCode, departmentName, regionName, postalCode, gps (\"\" retire le lieu de la carte) ; targetId = le lieu (list_places). Pour un lieu pris à tort pour une commune française (Vienne en Autriche rangée en Isère) : country, departmentCode \"\", departmentName \"\", regionName \"\", postalCode \"\" et gps",
  },
  update_repository: {
    method: "PATCH",
    path: (id: string) => `/api/repositories/${id}`,
    target: true,
    fields: "name, kind, departmentCode, website, email ; targetId = le dépôt (list_repositories)",
  },
  delete_citation: {
    method: "DELETE",
    path: (id: string) => `/api/citations/${id}`,
    target: true,
    fields: "aucun (fields vide) ; targetId = identifiant de la citation, donné par get_source (citations[].id). Pour retirer une citation erronée : l'événement et la source restent",
  },
  delete_source: {
    method: "POST",
    path: (id: string) => `/api/sources/${id}/delete-duplicate`,
    target: true,
    fields:
      "keepSourceId (obligatoire : la source à garder) ; targetId = la source à supprimer, le doublon. Seulement pour un acte créé deux fois, dont l'un est vide : refusé (source_not_empty) tant qu'il lui reste une image, une citation, une transcription, des notes ou une recherche qui l'a trouvé. Une proposition par doublon ; l'utilisateur compare les deux actes et confirme deux fois, et peut annuler depuis l'historique",
  },
  create_research: {
    method: "POST",
    path: () => "/api/research",
    target: false,
    fields: "personId ou familyId, eventId (l'événement de l'arbre dont on cherche l'acte, quand il existe : la recherche se fermera seule quand il aura une source), eventType, expectedDate, departmentCode, whereToSearch, register, repositoryId (le dépôt d'archives, list_repositories ; sans lui : les AD du département), estimatedView, url, priority (1 à 5), notes",
  },
  update_research: { method: "PATCH", path: (id: string) => `/api/research/${id}`, target: true, fields: "status (todo, in_progress, found, not_found), foundCallNumber, notes, priority" },
  delete_research: {
    method: "POST",
    path: () => "/api/research/delete",
    target: false,
    fields:
      "targetId = la recherche (list_research), ou ids : une liste d'identifiants (500 au plus), pour une seule proposition. L'événement, la source et les citations restent ; l'utilisateur peut annuler depuis l'historique. Pour les recherches trouvées (status found) ; pas pour les introuvables (not_found), dont les notes disent où l'on a déjà cherché, sauf si l'utilisateur le demande",
  },
  create_search_log: {
    method: "POST",
    path: () => "/api/search-log",
    target: false,
    fields:
      "journal des dépouillements (ce que l'utilisateur a parcouru aux archives) : commune (obligatoire), acts (obligatoire : liste parmi birth, marriage, death, tables, census, military, notary, other), yearFrom (obligatoire), yearTo, result (obligatoire : found, nothing, partial = à reprendre), departmentCode, searchedFor (noms ou actes cherchés), register (cote, vues), url, searchedOn (AAAA-MM-JJ), notes (lacunes, ce qui a été trouvé). Vérifiez d'abord list_search_log",
  },
  update_search_log: {
    method: "PATCH",
    path: (id: string) => `/api/search-log/${id}`,
    target: true,
    fields: "les mêmes que create_search_log ; targetId = la ligne (list_search_log). Par exemple terminer un registre « à reprendre »",
  },
  enter_census: {
    method: "POST",
    path: () => "/api/census",
    target: false,
    fields:
      "un foyer de recensement en entier, en une seule proposition : date (« 1901 », obligatoire), placeName ou placeId (commune), placeDepartment ou placeCountry, placeDetail (adresse, hameau, numéro de ménage), members (obligatoire : toutes les lignes du ménage dans l'ordre de la liste, le chef en premier), notes, puis la source : sourceId (le recensement déjà dans l'arbre), ou sourceId avec otherHousehold: true (un autre foyer de la même page : il aura sa propre source et la même image), ou newSource {repositoryId, callNumber, view, url}. Chaque ligne de members : given, surname, sex (M, F), age (« 35 ans ») ou birthYear (1866), selon ce qui est écrit, occupation, relation (le lien avec le chef, tel qu'il est écrit), personId (la personne de l'arbre que vous pensez reconnaître), doubt (ce que vous lisez mal sur cette ligne). L'utilisateur ouvre la page préremplie à côté de l'image, corrige, choisit les fiches et les liens de parenté, puis enregistre : ne proposez à part ni ces personnes, ni leurs événements, ni leurs liens",
  },
  create_correction: {
    method: "POST",
    path: () => "/api/corrections",
    target: false,
    fields: "personId, familyId ou eventId, problem (obligatoire), proposedFix, reference, subject",
  },
  attach_media: {
    method: "POST",
    path: () => "/api/media/import/attach",
    target: false,
    fields:
      "file (chemin donné par list_import_files) ou files (liste de chemins : les images d'un même acte, recto puis verso ou vues successives, rangées ensemble dans cet ordre), puis sourceId (source existante : l'image y est rangée) ou eventId (événement sans source : une source est créée, citée par l'événement, et l'image y est rangée) ; view (vue), callNumber (cote) et title, facultatifs, pour une source créée. Si l'événement a déjà une source, la proposition est refusée (event_has_source, avec la liste des sources) ; si l'acte est peut-être déjà dans l'arbre sans être cité, elle l'est aussi (source_may_exist, avec les sources possibles). Vérifiez-les (get_source), puis mettez sourceId, ou newSource: true pour créer quand même une autre source : l'utilisateur choisira lui-même en acceptant. Une fois acceptée, la réponse donne sourceId (où l'image est rangée) et sourceCreated",
  },
  fetch_media: {
    method: "POST",
    path: () => "/api/media/import/fetch",
    target: false,
    fields:
      "url (adresse directe de l'image ou du PDF, en https) ou urls (10 au plus : les vues d'un même acte, dans l'ordre), puis sourceId (source existante) ou eventId (événement sans source : la source est créée, citée et reçoit l'image), comme attach_media ; pour une source créée : callNumber (cote), view (vue), title, pageUrl (la page de l'acte sur le site, qui devient le lien de la source) et newRepository {name, kind, departmentCode}. Le serveur de l'utilisateur télécharge l'image quand il accepte ; rien ne passe par vous",
  },
  reorder_images: {
    method: "POST",
    path: (id: string) => `/api/sources/${id}/images/order`,
    target: true,
    fields: "mediaIds : les identifiants de TOUTES les images de la source (get_source, images[].id), chacune une fois, dans le bon ordre ; targetId = la source",
  },
  move_image: {
    method: "POST",
    path: (id: string) => `/api/media/${id}/place`,
    target: true,
    fields: "sourceId (la source où ranger l'image ; absent : sa source actuelle), before (identifiant de l'image devant laquelle la mettre ; absent : à la fin) ; targetId = l'image (images[].id de get_source)",
  },
  remove_image: {
    method: "POST",
    path: (id: string) => `/api/media/${id}/remove`,
    target: true,
    fields:
      "aucun (fields vide) ; targetId = l'image (images[].id de get_source). Retire l'image de cet acte seulement : la même page rangée dans un autre acte (otherActs) n'est pas touchée, et l'acte, ses citations et sa transcription restent. Le fichier est gardé et l'utilisateur peut annuler depuis l'historique",
  },
  reuse_image: {
    method: "POST",
    path: (id: string) => `/api/sources/${id}/images/reuse`,
    target: true,
    fields:
      "mediaId (une image déjà dans l'arbre : images[].id ou pageSuggestions[].mediaId de get_source) ; targetId = la source (l'acte) qui doit aussi avoir cette page. L'image reste dans son acte ; une copie est rangée dans la source visée, sous le nom de cet acte",
  },
} as const;
export type Operation = keyof typeof OPERATIONS;

const SOURCE_FIELDS = [
  "title", "kind", "titleAuto", "repositoryId", "callNumber", "view", "recordNumber", "url", "transcription",
  "document", "author", "classification", "notes", "documentDate", "certainty", "nature", "isPrivate",
  "page", "pressColumn", "articleGenre", "newRepository",
] as const;
const EVENT_FIELDS = [
  "type", "label", "date", "time", "placeId", "placeName", "placeDepartment", "placeCountry", "placeDetail", "placeDetailGps", "tags", "age", "husbandAge", "wifeAge", "details", "notes", "researchState", "isPrivate",
] as const;
const RESEARCH_FIELDS = [
  "eventType", "expectedDate", "departmentCode", "whereToSearch", "register", "estimatedView", "landmark", "toCompare",
  "origin", "foundCallNumber", "notes", "url", "priority", "registerReliability", "status", "repositoryId",
] as const;
const SEARCH_LOG_FIELDS = ["commune", "departmentCode", "acts", "yearFrom", "yearTo", "result", "searchedFor", "register", "url", "searchedOn", "notes"] as const;

/**
 * Champs que chaque opération accepte dans `fields` (ceux que lit la route de
 * l'API). Un autre champ est refusé dès la proposition : sinon il serait
 * ignoré, ou ferait échouer l'acceptation bien plus tard.
 */
export const OPERATION_FIELDS: Record<Operation, readonly string[]> = {
  create_person: ["given", "surname", "sex"],
  update_person: ["given", "surname", "nickname", "sex", "occupation", "title", "isPrivate", "isComplete", "tags", "labels"],
  add_relative: ["relation", "personId", "newPerson", "familyId", "kind", "childRelation"],
  create_event: ["personId", "familyId", ...EVENT_FIELDS],
  update_event: EVENT_FIELDS,
  create_note: ["personId", "familyId", "title", "text", "isPrivate"],
  update_note: ["title", "text", "isPrivate"],
  create_source: SOURCE_FIELDS,
  update_source: SOURCE_FIELDS,
  cite_source: ["eventId", "personId", "familyId", "sourceId", "newSource", "quality", "evidence", "note"],
  delete_citation: [],
  delete_source: ["keepSourceId"],
  add_participant: ["eventId", "personId", "role", "note"],
  update_participant: ["role", "note"],
  remove_participant: [],
  create_repository: ["name", "kind", "departmentCode", "website", "email"],
  update_repository: ["name", "kind", "departmentCode", "website", "email"],
  create_place: ["name", "country", "departmentCode", "departmentName", "regionName", "postalCode", "gps"],
  update_place: ["name", "country", "departmentCode", "departmentName", "regionName", "postalCode", "gps"],
  create_research: ["personId", "familyId", "eventId", ...RESEARCH_FIELDS],
  update_research: RESEARCH_FIELDS,
  delete_research: ["ids"],
  create_search_log: SEARCH_LOG_FIELDS,
  update_search_log: SEARCH_LOG_FIELDS,
  enter_census: ["date", "placeId", "placeName", "placeDepartment", "placeCountry", "placeDetail", "members", "notes", "sourceId", "otherHousehold", "newSource"],
  create_correction: ["personId", "familyId", "eventId", "problem", "subject", "proposedFix", "reference", "checkedOn", "status"],
  attach_media: ["file", "files", "sourceId", "eventId", "newSource", "view", "callNumber", "title"],
  fetch_media: ["url", "urls", "sourceId", "eventId", "newSource", "view", "callNumber", "title", "pageUrl", "newRepository"],
  reorder_images: ["mediaIds"],
  move_image: ["sourceId", "before"],
  remove_image: [],
  reuse_image: ["mediaId"],
};

/** Champs de `fields` que l'opération ne connaît pas (vide : tout va bien). */
export function unknownFields(operation: Operation, fields: Record<string, unknown>): string[] {
  const known = new Set(OPERATION_FIELDS[operation]);
  return Object.keys(fields).filter((k) => !known.has(k));
}

/** Crée le serveur MCP (un par requête : il ne garde rien entre deux appels). */
export function createStemmaMcpServer(api: ApiCaller, options: ServerOptions): McpServer {
  const server = new McpServer({ name: "stemma84", title: "Stemma84 (généalogie)", version: options.version }, { instructions: INSTRUCTIONS });

  /** Personnes citées dans une réponse : { id, name, years }. */
  const named = (people: Record<string, { given: string; surname: string; years: string }>) => (id: string) => {
    const p = people[id];
    return { id, name: [p?.surname, p?.given].filter(Boolean).join(" "), years: p?.years ?? "" };
  };

  /** Appelle l'API et met en forme la réponse, ou l'erreur. */
  const call = async (method: "GET" | "POST", path: string, body?: unknown, shape: (data: any) => unknown = (d) => d) => {
    const { status, data } = await api(method, path, body);
    if (status >= 400) {
      const { error, ...details } = (data as Record<string, unknown> | null) ?? {};
      const code = typeof error === "string" ? error : `http_${status}`;
      // Détails donnés par le serveur (champs inconnus, sources déjà liées…) : utiles pour corriger la proposition.
      const extra = Object.keys(details).length ? ` Détails : ${JSON.stringify(details)}` : "";
      return failure(`Stemma84 a refusé la demande (${status}, ${code}).${extra}`);
    }
    return text(shape(data));
  };
  const q = (params: Record<string, string | number | undefined>) =>
    Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== "")
      .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
      .join("&");
  const readOnly = { readOnlyHint: true, openWorldHint: false } as const;

  server.registerTool(
    "search_persons",
    {
      title: "Chercher des personnes",
      description: "Cherche dans l'arbre par nom et/ou prénom (sans tenir compte des accents). Sans texte, renvoie les premières personnes de la liste. Donne l'identifiant, le nom, le sexe, les années de naissance et de décès et le numéro Sosa.",
      inputSchema: { query: z.string().optional().describe("Nom, prénom, ou les deux (« dupont jean »)"), limit: z.number().int().min(1).max(200).optional() },
      annotations: readOnly,
    },
    async ({ query, limit }) =>
      call("GET", "/api/persons", undefined, (list: Record<string, unknown>[]) => {
        const words = fold(query ?? "").split(/\s+/).filter(Boolean);
        const found = list.filter((p) => {
          const name = fold(`${p.surname ?? ""} ${p.given ?? ""}`);
          return words.every((w) => name.includes(w));
        });
        return {
          total: found.length,
          persons: found.slice(0, limit ?? 50).map((p) => ({
            id: p.id,
            name: `${p.surname ?? ""} ${p.given ?? ""}`.trim(),
            sex: p.sex,
            birth: p.birthYear ?? null,
            death: p.deathYear ?? null,
            sosa: p.sosa ?? null,
          })),
        };
      }),
  );

  server.registerTool(
    "get_person",
    {
      title: "Fiche d'une personne",
      description: "Fiche complète : noms, sexe, métier, événements (dates, lieux, sources citées), parents, frères et sœurs, unions et enfants, notes, recherches en cours, conclusions écrites par l'utilisateur sur les cas difficiles (question, preuves pour et contre, degré : certain, probable, possible, open = non tranché ; respectez ce degré et ne présentez pas comme établi ce qui n'est que probable), et les actes d'autres personnes où elle est nommée (mentions : témoin, parrain, déclarant…).",
      inputSchema: { id: z.string().describe("Identifiant de la personne (search_persons)") },
      annotations: readOnly,
    },
    async ({ id }) => call("GET", `/api/persons/${encodeURIComponent(id)}`),
  );

  server.registerTool(
    "get_ancestors",
    {
      title: "Ascendance",
      description: "Les ancêtres d'une personne sur plusieurs générations (arbre en cartes), avec naissance, mariage et décès.",
      inputSchema: { id: z.string(), generations: z.number().int().min(1).max(15).optional().describe("Nombre de générations (4 par défaut)") },
      annotations: readOnly,
    },
    async ({ id, generations }) => call("GET", `/api/tree?${q({ id, up: generations ?? 4 })}`),
  );

  server.registerTool(
    "get_descendants",
    {
      title: "Descendance",
      description: "L'arbre de descendance d'une personne (vue compacte) : enfants, petits-enfants…, avec l'âge au décès et le lien de parenté.",
      inputSchema: { id: z.string() },
      annotations: readOnly,
    },
    async ({ id }) => call("GET", `/api/tree/compact?${q({ ref: id, top: id })}`),
  );

  server.registerTool(
    "get_kinship",
    {
      title: "Lien de parenté",
      description: "Le lien de parenté entre deux personnes (« cousin issu de germain »…), avec l'ancêtre commun. Pour savoir si des conjoints sont apparentés, voyez plutôt list_related_couples.",
      inputSchema: { a: z.string(), b: z.string() },
      annotations: readOnly,
    },
    async ({ a, b }) => call("GET", `/api/tree/kinship?${q({ a, b })}`),
  );

  server.registerTool(
    "list_related_couples",
    {
      title: "Couples apparentés et croisements",
      description:
        "couples : les unions dont les conjoints ont un ancêtre commun (implexe), avec le lien en clair, les degrés civil et canonique, chaque lien indépendant (ancêtres communs et les deux lignées), et le coefficient de consanguinité des enfants. crossings : les unions entre deux parents par le sang de l'individu principal qui ne sont pas parents entre eux (par exemple un oncle paternel marié à une cousine maternelle), avec le lien de chacun. Seuls les liens connus dans l'arbre comptent : un même nom de famille ne suffit pas.",
      inputSchema: {},
      annotations: readOnly,
    },
    async () => {
      const crossings = await api("GET", "/api/related/crossings");
      return call("GET", "/api/related/couples", undefined, (d) => {
        const who = named(d.people);
        const c = crossings.status === 200 ? (crossings.data as any) : { rootId: null, crossings: [], people: {} };
        const root = named(c.people);
        return {
          couples: d.couples.map(({ a, b, links, seniorSex: _s, ...rest }: any) => ({
            ...rest,
            spouses: [who(a), who(b)],
            links: links.map((l: any) => ({ ...l, ancestors: l.ancestors.map(who), pathA: l.pathA.map(who), pathB: l.pathB.map(who) })),
          })),
          crossings: c.crossings.map(({ a, b, kinA, kinB, ...rest }: any) => ({
            ...rest,
            spouses: [
              { ...root(a), kinship: kinA.kinship, branch: kinA.branch },
              { ...root(b), kinship: kinB.kinship, branch: kinB.branch },
            ],
          })),
          mainPerson: c.rootId ? root(c.rootId) : null,
        };
      });
    },
  );

  server.registerTool(
    "list_multiple_births",
    {
      title: "Naissances multiples",
      description:
        "Jumeaux, triplés… : enfants d'un même couple nés à un jour près (dates complètes seulement), ou indiqués à la main. status : detected (d'après les dates), confirmed ou dismissed (décidé par l'utilisateur). stats : part des accouchements, sexes, périodes, branches, survie à 1 an, familles qui en comptent plusieurs.",
      inputSchema: {},
      annotations: readOnly,
    },
    async () =>
      call("GET", "/api/related/births", undefined, (d) => {
        const who = named(d.people);
        return { births: d.births.map(({ key: _k, members, parents, ...rest }: any) => ({ ...rest, children: members.map(who), parents: parents.map(who) })), stats: d.stats };
      }),
  );

  server.registerTool(
    "get_timeline",
    {
      title: "Chronologie d'une vie",
      description: "Les événements de la vie d'une personne et de ses proches, dans l'ordre.",
      inputSchema: { id: z.string() },
      annotations: readOnly,
    },
    async ({ id }) => call("GET", `/api/tree/timeline?${q({ id })}`),
  );

  server.registerTool(
    "list_sources",
    {
      title: "Sources",
      description: "Les sources (actes) de l'arbre, avec la cote, le dépôt d'archives, le nombre de citations et d'images, et si elles sont transcrites. Filtre facultatif sur le titre ou la cote.",
      inputSchema: { query: z.string().optional(), limit: z.number().int().min(1).max(500).optional() },
      annotations: readOnly,
    },
    async ({ query, limit }) =>
      call("GET", "/api/sources", undefined, (list: Record<string, unknown>[]) => {
        const words = fold(query ?? "").split(/\s+/).filter(Boolean);
        const found = list.filter((s) => words.every((w) => fold(`${s.title ?? ""} ${s.callNumber ?? ""}`).includes(w)));
        return { total: found.length, sources: found.slice(0, limit ?? 100) };
      }),
  );

  server.registerTool(
    "get_source",
    {
      title: "Une source",
      description: "Une source complète : titre, type, dépôt, cote, vue, date, lien, transcription, notes, date de création (createdAt) et origine (origin : app = enregistrée dans Stemma84, proposal = proposition de l'IA, sync = application Windows, null = inconnue), ce qui la cite (événements, personnes), les autres personnes qui y sont nommées (mentions : rôle, personne, événement), et ses images dans leur ordre (images : id, à passer à view_image pour la lire, originalName = nom du fichier d'origine, fileName, view, otherActs = les autres actes, sourceId et title, rangés sur la même page) ; imageOrder : l'ordre attendu d'après les noms quand il diffère de l'ordre actuel, sinon null ; pageSuggestions : les pages déjà dans l'arbre pour la même cote et la même vue, rangées dans un autre acte (mediaId, fileName, view, sourceId, title), à reprendre avec reuse_image si l'acte y figure.",
      inputSchema: { id: z.string() },
      annotations: readOnly,
    },
    async ({ id }) => call("GET", `/api/sources/${encodeURIComponent(id)}`),
  );

  server.registerTool(
    "list_places",
    {
      title: "Lieux",
      description: "Les lieux de l'arbre (communes, avec département et coordonnées quand elles sont connues).",
      inputSchema: { query: z.string().optional() },
      annotations: readOnly,
    },
    async ({ query }) =>
      call("GET", "/api/places", undefined, (list: Record<string, unknown>[]) => {
        const words = fold(query ?? "").split(/\s+/).filter(Boolean);
        return list.filter((p) => words.every((w) => fold(JSON.stringify(p)).includes(w))).slice(0, 200);
      }),
  );

  server.registerTool(
    "get_place_events",
    {
      title: "Ce qui s'est passé en un lieu",
      description: "Les événements d'un lieu (naissances, mariages, décès…) avec les personnes concernées.",
      inputSchema: { id: z.string() },
      annotations: readOnly,
    },
    async ({ id }) => call("GET", `/api/places/${encodeURIComponent(id)}/events`),
  );

  server.registerTool(
    "list_research",
    {
      title: "Recherches à faire",
      description: "Les actes à trouver aux archives : personne, acte, date attendue, commune, registre, vue estimée, priorité, statut.",
      inputSchema: { status: z.enum(["todo", "in_progress", "found", "not_found"]).optional() },
      annotations: readOnly,
    },
    async ({ status }) => call("GET", "/api/research", undefined, (list: Record<string, unknown>[]) => (status ? list.filter((r) => r.status === status) : list)),
  );

  server.registerTool(
    "list_search_log",
    {
      title: "Journal des dépouillements",
      description:
        "Les registres que l'utilisateur a déjà parcourus aux archives, avec ou sans résultat : commune, département, types d'actes (acts), années, résultat (found, nothing, partial = à reprendre), ce qui était cherché, cote, remarques. À consulter avant de conseiller une recherche. Filtres facultatifs : commune (sans accents), year (une année couverte), act.",
      inputSchema: {
        commune: z.string().max(200).optional(),
        year: z.number().int().min(1000).max(2100).optional(),
        act: z.enum(["birth", "marriage", "death", "tables", "census", "military", "notary", "other"]).optional(),
      },
      annotations: readOnly,
    },
    async ({ commune, year, act }) =>
      call("GET", "/api/search-log", undefined, (list: { commune: string; acts: string[]; yearFrom: number; yearTo: number }[]) => {
        const words = fold(commune ?? "").split(/[-\s]+/).filter(Boolean);
        return list.filter(
          (e) => words.every((w) => fold(e.commune).includes(w)) && (!year || (e.yearFrom <= year && year <= e.yearTo)) && (!act || e.acts.includes(act)),
        );
      }),
  );

  server.registerTool(
    "list_repositories",
    {
      title: "Dépôts d'archives",
      description: "Les dépôts d'archives de l'arbre : identifiant, nom, type (AD, AM, AN, SHD, press, private, online, other), département, site, adresse électronique, nombre de sources. Pour ranger une source dans le bon dépôt (repositoryId), ou savoir qu'il faut en créer un (newRepository).",
      inputSchema: {},
      annotations: readOnly,
    },
    async () => call("GET", "/api/repositories"),
  );

  server.registerTool(
    "get_entourage",
    {
      title: "Témoins et voisins qui reviennent",
      description:
        "witnesses : personnes témoin, parrain, marraine ou déclarant dans au moins deux actes d'un même foyer. neighbours : foyers différents à la même adresse. Chaque piste donne ses actes ; linked : l'arbre relie déjà ces personnes. Ce sont des pistes pour choisir les actes à lire : n'en déduisez jamais un lien de parenté, et ne proposez aucun lien sur cette seule base.",
      inputSchema: { personId: z.string().optional().describe("Limiter aux pistes d'une personne") },
      annotations: readOnly,
    },
    async ({ personId }) => call("GET", `/api/entourage?${q({ personId })}`),
  );

  server.registerTool(
    "list_censuses",
    {
      title: "Foyers recensés",
      description:
        "Les foyers des recensements de l'arbre : clé (key, pour get_census), date, commune, adresse, membres, source. toEnter : les recensements (sources) dont le foyer n'est pas encore saisi, avec leur nombre d'images. Filtres facultatifs : query (noms, adresse), commune, year, personId. Les personnes vivantes ou privées sont masquées et comptées dans hidden, comme les noms sans fiche des recensements récents.",
      inputSchema: {
        query: z.string().max(200).optional(),
        commune: z.string().max(200).optional(),
        year: z.number().int().min(1000).max(2100).optional(),
        personId: z.string().optional(),
      },
      annotations: readOnly,
    },
    async ({ query, commune, year, personId }) => call("GET", `/api/census?${q({ q: query, commune, year, personId })}`),
  );

  server.registerTool(
    "get_census",
    {
      title: "Un foyer recensé",
      description:
        "Un foyer en entier : chaque membre avec son âge, son métier et le lien avec le chef tel qu'il est écrit (relation), et la comparaison avec le recensement précédent quand l'utilisateur l'a choisi : présents, arrivées, départs, avec ce que l'arbre en sait (facts). Le lien écrit n'est pas une filiation établie, et une absence n'est pas un décès : n'en déduisez rien, ce sont des pistes. hidden : des lignes sont masquées, la comparaison peut être incomplète.",
      inputSchema: { key: z.string().max(110).describe("La clé donnée par list_censuses") },
      annotations: readOnly,
    },
    async ({ key }) => call("GET", `/api/census/household?${q({ key })}`),
  );

  server.registerTool(
    "find_missing_censuses",
    {
      title: "Recensements manquants d'une personne",
      description:
        "Les recensements français (1836 à 1946) où une personne devait figurer d'après sa naissance et son décès, et que l'arbre n'a pas : année, âge, famille en vie cette année-là, dernier lieu connu. Pour savoir quelle liste chercher. Toutes les listes n'ont pas été conservées ; consultez list_search_log avant de conseiller un registre. birthKnown false : sans naissance connue, rien ne peut être calculé.",
      inputSchema: { personId: z.string() },
      annotations: readOnly,
    },
    async ({ personId }) => call("GET", `/api/census/missing?${q({ personId })}`),
  );

  server.registerTool(
    "find_leads",
    {
      title: "Pistes de recherches et de corrections",
      description:
        "Ce que Stemma84 repère pour vous aider à proposer recherches et corrections. research : actes sans source ni recherche (unsourcedActs), personnes sans parents dont un acte transcrit est cité, à lire pour y trouver les parents (withoutParents), couples sans enfant (couplesWithoutChildren). corrections : sources sans image de l'acte (sourcesWithoutImage), sources liées à personne (sourcesNotCited), sources dont le lien (permalien) contient une cote ou une vue absente ou différente de celle saisie (linkClues, avec fromLink : la cote et la vue lues dans le lien). Chaque liste donne son total et au plus 200 lignes. Ce sont des pistes : vérifiez dans les actes avant de proposer.",
      inputSchema: {},
      annotations: readOnly,
    },
    async () => call("GET", "/api/research/leads"),
  );

  server.registerTool(
    "list_import_files",
    {
      title: "Fichiers du dossier d'import",
      description:
        "Les images d'actes (JPEG, PNG, WebP, TIFF, BMP, PDF) que l'utilisateur a copiées dans le dossier d'import du serveur, à rattacher aux sources : chemin, taille, date, proposed (une proposition attend déjà) et match, ce que Stemma84 lit dans le nom du fichier. view_image (importFile = le chemin) montre le fichier, pour vérifier l'acte avant de proposer. match.status : source (sourceId trouvé), event (eventId sans source), confirm (eventId sans source, mais l'acte est peut-être déjà dans l'arbre : candidates, à vérifier avant de proposer), ambiguous (candidates), none (rien), known (déjà dans l'arbre). Par pages de 200 au plus : offset et limit.",
      inputSchema: { offset: z.number().int().min(0).optional(), limit: z.number().int().min(1).max(500).optional() },
      annotations: readOnly,
    },
    async ({ offset, limit }) => call("GET", `/api/media/import?${q({ offset, limit })}`),
  );

  server.registerTool(
    "list_media",
    {
      title: "Images de l'arbre (médiathèque)",
      description:
        "Les images et documents rangés dans l'arbre : images d'actes (dans leur source) et portraits. Pour chacun : id (à passer à view_image), fileName (nom du fichier d'origine), storedName (nom du fichier rangé, qui dit le dépôt, la cote, la vue, le type d'acte et la personne), mimeType, sizeBytes, source (id, title, view), people (personnes de l'acte), otherActs (autres actes de la même page). Recherche sans accents sur les noms de fichiers, le titre de la source et les noms des personnes ; filtre par sourceId ou par kind. Par pages : offset et limit.",
      inputSchema: {
        query: z.string().max(200).optional().describe("Mots à chercher : nom, cote, type d'acte, nom de fichier…"),
        kind: z.enum(["act", "portrait"]).optional(),
        sourceId: z.string().optional().describe("Seulement les images de cette source"),
        untranscribed: z.boolean().optional().describe("Seulement les images d'actes dont la source n'a pas encore de transcription"),
        offset: z.number().int().min(0).optional(),
        limit: z.number().int().min(1).max(200).optional(),
      },
      annotations: readOnly,
    },
    async ({ query, kind, sourceId, untranscribed, offset = 0, limit = 50 }) => {
      const { status, data } = await api("GET", "/api/media");
      if (status >= 400) return failure(`Stemma84 a refusé la demande (${status}).`);
      type Item = { kind: string; fileName: string; storedName?: string; source: { id: string; title: string } | null; people: { surname: string; given: string }[] };
      let items = data as Item[];
      if (untranscribed) {
        const sources = await api("GET", "/api/sources");
        const done = new Set(((sources.data ?? []) as { id: string; hasTranscription: boolean }[]).filter((s) => s.hasTranscription).map((s) => s.id));
        items = items.filter((m) => m.source && !done.has(m.source.id));
      }
      const words = fold(query ?? "").split(/\s+/).filter(Boolean);
      items = items.filter(
        (m) =>
          (!kind || m.kind === kind) &&
          (!sourceId || m.source?.id === sourceId) &&
          words.every((w) => fold(`${m.fileName} ${m.storedName ?? ""} ${m.source?.title ?? ""} ${m.people.map((p) => `${p.given} ${p.surname}`).join(" ")}`).includes(w)),
      );
      return text({ total: items.length, offset, items: items.slice(offset, offset + limit) });
    },
  );

  server.registerTool(
    "view_image",
    {
      title: "Ouvrir une image",
      description:
        "Montre une image d'acte pour la lire ou la transcrire : une image de l'arbre (mediaId : list_media, ou images[].id de get_source) ou un fichier du dossier d'import (importFile : le chemin de list_import_files). Sans region, l'image entière réduite (environ 1 500 pixels de côté) : de quoi voir la page et situer les actes. Pour lire l'écriture, demandez ensuite une partie : region = { left, top, width, height } en fractions de 0 à 1 de la largeur et de la hauteur (par exemple { left: 0, top: 0.5, width: 1, height: 0.25 } : le quart de la page sous le milieu, à pleine largeur) ; plus la partie est petite, plus elle est agrandie. rotate tourne l'image (90, 180, 270, sens des aiguilles d'une montre) ; enhance passe en gris contrasté pour une encre pâle. Le JPEG, le PNG, le TIFF (première page) et le BMP se recadrent ; un WebP léger s'affiche tel quel ; le PDF ne s'affiche pas.",
      inputSchema: {
        mediaId: z.string().optional(),
        importFile: z.string().optional(),
        region: z.object({ left: z.number().min(0).max(1), top: z.number().min(0).max(1), width: z.number().min(0.02).max(1), height: z.number().min(0.02).max(1) }).optional(),
        maxSide: z.number().int().min(400).max(2000).optional().describe("Plus grand côté de l'image renvoyée (1568 par défaut)"),
        rotate: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).optional(),
        enhance: z.boolean().optional(),
      },
      annotations: readOnly,
    },
    async ({ mediaId, importFile, region, maxSide, rotate, enhance }) => {
      if (!mediaId === !importFile) return failure("view_image : donnez mediaId (une image de l'arbre) ou importFile (un fichier du dossier d'import), l'un des deux.");
      const params = q({
        max: maxSide,
        region: region ? [region.left, region.top, region.width, region.height].join(",") : undefined,
        rotate,
        enhance: enhance ? 1 : undefined,
      });
      const path = mediaId ? `/api/media/${encodeURIComponent(mediaId)}/preview?${params}` : `/api/media/import/preview?${q({ path: importFile })}&${params}`;
      const { status, data } = await api("GET", path);
      const answer = (data ?? {}) as { error?: string; mimeType?: string; data?: string; width?: number; height?: number; original?: { width: number; height: number } };
      if (status >= 400) {
        if (answer.error === "preview_unsupported")
          return failure(`Ce fichier (${answer.mimeType}) ne peut pas être affiché : le PDF et un WebP lourd ne le sont pas.`);
        if (answer.error === "server_busy")
          return failure("Serveur occupé : d'autres images sont déjà en cours de traitement ou en attente. Réessayez dans quelques secondes, en demandant les images une à la fois plutôt qu'en parallèle.");
        if (answer.error === "image_timeout" || answer.error === "image_failed")
          return failure("Cette image n'a pas pu être traitée (trop lourde ou abîmée) ; le serveur, lui, continue de répondre. Réessayez dans un moment ; si l'échec se répète, dites-le à l'utilisateur.");
        if (answer.error === "image_too_large_for_server")
          return failure("Cette image est trop grande pour la mémoire de ce serveur (Stemma84 refuse de la décoder plutôt que de tomber). Dites-le à l'utilisateur : il peut donner plus de mémoire au conteneur, ou réduire le scan.");
        if (answer.error === "image_unreadable" || answer.error === "image_too_large")
          return failure(answer.error === "image_too_large" ? "Cette image est trop grande pour être ouverte (plus de 150 millions de pixels)." : "Ce fichier d'image est illisible (abîmé ou d'un format inconnu).");
        return failure(`Stemma84 a refusé la demande (${status}, ${answer.error ?? "erreur"}).`);
      }
      const size = answer.original?.width ? `Original ${answer.original.width} × ${answer.original.height} pixels ; ` : "";
      const part = region ? `partie left ${region.left}, top ${region.top}, width ${region.width}, height ${region.height}` : "image entière";
      return {
        content: [
          { type: "text" as const, text: `${size}${part}, renvoyée en ${answer.width || "?"} × ${answer.height || "?"} pixels.` },
          { type: "image" as const, data: String(answer.data), mimeType: String(answer.mimeType) },
        ],
      };
    },
  );

  server.registerTool(
    "check_image_order",
    {
      title: "Ordre des images des actes",
      description:
        "Les actes (sources) dont les images ne sont pas dans l'ordre de leurs noms de fichier d'origine (vues, recto et verso, folios, copies numérotées) : sourceId, titre, current (les images dans l'ordre actuel : id, fileName d'origine, view), expected (identifiants dans l'ordre attendu) et expectedNames. Les actes dont les noms ne disent rien de l'ordre ne sont pas listés. Pour corriger : propose_change reorder_images.",
      inputSchema: { sourceIds: z.array(z.string()).max(200).optional().describe("Seulement ces sources (toutes par défaut)") },
      annotations: readOnly,
    },
    async ({ sourceIds }) => call("GET", `/api/media/order-check?${q({ sources: sourceIds?.join(",") })}`),
  );
  server.registerTool(
    "list_corrections",
    {
      title: "Corrections à apporter",
      description: "Les erreurs repérées dans l'arbre et ce qu'il faudrait corriger, avec leur statut.",
      inputSchema: {},
      annotations: readOnly,
    },
    async () => call("GET", "/api/corrections"),
  );

  server.registerTool(
    "check_data",
    {
      title: "Contrôle des données",
      description: "Les incohérences trouvées par Stemma84 : doublons probables (personnes, couples, événements, actes), dates impossibles entre personnes, sexe inconnu, branches isolées… chacune expliquée.",
      inputSchema: {},
      annotations: readOnly,
    },
    async () => call("GET", "/api/checks"),
  );

  server.registerTool(
    "tree_overview",
    {
      title: "Vue d'ensemble de l'arbre",
      description: "Le tableau de bord : nombre de personnes, d'ancêtres, d'événements, de sources et de lieux ; répartitions par période et par génération ; noms, prénoms, métiers et communes les plus fréquents ; taux d'implexe (ancestors.implex, et implex par génération) ; nombre de couples apparentés par degré, de croisements et de naissances multiples (related).",
      inputSchema: {},
      annotations: readOnly,
    },
    async () => call("GET", "/api/dashboard"),
  );

  server.registerTool(
    "list_proposals",
    {
      title: "Propositions déjà faites",
      description: "Les propositions de modification déjà envoyées et leur sort (en attente, acceptée, refusée), pour ne pas proposer deux fois la même chose.",
      inputSchema: { status: z.enum(["pending", "accepted", "rejected", "failed"]).optional() },
      annotations: readOnly,
    },
    async ({ status }) => call("GET", `/api/proposals?${q({ status })}`),
  );

  if (options.canPropose) {
    const operations = Object.keys(OPERATIONS) as [Operation, ...Operation[]];
    const help = operations.map((op) => `- ${op}${OPERATIONS[op].target ? " (targetId obligatoire)" : ""} : ${OPERATIONS[op].fields}`).join("\n") + "\nUn champ qui n'est pas listé pour l'opération est refusé.";
    server.registerTool(
      "propose_change",
      {
        title: "Proposer une modification",
        description: `Enregistre une modification de l'arbre que l'utilisateur acceptera ou refusera dans Stemma84 (écran Propositions). Rien ne change avant son accord. Une proposition = une opération. Opérations et champs de \`fields\` :\n${help}`,
        inputSchema: {
          operation: z.enum(operations),
          targetId: z.string().optional().describe("Identifiant de ce qui est modifié (personne, événement, source…), pour les opérations qui en ont besoin"),
          fields: z.record(z.string(), z.unknown()).describe("Les champs de l'opération, voir la description"),
          summary: z.string().min(3).max(300).describe("Ce que fait la modification, en une phrase lisible (« Ajouter le décès de Jean DUPONT le 3 mai 1871 à Nîmes »)"),
          reason: z.string().min(3).max(4000).describe("Pourquoi : l'acte ou le document qui le justifie (cote, vue), le raisonnement"),
          sourceId: z
            .string()
            .optional()
            .describe("La source (l'acte, l'article, la fiche matricule) que vous avez lue pour faire cette proposition : Stemma84 montre son image et son lien à côté de la proposition. Donnez-la chaque fois que la proposition vient d'un acte de l'arbre."),
          doubt: z
            .string()
            .max(1000)
            .optional()
            .describe("Ce que vous n'avez pas pu lire avec certitude dans l'acte : un mot, un chiffre, un nom, une date (« le prénom peut se lire Jean ou Jeanne », « l'âge : 35 ou 36 »). Stemma84 le signale et montre l'acte d'emblée. Omettez-le quand la lecture est sûre."),
        },
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
      },
      async ({ operation, targetId, fields, summary, reason, sourceId, doubt }) => {
        const op = OPERATIONS[operation];
        if (op.target && !targetId) return failure(`L'opération ${operation} demande targetId.`);
        if (operation === "reorder_images" && (!Array.isArray(fields.mediaIds) || fields.mediaIds.length < 2))
          return failure("reorder_images : mettez dans fields.mediaIds les identifiants de toutes les images de la source (get_source), dans le bon ordre.");
        if (operation === "attach_media" && !fields.sourceId && !fields.eventId)
          return failure("attach_media : mettez sourceId (source existante) ou eventId (événement sans source) dans fields, avec file ; targetId ne sert pas pour cette opération.");
        if (operation === "fetch_media" && ((!fields.url && !fields.urls) || (!fields.sourceId && !fields.eventId)))
          return failure("fetch_media : mettez dans fields url (ou urls), l'adresse directe de l'image, et sourceId (source existante) ou eventId (événement sans source).");
        if (operation === "delete_source" && typeof fields.keepSourceId !== "string")
          return failure("delete_source : mettez dans fields.keepSourceId la source à garder ; targetId est le doublon à supprimer.");
        const unknown = unknownFields(operation, fields);
        if (unknown.length)
          return failure(
            `${operation} : champ(s) inconnu(s) ${unknown.join(", ")}. Champs acceptés : ${OPERATION_FIELDS[operation].join(", ") || "aucun (fields vide)"}.${operation === "attach_media" && (unknown.includes("path") || unknown.includes("filePath")) ? " Le chemin du fichier va dans « file »." : ""}`,
          );
        let body = fields;
        if (operation === "delete_research") {
          // Une recherche (targetId) ou plusieurs (fields.ids) : une seule proposition.
          const listed = fields.ids === undefined ? [] : fields.ids;
          if (!Array.isArray(listed) || !listed.every((x) => typeof x === "string")) return failure("delete_research : fields.ids est une liste d'identifiants de recherches.");
          const ids = [...new Set([...(targetId ? [targetId] : []), ...(listed as string[])])];
          if (ids.length === 0 || ids.length > 500) return failure("delete_research : donnez targetId (une recherche) ou fields.ids (de 1 à 500 recherches), d'après list_research.");
          body = { ids };
        }
        const path = op.path(encodeURIComponent(targetId ?? ""));
        return call("POST", "/api/proposals", { operation, method: op.method, path, body, summary, reason, sourceId, doubt }, (p: { id: string }) => ({
          proposal: p.id,
          status: "pending",
          message:
            operation === "enter_census"
              ? "Proposition enregistrée : l'utilisateur ouvrira la page préremplie dans Stemma84 (Propositions de l'IA), la corrigera et l'enregistrera."
              : "Proposition enregistrée : elle s'appliquera quand l'utilisateur l'aura acceptée dans Stemma84.",
        }));
      },
    );

    server.registerTool(
      "upload_import_file",
      {
        title: "Déposer une image dans le dossier d'import",
        description:
          "Dépose une image d'acte (JPEG, PNG, WebP, TIFF, BMP ou PDF, 30 Mo au plus) dans le dossier d'import de l'utilisateur. Rien ne change dans l'arbre : proposez ensuite attach_media avec le chemin rendu (file). Il faut avoir le fichier lui-même : ses octets en base64, et son empreinte, calculés par un outil d'exécution de code, jamais écrits de mémoire. Un gros fichier s'envoie en morceaux : découpez les octets, encodez chaque morceau, envoyez part = 1 sans uploadId, puis les suivants avec l'uploadId rendu. Au dernier morceau, l'empreinte et le format sont vérifiés, et la réponse donne file, size et match (comme list_import_files). Un fichier du même nom n'est jamais écrasé. Un envoi inachevé est effacé après une heure. COÛT : l'image passe par la conversation et consomme beaucoup du forfait de l'utilisateur, environ 700 jetons par Ko (une page de registre de 500 Ko : plus de 300 000). AVANT tout envoi, regardez la taille du fichier. Au-delà de 20 Ko, dites à l'utilisateur la taille et le coût estimé, proposez les moyens presque gratuits (déposer lui-même l'image sur l'acte dans Stemma84, ou fetch_media si elle a une adresse directe), et attendez son accord ; le serveur refuse sinon (upload_costly). Un accord vaut pour l'image dont vous avez parlé, pas pour les suivantes. Ne réduisez pas l'image sans le dire : l'écriture deviendrait illisible.",
        inputSchema: {
          fileName: z.string().min(1).max(150).describe("Nom du fichier, sans dossier (« AD30_5E1234_0071_naissance_DUPONT_Jean.jpg ») : la cote, la vue et la personne aident à retrouver l'acte"),
          content: z.string().min(1).describe("Le morceau du fichier, en base64"),
          part: z.number().int().min(1).max(2000).optional().describe("Numéro du morceau, à partir de 1 (1 par défaut)"),
          parts: z.number().int().min(1).max(2000).optional().describe("Nombre total de morceaux (1 par défaut), le même à chaque envoi"),
          uploadId: z.string().max(100).optional().describe("Rendu par le premier morceau, à redonner aux suivants"),
          size: z.number().int().min(1).optional().describe("Taille du fichier complet, en octets ; obligatoire au premier morceau quand il y en a plusieurs"),
          costAccepted: z.boolean().optional().describe("true seulement si l'utilisateur, prévenu de la taille et du coût estimé en jetons, a répondu qu'il accepte pour cette image"),
          sha256: z.string().max(64).optional().describe("Empreinte SHA-256 du fichier complet, en hexadécimal ; obligatoire au premier morceau"),
        },
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      },
      async (part) => call("POST", "/api/media/import/upload", part),
    );
  }

  return server;
}
