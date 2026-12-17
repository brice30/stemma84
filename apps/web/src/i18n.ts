/**
 * Interface texts. Every text shown to the user goes through `t()`, so that an
 * English translation can be added later by filling the `en` table.
 * Keys are grouped by screen. `{name}` placeholders are filled by t(key, values).
 */
const fr = {
  "app.title": "Stemma84",
  "nav.people": "Individus",
  "nav.tree": "Arbre",
  "nav.sources": "Sources",
  "nav.media": "Médias",
  "nav.places": "Lieux",
  "nav.research": "Recherches",
  "nav.corrections": "Corrections",
  "nav.gedcom": "GEDCOM",
  "nav.settings": "Réglages",
  "status.server": "Serveur",
  "status.online": "connecté",
  "status.offline": "injoignable",
  "home.soon": "Cet écran arrive dans une prochaine version.",

  // Individuals
  "people.empty.title": "Votre arbre est vide",
  "people.empty.text": "Importez le fichier GEDCOM exporté de votre logiciel de généalogie (Heredis, Geneanet…) pour retrouver tout votre arbre ici.",
  "people.empty.action": "Importer un GEDCOM",
  "people.search": "Rechercher un nom",
  "people.count": "{shown} sur {total} individus",
  "people.choose": "Choisissez une personne dans la liste.",
  "people.unknownName": "Sans nom",
  "people.private": "Fiche privée",
  "people.record.soon": "La fiche complète (événements, sources, notes, famille) arrive dans la prochaine version.",
  "gauge.birth": "Naissance",
  "gauge.union": "Union",
  "gauge.death": "Décès",
  "gauge.help": "Barre basse : rien de saisi. Mi-hauteur : saisi. Pleine : complet (date exacte, lieu, source, recherches terminées).",
  "gauge.missing": "non saisi",
  "gauge.entered": "saisi",
  "gauge.complete": "complet",

  // GEDCOM
  "gedcom.title": "Importer un fichier GEDCOM",
  "gedcom.intro": "Le fichier est d'abord analysé sans rien changer : vous voyez ce qu'il contient avant de l'importer. Une sauvegarde est faite automatiquement juste avant l'import.",
  "gedcom.drop": "Déposez votre fichier .ged ici, ou cliquez pour le choisir",
  "gedcom.reading": "Analyse de {name}…",
  "gedcom.report": "Contenu de {name}",
  "gedcom.software": "Exporté par {name}",
  "gedcom.count.persons": "Individus",
  "gedcom.count.families": "Couples",
  "gedcom.count.events": "Événements",
  "gedcom.count.places": "Lieux",
  "gedcom.count.sources": "Sources",
  "gedcom.count.citations": "Citations",
  "gedcom.count.repositories": "Dépôts d'archives",
  "gedcom.count.notes": "Notes",
  "gedcom.count.research_tasks": "Recherches à faire",
  "gedcom.warnings": "{count} remarque(s)",
  "gedcom.noWarnings": "Aucun problème trouvé dans le fichier.",
  "gedcom.kept": "Données propres à votre logiciel gardées telles quelles pour un futur export : {count}.",
  "gedcom.replaceWarning": "Votre arbre contient déjà {count} individus. L'import les remplacera tous (une sauvegarde est faite avant : on peut revenir en arrière depuis Réglages, Sauvegardes).",
  "gedcom.replaceConfirm": "Remplacer l'arbre actuel",
  "gedcom.import": "Importer",
  "gedcom.importing": "Sauvegarde puis import en cours…",
  "gedcom.done": "Import terminé : {count} individus.",
  "gedcom.see": "Voir les individus",
  "gedcom.other": "Choisir un autre fichier",
  "gedcom.export.soon": "L'export GEDCOM arrive dans une prochaine version.",

  "common.cancel": "Annuler",
  "common.close": "Fermer",
  "common.loading": "Chargement…",
  "common.never": "jamais",
  "error.not_gedcom": "Ce fichier n'est pas un fichier GEDCOM.",
  "error.tree_not_empty": "Votre arbre n'est pas vide : cochez « Remplacer l'arbre actuel » pour l'importer quand même.",
  "error.file_too_big": "Ce fichier est trop gros (50 Mo au plus).",

  // Sign-in
  "auth.setup.title": "Bienvenue dans Stemma84",
  "auth.setup.intro": "Créez votre compte de propriétaire. C'est lui qui gère l'arbre, les sauvegardes et les accès de la famille. Il n'existe aucun mot de passe par défaut.",
  "auth.setup.submit": "Créer mon compte",
  "auth.login.title": "Connexion",
  "auth.login.submit": "Se connecter",
  "auth.username": "Identifiant",
  "auth.displayName": "Nom affiché",
  "auth.password": "Mot de passe",
  "auth.passwordConfirm": "Mot de passe (confirmation)",
  "auth.passwordHint": "12 caractères au moins. Une phrase de quelques mots est plus sûre et plus facile à retenir qu'un mot compliqué.",
  "auth.passwordMismatch": "Les deux mots de passe sont différents.",
  "auth.remember": "Rester connecté sur cet appareil",
  "auth.code": "Code à 6 chiffres de l'application d'authentification (ou code de secours)",
  "auth.logout": "Se déconnecter",
  "auth.obligation.change_password": "Votre mot de passe a été réinitialisé : choisissez-en un nouveau.",
  "auth.obligation.enable_two_factor": "Ce serveur est accessible depuis Internet : activez la double authentification pour protéger votre compte.",

  // Settings
  "settings.title": "Réglages",
  "settings.backups": "Sauvegardes",
  "settings.security": "Sécurité",
  "settings.devices": "Appareils connectés",
  "settings.activity": "Journal d'activité",

  // Backups
  "backup.now": "Sauvegarder maintenant",
  "backup.running": "Sauvegarde en cours…",
  "backup.done": "Sauvegarde terminée.",
  "backup.last": "Dernière sauvegarde réussie : {date}",
  "backup.next": "Prochaine sauvegarde automatique : {date}",
  "backup.folder": "Dossier : {folder}",
  "backup.alert.failed": "La dernière sauvegarde a échoué : {message}",
  "backup.alert.stale": "Aucune sauvegarde n'a réussi depuis plus de 48 heures.",
  "backup.alert.open": "Voir les sauvegardes",
  "backup.list": "Sauvegardes disponibles",
  "backup.kind.daily": "quotidienne",
  "backup.kind.manual": "à la demande",
  "backup.kind.before-operation": "avant une opération",
  "backup.kind.before-restore": "avant restauration",
  "backup.contents": "{persons} personnes, {media} médias, {size}",
  "backup.verify": "Vérifier",
  "backup.verify.ok": "Sauvegarde vérifiée : tout se relit correctement.",
  "backup.verify.bad": "Problèmes trouvés : {problems}",
  "backup.restore": "Restaurer",
  "backup.restore.confirm": "Remettre l'arbre et les médias dans l'état du {date} ? L'état actuel sera d'abord sauvegardé : vous pourrez revenir en arrière.",
  "backup.restore.done": "Restauration terminée. L'état précédent a été sauvegardé.",
  "backup.delete": "Supprimer",
  "backup.delete.confirm": "Supprimer définitivement la sauvegarde du {date} ?",
  "backup.download": "Télécharger une sauvegarde complète",
  "backup.download.intro": "Une archive avec la base et tous les médias, à garder ailleurs que sur le serveur (disque externe, clé USB, cloud).",
  "backup.download.password": "Mot de passe pour chiffrer l'archive (facultatif, 12 caractères au moins)",
  "backup.download.passwordWarning": "Sans ce mot de passe, l'archive chiffrée ne pourra pas être ouverte : notez-le.",
  "backup.download.submit": "Préparer le téléchargement",
  "backup.download.preparing": "Préparation de l'archive…",
  "backup.warnings": "{count} avertissement(s)",

  // Security
  "security.password.title": "Changer de mot de passe",
  "security.password.current": "Mot de passe actuel",
  "security.password.new": "Nouveau mot de passe",
  "security.password.submit": "Changer le mot de passe",
  "security.password.done": "Mot de passe changé. Les autres appareils ont été déconnectés.",
  "security.2fa.title": "Double authentification",
  "security.2fa.on": "Activée : un code de votre téléphone est demandé à chaque connexion.",
  "security.2fa.off": "Désactivée. Activez-la pour qu'un mot de passe volé ne suffise pas à entrer.",
  "security.2fa.start": "Activer la double authentification",
  "security.2fa.scan": "Scannez ce code avec votre application d'authentification (Google Authenticator, Microsoft Authenticator, l'application de votre gestionnaire de mots de passe…), ou saisissez la clé :",
  "security.2fa.confirm": "Puis tapez le code à 6 chiffres affiché :",
  "security.2fa.enable": "Confirmer",
  "security.2fa.recovery": "Codes de secours, à imprimer ou noter et garder à l'abri. Chacun remplace une fois le code du téléphone, si vous le perdez. Ils ne seront plus affichés.",
  "security.2fa.recoveryDone": "J'ai noté mes codes de secours",
  "security.2fa.disable": "Désactiver",
  "devices.current": "cet appareil",
  "devices.lastSeen": "dernière activité {date}",
  "devices.signOut": "Déconnecter",

  // Activity log
  "activity.login": "Connexion",
  "activity.login_failed": "Échec de connexion",
  "activity.logout": "Déconnexion",
  "activity.account_created": "Compte créé",
  "activity.password_changed": "Mot de passe changé",
  "activity.password_reset_from_server": "Mot de passe réinitialisé sur le serveur",
  "activity.session_closed": "Appareil déconnecté",
  "activity.two_factor_enabled": "Double authentification activée",
  "activity.two_factor_disabled": "Double authentification désactivée",
  "activity.recovery_code_used": "Code de secours utilisé",
  "activity.backup": "Sauvegarde",
  "activity.backup_failed": "Échec de sauvegarde",
  "activity.restore": "Restauration",
  "activity.gedcom_import": "Import GEDCOM",

  // Errors sent by the server
  "error.invalid_credentials": "Identifiant ou mot de passe incorrect.",
  "error.invalid_code": "Code incorrect.",
  "error.code_required": "Saisissez le code de votre application d'authentification.",
  "error.too_many_attempts": "Trop d'essais. Réessayez dans {seconds} secondes.",
  "error.password_too_short": "Le mot de passe doit faire au moins 12 caractères.",
  "error.password_too_long": "Le mot de passe est trop long.",
  "error.password_too_simple": "Ce mot de passe est trop simple.",
  "error.password_contains_username": "Le mot de passe ne doit pas contenir l'identifiant.",
  "error.invalid_username": "L'identifiant doit faire de 3 à 40 caractères : lettres, chiffres, point, tiret.",
  "error.already_set_up": "Le compte propriétaire existe déjà.",
  "error.two_factor_required": "La double authentification est obligatoire sur ce serveur.",
  "error.restore_failed": "La restauration a échoué : {message}",
  "error.link_expired": "Le lien a expiré : préparez à nouveau le téléchargement.",
  "error.unknown": "Une erreur est survenue ({code}).",
} as const;

