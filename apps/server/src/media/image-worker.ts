/**
 * Processus à part qui traite les images (voir image-jobs.ts et image-ops.ts).
 * Un travail à la fois, reçu par message ; la réponse donne aussi la mémoire du
 * processus, pour qu'il soit remplacé avant de trop grossir. S'il tombe (manque
 * de mémoire, image piégée), seul le travail en cours échoue : le serveur reste
 * debout et en relance un autre au besoin.
 */
import { ImageReadError } from "./decode.ts";
import { runJob, type ImageJob } from "./image-ops.ts";
import { PreviewError } from "./preview.ts";

process.on("message", async (message: { id: number; job: ImageJob }) => {
  let reply: Record<string, unknown>;
  try {
    reply = { id: message.id, ok: true, result: await runJob(message.job) };
  } catch (e) {
    const known = e instanceof PreviewError || e instanceof ImageReadError;
    reply = { id: message.id, ok: false, error: known ? e.message : "image_failed", detail: known ? undefined : String(e) };
  }
  // Libère tout de suite les gros tampons du travail fini.
  (globalThis as { gc?: () => void }).gc?.();
  process.send!({ ...reply, rss: process.memoryUsage().rss });
});
// Le serveur s'est arrêté : ce processus aussi.
process.on("disconnect", () => process.exit(0));
