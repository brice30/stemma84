/**
 * Espace disque, sous /api/storage. Propriétaire seulement.
 *
 *   GET /        les disques de Stemma84 : taille, place libre, niveau d'alerte (rapide,
 *                demandé par le bandeau de chaque écran)
 *   GET /usage   ce que Stemma84 y occupe, tous arbres compris : parcourt les dossiers,
 *                donc demandé seulement par Réglages → Espace disque
 *
 * Dans un conteneur, la place mesurée est celle du disque qui porte le dossier monté,
 * c'est-à-dire du volume du NAS.
 */
import { readdir, stat, statfs } from "node:fs/promises";
import path from "node:path";
import type { FastifyPluginAsync } from "fastify";
import { requireRole } from "../auth/guard.ts";
import { REMOVED_FOLDER, TREES_FOLDER } from "../trees/paths.ts";

const GB = 1024 ** 3;

export type DiskLevel = "ok" | "low" | "critical";
export type UsageKind = "images" | "backups" | "other";
export interface Disk {
  folder: string;
  totalBytes: number;
  freeBytes: number;
  level: DiskLevel;
  /** Ce que Stemma84 range sur ce disque. */
  holds: UsageKind[];
}

/**
 * Les deux conditions ensemble : 10 % d'un gros disque de NAS font encore des
 * centaines de Go, et 50 Go libres sont confortables sur un petit disque.
 */
export function diskLevel(freeBytes: number, totalBytes: number): DiskLevel {
  const share = freeBytes / totalBytes;
  if (share < 0.05 && freeBytes < 10 * GB) return "critical";
  if (share < 0.1 && freeBytes < 50 * GB) return "low";
  return "ok";
}

/** Null quand le système ne sait pas répondre (certains dossiers réseau). */
async function measure(folder: string): Promise<{ device: number; totalBytes: number; freeBytes: number } | null> {
  try {
    const [s, f] = await Promise.all([stat(folder), statfs(folder)]);
    const totalBytes = f.blocks * f.bsize;
    return totalBytes > 0 ? { device: s.dev, totalBytes, freeBytes: f.bavail * f.bsize } : null;
  } catch {
    return null;
  }
}

export async function readDisks(dataDir: string, backupDir: string): Promise<Disk[]> {
  const [data, backups] = await Promise.all([measure(dataDir), measure(backupDir)]);
  const disk = (folder: string, m: { totalBytes: number; freeBytes: number }, holds: UsageKind[]): Disk => ({
    folder,
    totalBytes: m.totalBytes,
    freeBytes: m.freeBytes,
    level: diskLevel(m.freeBytes, m.totalBytes),
    holds,
  });
  // Sur un Synology, deux dossiers partagés du même volume ont des numéros différents :
  // même taille et même place libre (à peu près, le disque sert pendant la mesure) = même disque.
  const same =
    data && backups && (data.device === backups.device || (data.totalBytes === backups.totalBytes && Math.abs(data.freeBytes - backups.freeBytes) < 64 * 1024 ** 2));
  if (same) return [disk(dataDir, data, ["images", "backups", "other"])];
  return [...(data ? [disk(dataDir, data, ["images", "other"])] : []), ...(backups ? [disk(backupDir, backups, ["backups"])] : [])];
}

/** À quoi sert un fichier du dossier des données, d'après son chemin (« arbres/cousins/media/… »). */
function kindOf(relative: string): UsageKind {
  const parts = relative.split(path.sep);
  if (parts[0] === TREES_FOLDER || parts[0] === REMOVED_FOLDER) parts.splice(0, 2);
  return parts[0] === "media" || parts[0] === "import" || parts[0]?.startsWith("media-retires-") ? "images" : "other";
}

export async function readUsage(dataDir: string, backupDir: string): Promise<Record<UsageKind, number>> {
  const usage: Record<UsageKind, number> = { images: 0, backups: 0, other: 0 };
  const data = path.resolve(dataDir);
  const backups = path.resolve(backupDir);
  const walk = async (folder: string, inBackups: boolean): Promise<void> => {
    const entries = await readdir(folder, { withFileTypes: true }).catch(() => []); // dossier illisible ou parti entre-temps
    for (const entry of entries) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) {
        // Les sauvegardes sont souvent dans le dossier des données : comptées à part, une seule fois.
        if (inBackups || full !== backups) await walk(full, inBackups);
      } else if (entry.isFile()) {
        const size = await stat(full).then((s) => s.size, () => 0);
        usage[inBackups ? "backups" : kindOf(path.relative(data, full))] += size;
      }
    }
  };
  await walk(data, false);
  await walk(backups, true);
  return usage;
}

/** `folders` : ceux du premier arbre, qui contiennent ceux des autres. */
export const storageRoutes =
  (folders: () => { dataDir: string; backupDir: string }): FastifyPluginAsync =>
  async (app) => {
    app.addHook("preHandler", async (request, reply) => {
      if (!requireRole(request, reply, "owner")) return reply;
    });
    app.get("/", async () => {
      const { dataDir, backupDir } = folders();
      return { disks: await readDisks(dataDir, backupDir) };
    });
    app.get("/usage", async () => {
      const { dataDir, backupDir } = folders();
      return readUsage(dataDir, backupDir);
    });
  };