export type TextKey = keyof typeof fr;

const en: Partial<Record<TextKey, string>> = {
  "nav.people": "People",
  "nav.tree": "Tree",
};

const tables = { fr, en } as const;
export type Locale = keyof typeof tables;

let current: Locale = "fr";

export function setLocale(locale: Locale): void {
  current = locale;
}

/** Text for `key` in the current language, falling back to French. */
export function t(key: TextKey, values: Record<string, string | number> = {}): string {
  const text: string = tables[current][key] ?? fr[key];
  return text.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? `{${name}}`));
}

/** Message for an error sent by the server. */
export function errorText(error: unknown): string {
  const e = error as { code?: string; details?: Record<string, unknown> };
  const code = e?.code ?? "unknown";
  const key = `error.${code}` as TextKey;
  if (key in fr) {
    return t(key, {
      seconds: Number(e.details?.retryAfterSeconds ?? 0),
      message: String(e.details?.message ?? ""),
    });
  }
  return t("error.unknown", { code });
}

/** "17/12/2026 à 03:00" */
export function formatDateTime(iso: string | null): string {
  if (!iso) return t("common.never");
  const d = new Date(iso);
  return `${d.toLocaleDateString("fr-FR")} à ${d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`;
}

/** "1,2 Go" */
export function formatBytes(bytes: number): string {
  const units = ["octets", "Ko", "Mo", "Go", "To"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toLocaleString("fr-FR", { maximumFractionDigits: unit ? 1 : 0 })} ${units[unit]}`;
}
