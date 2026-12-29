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
    ["chronology", "La-chronologie", "The-timeline"],
    ["places", "Les-lieux-et-la-carte", "Places-and-the-map"],
  ]],
  ["Sources et images", "Sources and images", [
    ["sources", "Les-sources", "Sources"],
    ["source", "La-fiche-d'une-source", "A-source's-record"],
    ["actEntry", "Saisir-un-acte", "Entering-a-record"],
    ["media", "Les-médias", "Media"],
  ]],
  ["Suivi", "Follow-up", [
    ["research", "Les-recherches-à-faire", "Research-to-do"],
    ["entourage", "L'entourage-qui-revient", "Recurring-associates"],
    ["roadmap", "La-feuille-de-route", "The-visit-plan"],
    ["searchLog", "Le-journal-des-dépouillements", "The-archive-log"],
    ["corrections", "Les-corrections", "Corrections"],
    ["proposals", "Les-propositions-de-l'IA", "AI-proposals"],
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
    ["settings.tokens", "Brancher-Claude", "Connecting-Claude"],
    ["settings.dictionaries", "Les-dictionnaires", "Dictionaries"],
    ["settings.places", "Les-pays", "Countries"],
    ["settings.display", "L'affichage", "Display"],
    ["settings.security", "La-sécurité-du-compte", "Account-security"],
    ["settings.sync", "Synchroniser-un-portable", "Syncing-a-laptop"],
    ["settings.devices", "Les-appareils-connectés", "Connected-devices"],
    ["settings.activity", "Le-journal-d'activité", "Activity-log"],
    ["settings.about", "À-propos", "About"],
  ]],
];
/** Document de docs/ → page. Les autres (architecture…) restent des liens vers le dépôt. */
const DOCS = [
  ["installation.md", "Installation", "Installer le serveur"],
  ["application-windows.md", "Application-Windows", "L'application Windows"],
];
const DOCS_EN = [
  ["en/installation.md", "Installing-the-server", "Installing the server"],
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
    return /\.(png|jpe?g|webp|gif|svg)$/i.test(full) ? `](https://raw.githubusercontent.com/${REPO}/main/${full})` : `](${blobUrl(full)}${hash})`;
  });
}
const read = (file) => readFileSync(path.join(ROOT, file), "utf8").replace(/\r\n/g, "\n");
/** Le wiki écrit lui-même le titre de la page : on retire celui du document. */
const withoutTitle = (text) => text.replace(/^# .*\n+/, "");

for (const [, , topics] of HELP)
  for (const [topic, fr, en] of topics) {
    pages.set(fr, `*[English version](${wikiUrl(en)})*\n\n${helpText(helpFr[`help.${topic}.body`])}`);
    pages.set(en, `*[Version française](${wikiUrl(fr)})*\n\n${helpText(helpEn[`help.${topic}.body`])}`);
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
