/**
 * Fabrique les pages du wiki GitHub : node scripts/wiki.mjs <dossier>
 *
 * Rien n'est écrit deux fois. Les pages viennent :
 *   - de l'aide de l'application (apps/web/src/help/help-fr.ts et help-en.ts),
 *     une page par sujet ;
 *   - des documents de docs/ utiles à qui installe ou emploie Stemma84 ;
 *   - de docs/wiki/ pour ce qui n'existe que là (accueil, premiers pas, questions).
 *
 * .github/workflows/wiki.yml lance ce script, et ne met le wiki en ligne qu'au
 * changement de version 0.x (pas sur un correctif). Chaque page porte une marque :
 * une page marquée qui n'est plus fabriquée est retirée, une page écrite à la main dans le wiki sous un autre nom n'est jamais touchée.
 * Un lien vers une page ou un titre absent arrête tout, pour ne pas publier un wiki cassé.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { helpFr } from "../apps/web/src/help/help-fr.ts";
import { helpEn } from "../apps/web/src/help/help-en.ts";

const ROOT = path.join(import.meta.dirname, "..");
const REPO = process.env.GITHUB_REPOSITORY || "brice30/stemma84";
const MARK = "<!-- page fabriquée par scripts/wiki.mjs : ne pas la modifier ici -->";

/** Sujet de l'aide → page en français, page en anglais ; dans l'ordre du menu. Le nom de la page est aussi le titre affiché. */
const HELP = [
  ["Tous les jours", "Everyday use", [
    ["dashboard", "Le-tableau-de-bord", "The-dashboard"],
    ["people", "Les-individus", "People"],
    ["person", "La-fiche-d'une-personne", "A-person's-record"],
    ["tree", "Les-arbres", "The-trees"],
    ["treePrint", "Imprimer-l'arbre", "Printing-the-tree"],
    ["chronology", "La-chronologie", "The-timeline"],
    ["places", "Les-lieux-et-la-carte", "Places-and-the-map"],
  ]],
  ["Sources et images", "Sources and images", [
    ["sources", "Les-sources", "Sources"],
    ["source", "La-fiche-d'une-source", "A-source's-record"],
    ["deed", "Les-actes-notariés", "Notarial-deeds"],
    ["actEntry", "Saisir-un-acte", "Entering-a-record"],
    ["census", "Les-recensements", "Censuses"],
    ["media", "Les-médias", "Media"],
  ]],
  ["Suivi", "Follow-up", [
    ["research", "Les-recherches-à-faire", "Research-to-do"],
    ["entourage", "L'entourage-qui-revient", "Recurring-associates"],
    ["roadmap", "La-feuille-de-route", "The-visit-plan"],
    ["searchLog", "Le-journal-des-dépouillements", "The-archive-log"],
    ["corrections", "Les-corrections", "Corrections"],
    ["proposals", "Les-propositions-de-l'IA", "AI-proposals"],
    ["contributions", "Les-messages-de-la-famille", "Family-messages"],
    ["history", "L'historique-des-modifications", "Change-history"],
  ]],
  ["Outils", "Tools", [
    ["checks", "Le-contrôle-des-données", "Data-checks"],
    ["cleanup", "Le-ménage", "Clean-up"],
    ["gedcom", "Import-et-export-GEDCOM", "GEDCOM-import-and-export"],
    ["story", "Le-récit-de-famille", "The-family-story"],
    ["givenNames", "Les-prénoms", "Given-names"],
    ["calendar", "Le-calendrier-républicain", "The-republican-calendar"],
  ]],
  ["Réglages", "Settings", [
    ["settings.trees", "Plusieurs-arbres", "Several-trees"],
    ["settings.accounts", "Comptes-et-partage", "Accounts-and-sharing"],
    ["settings.backups", "Les-sauvegardes", "Backups"],
    ["settings.storage", "Espace-disque", "Disk-space"],
    ["settings.tokens", "Brancher-Claude", "Connecting-Claude"],
    ["settings.dictionaries", "Les-dictionnaires", "Dictionaries"],
    ["settings.places", "Les-pays", "Countries"],
    ["settings.display", "L'affichage", "Display"],
    ["settings.security", "La-sécurité-du-compte", "Account-security"],
    ["settings.sync", "Synchroniser-un-portable", "Syncing-a-laptop"],
    ["settings.devices", "Les-appareils-connectés", "Signed-in-devices"],
    ["settings.activity", "Le-journal-d'activité", "Activity-log"],
    ["settings.about", "À-propos", "About"],
  ]],
];
/**
 * Captures d'un sujet d'aide (docs/images/fr et docs/images/en, prises par scripts/captures/run.mjs) :
 * [place, fichier, légende, légende anglaise]. Place 0 : après l'introduction ; n : sous le n-ième titre.
 */
