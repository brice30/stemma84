/**
 * Les captures : nom du fichier, écran à ouvrir (`view`, comme l'historique de
 * App.tsx), réglages de l'appareil (`store`) et gestes (`act`).
 * `group` déplie un groupe du menu ; `size` est en pixels de l'écran.
 */
const at = (screen, more = {}) => () => ({ screen, ...more });
const settings = (tab) => at("nav.settings", { settingsTab: tab });
/** Clique le premier élément `selector` dont le texte contient `text` (facultatif). */
const press = (page, selector, text = "") =>
  page.run(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(selector)})].find(x=>x.textContent.includes(${JSON.stringify(text)}));if(!e)throw new Error("absent : "+${JSON.stringify(`${selector} ${text}`)});e.scrollIntoView({block:"center"});e.click()})()`);
const scroll = (page, selector, text = "", offset = 80) =>
  page.run(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(selector)})].find(x=>x.textContent.includes(${JSON.stringify(text)}));if(!e)throw new Error("absent : "+${JSON.stringify(`${selector} ${text}`)});scrollTo({top:e.getBoundingClientRect().top+scrollY-${offset},behavior:"instant"})})()`);
const tree = (mode, more = {}) => ({ "stemma84.tree.mode": mode, "stemma84.tree.legend": "0", ...more });
/** Bouton « tout voir » de l'arbre. */
const fit = ({ page, sleep }) => press(page, ".icon-button:has(.tabler-icon-arrows-maximize)").then(() => sleep(700));
/** Tout l'arbre, puis `times` crans de zoom. */
const zoom = (times) => async (tools) => {
  await fit(tools);
  for (let i = 0; i < times; i++) await press(tools.page, ".icon-button:has(.tabler-icon-plus)");
  await tools.sleep(700);
};
const FOLLOW = "nav.followUp";
const TOOLS = "nav.tools";

/** Espace disque inventé (la capture ne montre rien du vrai disque) : `free` Go libres sur 500. */
const disk = (free) => async ({ page, sleep }) => {
  const GB = 1024 ** 3;
  const answers = {
    "/api/storage": { disks: [{ folder: "/data", totalBytes: 500 * GB, freeBytes: free * GB, level: free < 10 ? "critical" : free < 50 ? "low" : "ok", holds: ["images", "backups", "other"] }] },
    "/api/storage/usage": { images: 6.2 * GB, backups: 7.1 * GB, other: 0.4 * GB },
  };
  await page.run(`{const real=fetch,answers=${JSON.stringify(answers)};window.fetch=(url,...rest)=>{const a=answers[new URL(url,location).pathname];return a?Promise.resolve(Response.json(a)):real(url,...rest)};const tabs=[...document.querySelectorAll("[role=tab]")],i=tabs.findIndex((b)=>b.classList.contains("active"));tabs[i+1].click();setTimeout(()=>tabs[i].click(),200)};1`);
  await sleep(900);
};

