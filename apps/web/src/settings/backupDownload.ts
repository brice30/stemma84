/** Sauvegarde complète à télécharger : demandée depuis les réglages et depuis le rappel de l'accueil. */
import { api } from "../api.ts";

export async function downloadFullBackup(password = ""): Promise<void> {
  const { downloadUrl, fileName } = await api<{ downloadUrl: string; fileName: string }>("POST", "/api/backups/archive", { password });
  // Un simple lien : le navigateur enregistre l'archive directement sur le disque, quelle que soit sa taille.
  const link = document.createElement("a");
  link.href = downloadUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
}
