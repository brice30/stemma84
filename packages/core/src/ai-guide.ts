/**
 * Guide « Bien utiliser l'IA » : trouver le plus de choses avec le moins de jetons.
 *
 * Un seul texte pour les deux endroits qui le montrent : l'outil MCP get_guide
 * (« bonjour stemma84 ») et Réglages → Accès de l'IA, où il se lit sans rien
 * coûter. En français et en anglais.
 */
export type GuideLang = "fr" | "en";
type Text = Record<GuideLang, string>;

/** Ce que Stemma84 compte dans l'arbre pour choisir les discussions à ouvrir. */
export interface GuideCounts {
  /** Actes avec image et sans transcription. */
  untranscribed: number;
  /** Images en attente dans le dossier d'import. */
  importFiles: number;
  /** Recensements dont le foyer n'est pas saisi. */
  censusToEnter: number;
  /** Personnes sans parents dont un acte transcrit reste à relire. */
  withoutParents: number;
  /** Actes de l'arbre sans source ni recherche. */
  unsourced: number;
}

export interface GuideTask {
  id: "overview" | "transcribe" | "attach" | "census" | "parents" | "research" | "deadEnd";
  title: Text;
  model: Text;
  prompt: Text;
}

const FAST: Text = { fr: "rapide (Haiku)", en: "fast (Haiku)" };
const MIDDLE: Text = { fr: "intermédiaire (Sonnet)", en: "mid-range (Sonnet)" };
const STRONG: Text = { fr: "le plus puissant (Opus)", en: "most capable (Opus)" };

export const GUIDE_TASKS: readonly GuideTask[] = [
  {
    id: "overview",
    title: { fr: "Faire le point", en: "Take stock" },
    model: FAST,
    prompt: {
      fr: "Avec Stemma84, donne-moi les 10 recherches les plus rentables de mon arbre, sans ouvrir d'image. Une ligne par recherche.",
      en: "With Stemma84, give me the 10 most rewarding searches in my tree, without opening any image. One line per search.",
    },
  },
  {
    id: "transcribe",
    title: { fr: "Transcrire les actes", en: "Transcribe records" },
    model: MIDDLE,
    prompt: {
      fr: "Avec Stemma84, transcris les 5 prochains actes non transcrits de la commune [commune], et propose les transcriptions et les liens avec les personnes nommées.",
      en: "With Stemma84, transcribe the next 5 untranscribed records from [town], and propose the transcriptions and the links to the people named.",
    },
  },
  {
    id: "attach",
    title: { fr: "Ranger les images", en: "File images" },
    model: MIDDLE,
    prompt: {
      fr: "Avec Stemma84, regarde le dossier d'import et propose de rattacher 10 fichiers à leurs actes. N'ouvre une image que si son nom ne suffit pas.",
      en: "With Stemma84, look at the import folder and propose attaching 10 files to their records. Open an image only when its name is not enough.",
    },
  },
  {
    id: "census",
    title: { fr: "Saisir les recensements", en: "Enter censuses" },
    model: MIDDLE,
    prompt: {
      fr: "Avec Stemma84, saisis les foyers des 3 prochains recensements en attente, une proposition par foyer.",
      en: "With Stemma84, enter the households of the next 3 pending censuses, one proposal per household.",
    },
  },
  {
    id: "parents",
    title: { fr: "Remonter les parents", en: "Find parents" },
    model: MIDDLE,
    prompt: {
      fr: "Avec Stemma84, prends 5 personnes sans parents dont un acte est déjà transcrit, relis le texte sans rouvrir l'image et propose les parents nommés.",
      en: "With Stemma84, take 5 people without parents who already have a transcribed record, reread the text without reopening the image and propose the parents named.",
    },
  },
  {
    id: "research",
    title: { fr: "Préparer les recherches", en: "Prepare research" },
    model: MIDDLE,
    prompt: {
      fr: "Avec Stemma84, propose les actes à chercher pour les événements sans source de la commune [commune]. Consulte d'abord le journal des dépouillements.",
      en: "With Stemma84, propose the records to look for, for unsourced events in [town]. Check the archive log first.",
    },
  },
  {
    id: "deadEnd",
    title: { fr: "Sortir d'une impasse", en: "Break a dead end" },
    model: STRONG,
    prompt: {
      fr: "Avec Stemma84, je bloque sur les parents de [personne]. Relis sa fiche, les transcriptions et le journal des dépouillements, puis propose 3 pistes classées.",
      en: "With Stemma84, I am stuck on the parents of [person]. Reread the record, the transcriptions and the archive log, then suggest 3 ranked leads.",
    },
  },
];

export const GUIDE_INTRO: Text = {
  fr: "Une discussion par tâche : chaque message fait relire à l'IA toute la conversation, une longue discussion coûte donc de plus en plus cher. Dans l'application Claude, créez un projet « Ma généalogie » avec des consignes courtes (nom de l'arbre, départements, vos habitudes), puis ouvrez-y une discussion par tâche.",
  en: "One conversation per task: every message makes the AI reread the whole conversation, so a long one costs more and more. In the Claude app, create a “My genealogy” project with short instructions (tree name, areas, your habits), then open one conversation per task in it.",
};