export const SHOTS = [
  { name: "tableau-de-bord", view: at("nav.home") },
  { name: "statistiques", view: at("nav.home"), act: ({ page, sleep }) => page.run(`scrollTo({top:640,behavior:"instant"})`).then(() => sleep(400)) },
  { name: "individus", view: (i) => ({ screen: "nav.people", personId: i.marius }) },
  { name: "fiche", view: (i) => ({ screen: "nav.people", personId: i.joseph }), size: [1280, 1000] },
  { name: "fiche-modifier", view: (i) => ({ screen: "nav.people", personId: i.joseph, edit: true }), size: [1280, 1000] },
  { name: "conclusion", view: (i) => ({ screen: "nav.people", personId: i.pierre }), act: ({ page }) => scroll(page, "h2", "Conclusions") },
  { name: "service-militaire", view: (i) => ({ screen: "nav.people", personId: i.marius }), act: ({ page, lang }) => scroll(page, "h2", lang === "fr" ? "Service militaire" : "Military service") },
  { name: "arbre", view: (i) => ({ screen: "nav.tree", treePersonId: i.eight }), store: tree("cards", { "stemma84.tree.up": "3" }), size: [1440, 900], wait: 2200 },
  { name: "arbre-sablier", view: (i) => ({ screen: "nav.tree", treePersonId: i.joseph }), store: tree("hourglass", { "stemma84.tree.up": "2", "stemma84.tree.down": "2" }), size: [1440, 900], wait: 2200 },
  { name: "arbre-descendants", view: (i) => ({ screen: "nav.tree", treePersonId: i.jean }), store: tree("descendants"), size: [1440, 900], wait: 2200 },
  { name: "arbre-eventail", view: at("nav.tree"), store: tree("fan", { "stemma84.tree.up": "7", "stemma84.tree.legend": "1" }), size: [1440, 1100], wait: 2200 },
  { name: "arbre-imprimer", view: at("nav.tree"), store: tree("fan", { "stemma84.tree.up": "6" }), size: [1280, 860], wait: 2200, act: ({ page, sleep }) => press(page, ".tree-actions button:has(.tabler-icon-printer)").then(() => sleep(1200)) },
  { name: "arbre-compact", view: at("nav.tree"), store: tree("compact"), size: [1440, 900], act: zoom(1), wait: 2200 },
  { name: "arbre-complet", view: at("nav.tree"), store: tree("full"), size: [1440, 900], act: zoom(7), wait: 2800 },
  { name: "chronologie", view: (i) => ({ screen: "nav.chronology", chronoPersonId: i.joseph }), wait: 1800 },
  { name: "lieux", view: at("nav.places"), size: [1280, 900], wait: 2500, act: ({ page, sleep }) => press(page, ".place-row", "Villeneuve-Exemple").then(() => sleep(6000)) },
  { name: "lieux-index", view: at("nav.places"), store: { "stemma84.places.tab": "index" }, wait: 1800 },
  { name: "sources", view: at("nav.sources") },
  { name: "source", view: (i) => ({ screen: "nav.sources", sourceId: i.birthSource }), size: [1280, 1000], wait: 1800 },
  { name: "acte-notarie", view: (i) => ({ screen: "nav.sources", sourceId: i.deedSource }), size: [1280, 1000], wait: 1800, act: ({ page }) => scroll(page, ".deed", "", 90) },
  { name: "presse", view: (i) => ({ screen: "nav.sources", sourceId: i.pressSource }), size: [1280, 1000], wait: 1800 },
  { name: "saisir-un-acte", view: (i) => ({ screen: "nav.actEntry", sourceId: i.birthSource, entry: 1 }), size: [1440, 900], wait: 2200 },
  { name: "recensement", view: (i) => ({ screen: "nav.actEntry", sourceId: i.censusSource, proposalId: i.household, entry: 1 }), size: [1440, 1180], wait: 3200 },
  { name: "recensements", view: at("nav.census"), size: [1280, 800], act: ({ page, sleep }) => press(page, ".census-toggle").then(() => sleep(700)) },
  { name: "medias", view: at("nav.media"), wait: 2200 },
  { name: "recherches", group: FOLLOW, view: at("nav.research") },
  { name: "entourage", group: FOLLOW, view: at("nav.entourage") },
  { name: "feuille-de-route", group: FOLLOW, view: at("nav.roadmap") },
  { name: "journal", group: FOLLOW, view: at("nav.searchLog") },
  { name: "journal-ia", group: FOLLOW, view: at("nav.searchLog"), act: ({ page, sleep }) => press(page, "[role=tab]:nth-child(2)").then(() => sleep(500)) },
  { name: "corrections", size: [1280, 960], group: FOLLOW, view: at("nav.corrections") },
  { name: "propositions", group: FOLLOW, view: at("nav.proposals"), size: [1280, 900] },
  { name: "messages", group: FOLLOW, view: at("nav.contributions") },
  { name: "historique", group: FOLLOW, view: at("nav.revisions") },
  { name: "controle", group: TOOLS, view: at("nav.checks") },
  { name: "menage", group: TOOLS, view: at("nav.cleanup") },
  { name: "gedcom", group: TOOLS, view: at("nav.gedcom") },
  { name: "recit", group: TOOLS, view: at("nav.story"), size: [1280, 1000], act: async ({ page, sleep, lang }) => {
    await press(page, "button.primary", lang === "fr" ? "Écrire" : "");
    await sleep(2500);
    await scroll(page, "button.primary", "", 120);
  } },
  { name: "prenoms", group: TOOLS, view: at("nav.givenNames") },
  { name: "calendrier", group: TOOLS, view: at("nav.calendar"), size: [1280, 640] },
  { name: "arbres-multiples", view: settings("trees"), size: [1280, 640] },
  { name: "comptes", view: settings("accounts") },
  // Une sauvegarde verrouillée, pour montrer le cadenas (l'autre langue l'a peut-être déjà fait).
  { name: "sauvegardes", view: settings("backups"), act: ({ page, sleep }) => page.run(`if(!document.querySelector(".list button.locked"))document.querySelector(".list .actions button")?.click();1`).then(() => sleep(700)) },
  { name: "espace-disque", view: settings("storage"), size: [1280, 640], act: disk(120) },
  { name: "brancher-claude", view: settings("tokens") },
  { name: "dictionnaires", view: settings("dictionaries") },
  { name: "pays", view: settings("places"), size: [1280, 640] },
  { name: "affichage", view: settings("display") },
  { name: "securite", view: settings("security") },
  { name: "synchroniser", view: settings("sync"), size: [1280, 640] },
  { name: "appareils", view: settings("devices"), size: [1280, 560] },
  { name: "activite", view: settings("activity") },
  { name: "a-propos", view: settings("about"), size: [1280, 560] },
  { name: "aide", view: at("nav.research"), group: FOLLOW, act: ({ page, sleep }) => press(page, "h1 button").then(() => sleep(500)) },
  { name: "sombre", view: (i) => ({ screen: "nav.tree", treePersonId: i.eight }), store: tree("cards", { "stemma84.tree.up": "3" }), size: [1440, 900], dark: true, wait: 2200 },
  { name: "telephone", view: (i) => ({ screen: "nav.people", personId: i.joseph }), size: [390, 800], scale: 2, mobile: true, act: ({ page }) => scroll(page, "h1,h2", "Joseph DUPONT", 150) },
];