const SHOTS = {
  dashboard: [[0, "tableau-de-bord", "Le tableau de bord", "The dashboard"], [1, "statistiques", "Naissances et décès, générations, couples apparentés", "Births and deaths, generations, related couples"]],
  people: [[0, "individus", "La liste et la fiche choisie", "The list and the chosen record"]],
  person: [[0, "fiche", "Une fiche en lecture", "A record, read-only"], [2, "fiche-modifier", "La même fiche après un clic sur « Modifier »", "The same record after a click on “Edit”"], [3, "service-militaire", "Ce que donne un registre matricule", "What a military register gives"], [8, "conclusion", "Une conclusion : preuves pour, preuves contre, degré de certitude", "A conclusion: evidence for and against, degree of certainty"]],
  tree: [[0, "arbre", "Les ascendants", "Ancestors"], [1, "arbre-sablier", "Le sablier : ancêtres et descendants", "The hourglass: ancestors and descendants"], [1, "arbre-descendants", "Les descendants", "Descendants"], [1, "arbre-eventail", "L'éventail, une couleur par grand-parent", "The fan, one colour per grandparent"], [1, "arbre-compact", "L'arbre compact", "The compact tree"], [1, "arbre-complet", "L'affichage complet", "The whole tree"]],
  treePrint: [[0, "arbre-imprimer", "Les réglages et l'aperçu de la feuille", "The settings and the sheet preview"]],
  chronology: [[0, "chronologie", "La vie d'une personne sur la frise", "A person's life on the timeline"]],
  places: [[1, "lieux", "La carte et ce qui s'est passé dans une commune", "The map and what happened in a town"], [2, "lieux-index", "L'index des lieux", "The places index"]],
  sources: [[0, "sources", "La liste des sources", "The list of sources"]],
  source: [[0, "source", "Un acte de naissance, son image et sa transcription", "A birth record, its image and transcription"], [7, "presse", "Un article de presse", "A newspaper article"]],
  deed: [[0, "acte-notarie", "Un contrat de mariage détaillé", "A marriage contract in detail"]],
  actEntry: [[0, "saisir-un-acte", "L'image à gauche, la page à remplir à droite", "The image on the left, the page to fill in on the right"], [1, "recensement", "Un foyer de recensement lu par l'IA, à vérifier", "A census household read by the AI, to be checked"]],
  census: [[0, "recensements", "Un foyer déplié", "A household unfolded"]],
  media: [[0, "medias", "La médiathèque", "The media library"]],
  research: [[0, "recherches", "Les recherches à faire", "Research to do"]],
  entourage: [[0, "entourage", "Un témoin qui revient d'un acte à l'autre", "A witness who comes back from one record to the next"]],
  roadmap: [[0, "feuille-de-route", "Les recherches rangées par dépôt, commune et registre", "Research sorted by repository, town and register"]],
  searchLog: [[0, "journal", "Le journal des dépouillements", "The archive log"], [1, "journal-ia", "Les recherches de l'IA", "The AI's searches"]],
  corrections: [[0, "corrections", "Les corrections en cours", "Corrections in progress"]],
  proposals: [[0, "propositions", "Des propositions qui attendent votre décision", "Proposals waiting for your decision"]],
  contributions: [[0, "messages", "Un message à lire", "A message to read"]],
  history: [[0, "historique", "Les dernières modifications", "The latest changes"]],
  checks: [[0, "controle", "Des incohérences trouvées dans l'arbre", "Inconsistencies found in the tree"]],
  cleanup: [[0, "menage", "L'écran Ménage", "The Clean-up screen"]],
  gedcom: [[0, "gedcom", "L'import, et le choix de ce que contient l'export", "Importing, and choosing what the export contains"]],
  story: [[0, "recit", "Un récit écrit à partir des fiches", "A story written from the records"]],
  givenNames: [[0, "prenoms", "Les prénoms de l'arbre", "The given names of the tree"]],
  calendar: [[0, "calendrier", "Une date convertie dans les deux sens", "A date converted both ways"]],
  "settings.trees": [[0, "arbres-multiples", "Deux arbres séparés", "Two separate trees"]],
  "settings.accounts": [[0, "comptes", "Les comptes de la famille", "The family's accounts"]],
  "settings.backups": [[0, "sauvegardes", "Les sauvegardes disponibles", "The backups available"]],
  "settings.storage": [[0, "espace-disque", "La place qui reste sur le disque", "The space left on the disk"]],
  "settings.tokens": [[0, "brancher-claude", "L'adresse à donner à Claude", "The address to give Claude"]],
  "settings.dictionaries": [[0, "dictionnaires", "Le dictionnaire des prénoms", "The dictionary of given names"]],
  "settings.places": [[0, "pays", "Les pays à télécharger", "Countries to download"]],
  "settings.display": [[0, "affichage", "Langue, sigles et repères", "Language, symbols and marks"]],
  "settings.security": [[0, "securite", "Clé de secours, double authentification, mot de passe", "Recovery key, two-factor authentication, password"]],
  "settings.sync": [[0, "synchroniser", "Ajouter un portable", "Adding a laptop"]],
  "settings.devices": [[0, "appareils", "Les appareils connectés", "Signed-in devices"]],
  "settings.activity": [[0, "activite", "Le journal d'activité", "The activity log"]],
  "settings.about": [[0, "a-propos", "L'écran À propos", "The About screen"]],
};
/** Document de docs/ → page. Les autres (architecture…) restent des liens vers le dépôt. */
const DOCS = [
  ["prerequis.md", "Prérequis", "Prérequis"],
  ["installation.md", "Installation", "Installation : par où commencer"],
  ["installation-windows.md", "Installer-sur-Windows", "Installer sur Windows"],
  ["installation-synology.md", "Installer-sur-Synology", "Installer sur un NAS Synology"],
  ["installation-linux-portainer.md", "Installer-sur-Linux", "Installer sur Linux avec Portainer"],
  ["application-windows.md", "Application-Windows", "L'application Windows"],
];
const DOCS_EN = [
  ["en/requirements.md", "Requirements", "Requirements"],
  ["en/installation.md", "Installing-the-server", "Installation: where to start"],
  ["en/installation-windows.md", "Installing-on-Windows", "Installing on Windows"],
  ["en/installation-synology.md", "Installing-on-Synology", "Installing on a Synology NAS"],
  ["en/installation-linux-portainer.md", "Installing-on-Linux", "Installing on Linux with Portainer"],
  ["en/windows-app.md", "The-Windows-application", "The Windows application"],
];
const REFERENCE = [
  ["saisie.md", "Guide-complet", "Guide complet de saisie"],
  ["ia-mcp.md", "Travailler-avec-Claude", "Travailler avec Claude"],
  ["sauvegarde-et-securite.md", "Sauvegardes-et-sécurité", "Sauvegardes et sécurité"],
  ["synchronisation.md", "Synchronisation", "Synchronisation"],
  ["preferences.md", "Préférences", "Préférences et contrôles"],
  ["nommage-des-medias.md", "Nommage-des-médias", "Nommage des médias"],
  ["gedcom.md", "GEDCOM-en-détail", "GEDCOM en détail"],
  ["notes-de-version.md", "Notes-de-version", "Notes de version"],
];
const REFERENCE_EN = [
  ["en/data-entry.md", "Complete-guide", "Complete data entry guide"],
  ["en/ai-mcp.md", "Working-with-Claude", "Working with Claude"],
  ["en/backups-and-security.md", "Backups-and-security", "Backups and security"],
  ["en/synchronisation.md", "Synchronisation-in-detail", "Synchronisation in detail"],
  ["en/preferences.md", "Preferences", "Preferences and checks"],
  ["en/media-naming.md", "Media-naming", "Media naming"],
  ["en/gedcom.md", "GEDCOM-in-detail", "GEDCOM in detail"],
  ["en/release-notes.md", "Release-notes", "Release notes"],
];
const ALL_DOCS = [...DOCS, ...REFERENCE, ...DOCS_EN, ...REFERENCE_EN];
/** Pages écrites pour le wiki seulement (docs/wiki/, noms de fichier sans accents). */
const OWN = ["Home", "Premiers-pas", "Questions-fréquentes", "English", "Getting-started", "Common-questions"];

