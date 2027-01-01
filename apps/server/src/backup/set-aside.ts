/**
 * Prévenir les sauvegardes avant d'effacer une image.
 *
 * En sauvegarde légère, l'original est le seul exemplaire de l'image : avant de l'effacer,
 * il faut le mettre de côté si une sauvegarde en a besoin. Ceux qui effacent ne connaissent
 * que le dossier des médias ; chaque BackupService s'inscrit donc ici pour le sien.
 */
import path from "node:path";

const keepers = new Map<string, (file: string) => void>();

/** Inscrit (ou retire, avec null) ce qui met de côté les images de ce dossier. */
export function onErase(mediaDir: string, keep: ((file: string) => void) | null): void {
  if (keep) keepers.set(path.resolve(mediaDir), keep);
  else keepers.delete(path.resolve(mediaDir));
}

/** À appeler juste avant d'effacer un fichier du dossier des médias. Une erreur doit empêcher l'effacement. */
export function beforeErase(mediaDir: string, file: string): void {
  keepers.get(path.resolve(mediaDir))?.(file);
}
