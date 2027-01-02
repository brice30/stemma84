/**
 * Fabrique le site de présentation (GitHub Pages) : node scripts/site.mjs <dossier>
 *
 * Une page en français, une en anglais (en/), à partir des textes ci-dessous, de
 * site/ (style, agrandissement des images) et des captures de docs/images. Aucun
 * script, aucune police ni image venue d'ailleurs : la page ne suit personne. Une capture absente arrête tout.
 * Mis en ligne par .github/workflows/site.yml.
 */
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.join(import.meta.dirname, "..");
const REPO = "https://github.com/brice30/stemma84";
const SITE = "https://brice30.github.io/stemma84";

const TEXTS = {
  fr: {
    title: "Stemma84, la généalogie qui part des actes",
    description: "Logiciel de généalogie libre et gratuit, installé chez vous : actes sourcés, transcrits et reliés à leurs images, recherches suivies, arbre, carte et récit de famille.",
    nav: [["#actes", "Les actes"], ["#famille", "La famille"], ["#enquete", "L'enquête"], ["#installer", "Installer"]],
    other: ["en/", "English", "en"],
    h1: "La généalogie qui part des actes",
    lead: "Un logiciel libre et gratuit, installé chez vous. Chaque acte est sourcé, transcrit et relié à son image ; ce qui reste à trouver est suivi, registre par registre.",
    download: "Télécharger pour Windows",
    server: "Installer sur un NAS ou un serveur",
    heroAlt: "L'arbre d'une famille fictive dans Stemma84",
    viewer: { enlarge: "Agrandir", reduce: "Réduire", close: "Fermer" },
    fiction: "Toutes les images montrent une famille inventée.",
    sections: [
      {
        id: "actes",
        title: "Tout commence par un registre",
        text: "L'image de l'acte reste sous les yeux pendant la saisie. Une seule page crée ou complète l'enfant, les parents et les témoins, puis montre la liste de ce qui va changer avant d'enregistrer.",
        main: ["saisir-un-acte", "Un acte de naissance pendant la saisie"],
        more: [
          ["recensement", "Un foyer par recensement", "Une ligne par personne, comparée au recensement précédent : qui est arrivé, qui est parti."],
          ["source", "La preuve gardée", "Cote, vue, lien, images et transcription. Les témoins et les parrains sont reliés à leur fiche."],
        ],
      },
      {
        id: "famille",
        title: "Toute la famille d'un seul regard",
        text: "Ascendants, descendants, sablier, éventail ou arbre complet : un clic recentre, un double-clic ouvre la fiche. Les cousins mariés entre eux et les jumeaux sont repérés.",
        main: ["arbre-eventail", "Les ancêtres en éventail, une couleur par grand-parent"],
        more: [
          ["fiche", "Une fiche qui se lit", "La famille proche, les événements, et pour chacun s'il est prouvé ou non."],
          ["lieux", "Les lieux sur la carte", "Ce qui s'est passé dans chaque commune, sur les cartes d'aujourd'hui, l'état-major ou Cassini."],
        ],
      },
      {
        id: "enquete",
        title: "Savoir ce qui reste à trouver",
        text: "Les actes sans source deviennent des recherches à faire. La feuille de route les range par dépôt, commune et registre, à imprimer ou à emporter sur une tablette.",
        main: ["recherches", "Les recherches à faire"],
        more: [
          ["conclusion", "Les cas difficiles", "Preuves pour, preuves contre, degré de certitude : votre raisonnement reste écrit."],
          ["propositions", "Une IA qui propose", "Si vous branchez Claude, il lit les actes et suggère. Vous acceptez ou refusez, l'acte sous les yeux."],
        ],
      },
      {
        id: "recit",
        title: "Puis raconter l'histoire",
        text: "Stemma84 écrit une partie de l'arbre en phrases, avec les portraits, les sources et les index. À imprimer, ou à enregistrer en PDF pour la prochaine cousinade.",
        main: ["recit", "Un récit de famille"],
        more: [],
      },
    ],
    homeTitle: "Votre arbre reste chez vous",
    home: [
      ["Libre et gratuit", "Licence AGPL. Ni abonnement, ni publicité."],
      ["Reprise de votre arbre", "Import et export GEDCOM 5.5.1 et 7.0, images comprises, avec les données propres à Heredis."],
      ["Vie privée", "Les personnes vivantes sont masquées aux lecteurs, sauf si vous en décidez autrement."],
      ["Accès au choix", "Un compte, une seule branche ou un simple lien de lecture."],
      ["Sauvegardes", "Chaque jour et avant chaque opération risquée. Presque tout s'annule."],
      ["Sans Internet", "L'application Windows fonctionne seule, ou garde une copie du serveur pour les archives."],
    ],
    installTitle: "Installer",
    install: [
      ["Sur un PC Windows", "Le plus simple pour essayer. L'installateur contient tout.", "Télécharger", `${REPO}/releases/latest`],
      ["Sur un NAS Synology", "Tout à la souris, dans Container Manager. L'arbre s'ouvre depuis un ordinateur, une tablette ou un téléphone.", "Suivre le guide", `${REPO}/wiki/Installer-sur-Synology`],
      ["Sur un serveur Linux", "Avec Portainer : Ubuntu, Debian, Proxmox ou serveur loué.", "Suivre le guide", `${REPO}/wiki/Installer-sur-Linux`],
    ],
    status: "Stemma84 est utilisable et en développement actif (versions 0.x) : gardez les sauvegardes activées. L'installateur Windows n'est pas signé, Windows affiche donc un avertissement au premier lancement.",
    footer: [["Wiki", `${REPO}/wiki`], ["Code source", REPO], ["Notes de version", `${REPO}/releases`], ["Discussions", `${REPO}/discussions`], ["Signaler un problème", `${REPO}/issues`], ["Faire un don", "https://ko-fi.com/brice_stemma84"]],
    made: "Développé par un généalogiste amateur, sur son temps libre, avec l'aide de Claude.",
  },
  en: {
    title: "Stemma84, genealogy that starts from the records",
    description: "Free, open-source genealogy software that runs at home: records sourced, transcribed and linked to their images, research tracking, tree, map and family story.",
    nav: [["#actes", "Records"], ["#famille", "Family"], ["#enquete", "Research"], ["#installer", "Install"]],
    other: ["../", "Français", "fr"],
    h1: "Genealogy that starts from the records",
    lead: "Free, open-source software that runs at home. Every record is sourced, transcribed and linked to its image; what remains to be found is tracked, register by register.",
    download: "Download for Windows",
    server: "Install on a NAS or a server",
    heroAlt: "The tree of a fictional family in Stemma84",
    viewer: { enlarge: "Enlarge", reduce: "Reduce", close: "Close" },
    fiction: "Every image shows an invented family, whose data are in French.",
    sections: [
      {
        id: "actes",
        title: "It all begins with a register",
        text: "The image of the record stays in view while you type. A single page creates or completes the child, the parents and the witnesses, then lists what is about to change before saving.",
        main: ["saisir-un-acte", "A birth record being entered"],
        more: [
          ["recensement", "One household per census", "One line per person, compared with the previous census: who arrived, who left."],
          ["source", "The proof is kept", "Call number, view, link, images and transcription. Witnesses and godparents are linked to their record."],
        ],
      },
      {
        id: "famille",
        title: "The whole family at a glance",
        text: "Ancestors, descendants, hourglass, fan or whole tree: a click recentres, a double-click opens the record. Married cousins and twins are marked.",
        main: ["arbre-eventail", "Ancestors as a fan, one colour per grandparent"],
        more: [
          ["fiche", "A record you can read", "Close family, events, and for each one whether it is proven."],
          ["lieux", "Places on the map", "What happened in each town, on today's maps or on old French ones."],
        ],
      },
      {
        id: "enquete",
        title: "Know what remains to be found",
        text: "Records without a source become research to do. The visit plan sorts them by repository, town and register, to print or take along on a tablet.",
        main: ["recherches", "Research to do"],
        more: [
          ["conclusion", "Hard cases", "Evidence for, evidence against, degree of certainty: your reasoning stays on file."],
          ["propositions", "An AI that proposes", "If you connect Claude, it reads the records and suggests. You accept or reject, with the record in view."],
        ],
      },
      {
        id: "recit",
        title: "Then tell the story",
        text: "Stemma84 writes part of the tree in sentences, with portraits, sources and indexes. Print it, or save it as a PDF for the next family gathering.",
        main: ["recit", "A family story"],
        more: [],
      },
    ],
    homeTitle: "Your tree stays with you",
    home: [
      ["Free and open source", "AGPL licence. No subscription, no advertising."],
      ["Bring your tree along", "GEDCOM 5.5.1 and 7.0 import and export, images included, with the data specific to Heredis."],
      ["Privacy", "Living people are hidden from readers, unless you decide otherwise."],
      ["Access as you choose", "An account, a single branch, or a simple read-only link."],
      ["Backups", "Every day and before every risky operation. Almost everything can be undone."],
      ["Without the Internet", "The Windows application works on its own, or keeps a copy of the server for the archives."],
    ],
    installTitle: "Install",
    install: [
      ["On a Windows PC", "The easiest way to try. The installer contains everything.", "Download", `${REPO}/releases/latest`],
      ["On a Synology NAS", "All with the mouse, in Container Manager. The tree opens from a computer, a tablet or a phone.", "Follow the guide", `${REPO}/wiki/Installing-on-Synology`],
      ["On a Linux server", "With Portainer: Ubuntu, Debian, Proxmox or a rented server.", "Follow the guide", `${REPO}/wiki/Installing-on-Linux`],
    ],
    status: "Stemma84 is usable and in active development (0.x versions): keep backups on. The Windows installer is not signed, so Windows shows a warning the first time.",
    footer: [["Wiki", `${REPO}/wiki/English`], ["Source code", REPO], ["Releases", `${REPO}/releases`], ["Discussions", `${REPO}/discussions`], ["Report a problem", `${REPO}/issues`], ["Donate", "https://ko-fi.com/brice_stemma84"]],
    made: "Developed by an amateur genealogist, in their spare time, with the help of Claude.",
  },
};