const pageOfDoc = new Map(ALL_DOCS.map(([file, page]) => [file, page]));
const wikiUrl = (page) => `https://github.com/${REPO}/wiki${page === "Home" ? "" : `/${encodeURI(page)}`}`;
const blobUrl = (file) => `https://github.com/${REPO}/blob/main/${file}`;
const pages = new Map();
const problems = [];

/** Le texte de l'aide suit des règles plus simples que Markdown : une ligne vide sépare liste et paragraphe. */
function helpText(body) {
  const kind = (l) => (/^- /.test(l) ? "ul" : /^\d+\. /.test(l) ? "ol" : l.startsWith("## ") ? "h" : /^\s+\S/.test(l) ? "suite" : l.trim() ? "p" : "");
  let before = "";
  return body
    .split("\n")
    .flatMap((line) => {
      const k = kind(line);
      const apart = before && k && k !== "suite" && k !== before;
      if (k !== "suite") before = k;
      return apart ? ["", line] : [line];
    })
    .join("\n");
}

/** Liens relatifs d'un document → pages du wiki, ou fichiers du dépôt. `from` : son dossier. */
function links(text, from) {
  return text.replace(/(!?)\]\(([^)\s]+)\)/g, (whole, _bang, target) => {
    if (/^(https?:|mailto:|#)/.test(target) || target.includes("…")) return whole;
    const [file, anchor] = target.split("#");
    const hash = anchor ? `#${anchor}` : "";
    const full = path.posix.join(from, file);
    const page = from === "docs/wiki" && !/\.\w+$/.test(file) ? file : full.startsWith("docs/") ? pageOfDoc.get(full.slice(5)) : undefined;
    if (page) return `](${wikiUrl(page)}${hash})`;
    if (!existsSync(path.join(ROOT, full))) {
      problems.push(`lien vers un fichier absent : ${from}/ → ${target}`);
      return whole;
    }
    return /\.(png|jpe?g|webp|gif|svg)$/i.test(full) ? `](${rawUrl(full)})` : `](${blobUrl(full)}${hash})`;
  });
}
const rawUrl = (file) => `https://raw.githubusercontent.com/${REPO}/main/${file}`;
/** Le texte d'un sujet, avec ses captures à leur place. */
function illustrated(topic, text, lang) {
  const parts = text.split(/^(?=## )/m);
  // L'introduction s'arrête au premier paragraphe : l'image vient tout de suite après.
  const [first, ...rest] = parts[0].startsWith("## ") ? [""] : parts.shift().split("\n\n");
  const slots = [[first, rest.join("\n\n")], ...parts.map((p) => [p.split("\n")[0], p.split("\n").slice(1).join("\n").trim()])];
  if (!SHOTS[topic]) problems.push(`sujet d'aide sans capture : ${topic}`);
  const shown = slots.map(() => []);
  for (const [slot, name, fr, en] of SHOTS[topic] ?? []) {
    const file = `docs/images/${lang}/${name}.webp`;
    if (!existsSync(path.join(ROOT, file))) problems.push(`capture absente : ${file}`);
    const caption = lang === "fr" ? fr : en;
    if (shown[slot]) shown[slot].push(`![${caption}](${rawUrl(file)})\n\n*${caption}*`);
    else problems.push(`${topic} : pas de titre n° ${slot} pour la capture ${name}`);
  }
  // Sous un titre, le texte d'abord, l'image ensuite ; en tête de page, l'image suit la première phrase.
  return slots.map(([head, body], i) => (i === 0 ? [head, ...shown[0], body] : [head, body, ...shown[i]]).filter(Boolean).join("\n\n")).join("\n\n");
}
const read = (file) => readFileSync(path.join(ROOT, file), "utf8").replace(/\r\n/g, "\n");
/** Le wiki écrit lui-même le titre de la page : on retire celui du document. */
const withoutTitle = (text) => text.replace(/^# .*\n+/, "");

for (const [, , topics] of HELP)
  for (const [topic, fr, en] of topics) {
    pages.set(fr, `*[English version](${wikiUrl(en)})*\n\n${illustrated(topic, helpText(helpFr[`help.${topic}.body`]), "fr")}`);
    pages.set(en, `*[Version française](${wikiUrl(fr)})*\n\n${illustrated(topic, helpText(helpEn[`help.${topic}.body`]), "en")}`);
  }
const missing = Object.keys(helpFr).filter((k) => /^help\..*\.title$/.test(k) && !HELP.some(([, , t]) => t.some(([topic]) => k === `help.${topic}.title`)));
for (const k of missing) problems.push(`sujet d'aide sans page : ${k}`);
for (const [file, page] of ALL_DOCS) pages.set(page, links(withoutTitle(read(`docs/${file}`)), path.posix.dirname(`docs/${file}`)));
for (const page of OWN) pages.set(page, links(withoutTitle(read(`docs/wiki/${page.normalize("NFD").replace(/\p{M}/gu, "")}.md`)), "docs/wiki"));

const link = (page, title) => `[${title}](${wikiUrl(page)})`;
const helpList = (lang) =>
  HELP.map(([fr, en, topics]) => `**${lang === "fr" ? fr : en}**\n\n${topics.map(([topic, a, b]) => `- ${link(lang === "fr" ? a : b, (lang === "fr" ? helpFr : helpEn)[`help.${topic}.title`])}`).join("\n")}`).join("\n\n");
const list = (entries) => entries.map(([page, title]) => `- ${link(page, title)}`).join("\n");
const titled = (docs) => docs.map(([, page, title]) => [page, title]);
pages.set("English", `${pages.get("English").trim()}\n\n## Every screen\n\n${helpList("en")}\n\n## In more detail\n\n${list(titled(REFERENCE_EN))}\n`);
/** GitHub n'a qu'un menu pour tout le wiki : une partie par langue, qui se déplie. */
const menu = (summary, open, parts) => `<details${open ? " open" : ""}>\n<summary><strong>${summary}</strong></summary>\n\n${parts.join("\n\n")}\n\n</details>`;
pages.set(
  "_Sidebar",
  [
    `**${link("Home", "Accueil")}** · **${link("English", "English home")}**`,
    menu("Français", true, [
      `**Commencer**\n\n${list([["Premiers-pas", "Premiers pas"], ...titled(DOCS), ["Questions-fréquentes", "Questions fréquentes"]])}`,
      helpList("fr"),
      `**Pour aller plus loin**\n\n${list(titled(REFERENCE))}`,
    ]),
    menu("English", false, [
      `**Start here**\n\n${list([["Getting-started", "Getting started"], ...titled(DOCS_EN), ["Common-questions", "Common questions"]])}`,
      helpList("en"),
      `**In more detail**\n\n${list(titled(REFERENCE_EN))}`,
    ]),
  ].join("\n\n"),
);
pages.set("_Footer", `Version ${JSON.parse(read("package.json")).version.split(".").slice(0, 2).join(".")} · Page fabriquée à partir de la [documentation du dépôt](${blobUrl("docs")}) : une correction se propose là-bas, ou par une [issue](https://github.com/${REPO}/issues). Exemples fictifs. · Page built from the [repository's documentation](${blobUrl("docs/en")}); all examples are fictional.`);

const headings = (file) => read(file).replace(/^```[\s\S]*?^```/gm, "").match(/^#{2,6} /gm)?.length ?? 0;
/** Une section ajoutée dans une langue et oubliée dans l'autre (les notes de version anglaises, elles, commencent plus tard). */
const TRANSLATED = [...DOCS, ...REFERENCE].map(([file], i) => [file, [...DOCS_EN, ...REFERENCE_EN][i][0]]);
for (const [fr, en] of [...TRANSLATED, ["catalogues.md", "en/catalogues.md"], ["historique.md", "en/history.md"], ["architecture.md", "en/architecture.md"], ["modele-de-donnees.md", "en/data-model.md"]])
  if (fr !== "notes-de-version.md" && headings(`docs/${fr}`) !== headings(`docs/${en}`)) problems.push(`docs/${fr} et docs/${en} n'ont pas le même nombre de titres`);
/** Ancres des titres d'une page, comme GitHub les fabrique : minuscules, ponctuation ôtée, tirets. */
const anchors = (text) =>
  new Set([...text.matchAll(/^#{1,6} +(.+)$/gm)].map((m) => m[1].toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").trim().replace(/ /g, "-")));
for (const [name, text] of pages) {
  for (const m of text.matchAll(new RegExp(`\\]\\(https://github\\.com/${REPO}/wiki/?([^)#\\s]*)(?:#([^)\\s]+))?\\)`, "g"))) {
    const target = pages.get(decodeURIComponent(m[1]) || "Home");
    if (target === undefined) problems.push(`${name} : lien vers une page absente, ${m[1]}`);
    else if (m[2] && !anchors(target).has(decodeURIComponent(m[2]))) problems.push(`${name} : titre absent, ${m[1]}#${m[2]}`);
  }
  for (const m of text.matchAll(/\]\(#([^)\s]+)\)/g)) if (!anchors(text).has(decodeURIComponent(m[1]))) problems.push(`${name} : titre absent, #${m[1]}`);
}
if (new Set([...pages.keys()].map((p) => p.toLowerCase())).size !== pages.size) problems.push("deux pages ne diffèrent que par les majuscules");
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}

const out = process.argv[2];
if (!out) {
  console.error("Usage : node scripts/wiki.mjs <dossier>");
  process.exit(1);
}
mkdirSync(out, { recursive: true });
for (const file of readdirSync(out))
  if (file.endsWith(".md") && !pages.has(file.slice(0, -3)) && readFileSync(path.join(out, file), "utf8").startsWith(MARK)) unlinkSync(path.join(out, file));
for (const [name, text] of pages) writeFileSync(path.join(out, `${name}.md`), `${MARK}\n\n${text.trim()}\n`);
console.log(`${pages.size} pages dans ${out}`);