export const GUIDE_RULES: readonly Text[] = [
  {
    fr: "Transcrivez un acte une seule fois, puis travaillez sur le texte : une image coûte bien plus qu'une transcription.",
    en: "Transcribe a record once, then work from the text: an image costs far more than a transcription.",
  },
  {
    fr: "Travaillez par lots de 5 à 10 actes d'une même commune, puis changez de discussion.",
    en: "Work in batches of 5 to 10 records from one town, then start a new conversation.",
  },
  {
    fr: "Téléchargez vous-même les images des archives et mettez-les dans le dossier d'import, au lieu de faire naviguer l'IA sur le site.",
    en: "Download archive images yourself and put them in the import folder, instead of having the AI browse the site.",
  },
  {
    fr: "Ne collez pas une image dans la discussion pour la faire entrer dans l'arbre : déposez-la sur l'acte ou dans le dossier d'import.",
    en: "Do not paste an image into the chat to get it into the tree: drop it on the record or into the import folder.",
  },
  {
    fr: "Notez vos propres dépouillements dans le journal : l'IA ne fera pas chercher deux fois au même endroit.",
    en: "Record your own searches in the archive log: the AI will not send you to the same place twice.",
  },
  {
    fr: "Dans la discussion, ne laissez actifs que les connecteurs utiles.",
    en: "In the conversation, keep only the connectors you need switched on.",
  },
  {
    fr: "Une fois la tâche finie, fermez la discussion (l'archiver ou la supprimer) : propositions, transcriptions et recherches sont gardées dans Stemma84, et l'IA les retrouve dans une nouvelle discussion. Ne la rouvrez pas pour un autre sujet. Avant de fermer, vérifiez que ce qu'elle a trouvé est bien parti en proposition, et qu'elle a noté ses recherches, même sans résultat, dans son journal.",
    en: "Once a task is done, close the conversation (archive or delete it): proposals, transcriptions and research are kept in Stemma84, and the AI finds them again in a new one. Do not reopen it for another subject. Before closing, check that what it found was sent as proposals, and that it noted its searches, even fruitless ones, in its own log.",
  },
];

export const GUIDE_MODEL_NOTE: Text = {
  fr: "C'est vous qui choisissez le modèle, dans l'application Claude : l'IA ne peut pas en changer elle-même. Pour une écriture difficile (registres anciens), prenez le plus puissant. Les noms des modèles changent avec le temps.",
  en: "You pick the model yourself in the Claude app: the AI cannot switch it. For hard handwriting (old registers), pick the most capable one. Model names change over time.",
};

const PLAN_ORDER: readonly [GuideTask["id"], keyof GuideCounts, Text][] = [
  ["transcribe", "untranscribed", { fr: "actes à transcrire", en: "records to transcribe" }],
  ["attach", "importFiles", { fr: "images dans le dossier d'import", en: "images in the import folder" }],
  ["census", "censusToEnter", { fr: "recensements à saisir", en: "censuses to enter" }],
  ["parents", "withoutParents", { fr: "personnes sans parents avec un acte à relire", en: "people without parents who have a record to reread" }],
  ["research", "unsourced", { fr: "actes sans source", en: "unsourced events" }],
];

export interface PlanStep {
  task: GuideTask;
  count: number;
  what: Text;
}

/** Les trois discussions à ouvrir d'abord, d'après ce qui attend dans l'arbre. */
export function guidePlan(counts: GuideCounts): PlanStep[] {
  return PLAN_ORDER.filter(([, key]) => counts[key] > 0)
    .slice(0, 3)
    .map(([id, key, what]) => ({ task: GUIDE_TASKS.find((task) => task.id === id)!, count: counts[key], what }));
}

/** Le guide en entier, en Markdown, tel que l'IA le présente. */
export function guideMarkdown(lang: GuideLang, counts: GuideCounts): string {
  const fr = lang === "fr";
  const plan = guidePlan(counts);
  return [
    fr ? "# Bien utiliser l'IA avec Stemma84" : "# Getting the most out of the AI with Stemma84",
    GUIDE_INTRO[lang],
    fr ? "## Par où commencer dans votre arbre" : "## Where to start in your tree",
    plan.length
      ? plan.map((s, i) => `${i + 1}. **${s.task.title[lang]}** (${s.what[lang]}${fr ? " " : ""}: ${s.count}), ${fr ? "modèle" : "model"} ${s.task.model[lang]} :\n   « ${s.task.prompt[lang]} »`).join("\n")
      : fr
        ? "Rien n'attend : ouvrez une discussion « Faire le point »."
        : "Nothing is waiting: open a “Take stock” conversation.",
    fr ? "## Quelle discussion, quel modèle, quelle demande" : "## Which conversation, which model, which request",
    GUIDE_TASKS.map((t) => `- **${t.title[lang]}** (${t.model[lang]}) : « ${t.prompt[lang]} »`).join("\n"),
    fr ? "## Pour dépenser moins" : "## To spend less",
    GUIDE_RULES.map((r) => `- ${r[lang]}`).join("\n"),
    GUIDE_MODEL_NOTE[lang],
  ].join("\n\n");
}