const html = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
/** Captures employées, à copier avec les pages. */
const used = new Set();

function page(lang) {
  const t = TEXTS[lang];
  const up = lang === "fr" ? "" : "../";
  const src = (name) => (used.add(`${lang}/${name}.webp`), `${up}images/${lang}/${name}.webp`);
  const figure = (name, alt) => `<a class="shot" href="${src(name)}"><img src="${src(name)}" alt="${html(alt)}" loading="lazy"></a>`;
  const url = `${SITE}/${lang === "fr" ? "" : "en/"}`;
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${html(t.title)}</title>
<meta name="description" content="${html(t.description)}">
<link rel="canonical" href="${url}">
<link rel="alternate" hreflang="fr" href="${SITE}/">
<link rel="alternate" hreflang="en" href="${SITE}/en/">
<meta property="og:type" content="website">
<meta property="og:title" content="${html(t.title)}">
<meta property="og:description" content="${html(t.description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}/images/partage.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${up}images/logo.svg" type="image/svg+xml">
<link rel="stylesheet" href="${up}style.css">
<script type="module" src="${up}images.js"></script>
</head>
<body>
<header class="bar">
<a class="brand" href="${lang === "fr" ? "./" : "./"}"><img src="${up}images/logo.svg" alt="" width="32" height="32">Stemma84</a>
<nav>${t.nav.map(([href, text]) => `<a href="${href}">${html(text)}</a>`).join("")}</nav>
<a class="lang" href="${t.other[0]}" lang="${t.other[2]}" hreflang="${t.other[2]}">${t.other[1]}</a>
</header>
<main>
<section class="hero">
<h1>${html(t.h1)}</h1>
<p class="lead">${html(t.lead)}</p>
<p class="actions"><a class="button" href="${REPO}/releases/latest">${html(t.download)}</a><a class="button quiet" href="#installer">${html(t.server)}</a></p>
<a class="shot" href="${src("arbre")}"><picture><source media="(prefers-color-scheme: dark)" srcset="${src("sombre")}"><img src="${src("arbre")}" alt="${html(t.heroAlt)}" width="2160" height="1350"></picture></a>
<p class="note">${html(t.fiction)}</p>
</section>
${t.sections
  .map(
    (s) => `<section id="${s.id}" class="part">
<div class="intro"><h2>${html(s.title)}</h2><p>${html(s.text)}</p></div>
${figure(...s.main)}
${s.more.length ? `<div class="pair">${s.more.map(([name, title, text]) => `<div>${figure(name, title)}<h3>${html(title)}</h3><p>${html(text)}</p></div>`).join("")}</div>` : ""}
</section>`,
  )
  .join("\n")}
<section class="part">
<h2>${html(t.homeTitle)}</h2>
<dl>${t.home.map(([a, b]) => `<div><dt>${html(a)}</dt><dd>${html(b)}</dd></div>`).join("")}</dl>
</section>
<section id="installer" class="part">
<h2>${html(t.installTitle)}</h2>
<div class="pair three">${t.install.map(([a, b, c, d]) => `<div class="card"><h3>${html(a)}</h3><p>${html(b)}</p><a class="button" href="${d}">${html(c)}</a></div>`).join("")}</div>
<p class="note">${html(t.status)}</p>
</section>
</main>
<footer>
<nav>${t.footer.map(([a, b]) => `<a href="${b}">${html(a)}</a>`).join("")}</nav>
<p>${html(t.made)}</p>
</footer>
<dialog id="viewer">
<div class="tools"><button type="button" class="size" data-enlarge="${html(t.viewer.enlarge)}" data-reduce="${html(t.viewer.reduce)}">${html(t.viewer.enlarge)}</button><button type="button" class="close"><span aria-hidden="true">✕</span> ${html(t.viewer.close)}</button></div>
<div class="area"><img alt=""></div>
</dialog>
</body>
</html>
`;
}

const out = process.argv[2];
if (!out) {
  console.error("Usage : node scripts/site.mjs <dossier>");
  process.exit(1);
}
const write = (file, text) => {
  mkdirSync(path.dirname(path.join(out, file)), { recursive: true });
  writeFileSync(path.join(out, file), text);
};
write("index.html", page("fr"));
write("en/index.html", page("en"));
for (const file of ["logo.svg", "partage.png", ...used]) {
  mkdirSync(path.dirname(path.join(out, "images", file)), { recursive: true });
  copyFileSync(path.join(ROOT, "docs/images", file), path.join(out, "images", file));
}
for (const file of ["style.css", "images.js"]) copyFileSync(path.join(ROOT, "site", file), path.join(out, file));
console.log(`Site dans ${out} : 2 pages, ${used.size} captures`);
