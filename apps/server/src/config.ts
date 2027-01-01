/**
 * Server configuration, read from environment variables.
 *
 * Every setting has a default so that `npm run dev:server` works without any
 * configuration. In Docker, the variables are set in docker-compose.yml.
 * The list is documented in docs/installation.md and docs/sauvegarde-et-securite.md.
 */
import path from "node:path";
import { OnlineAddress } from "./online.ts";

export interface BackupRetention {
  /** Number of days for which the newest backup of the day is kept. */
  daily: number;
  /** Number of weeks for which the newest backup of the week is kept. */
  weekly: number;
  /** Number of months for which the newest backup of the month is kept. */
  monthly: number;
}

/** Le propriétaire doit-il activer la double authentification ? Oui dès que le serveur est sur Internet. */
export const ownerNeeds2fa = (config: ServerConfig): boolean => config.requireOwner2fa || (!config.owner2faFixed && config.online.publicUrl !== null);

export interface ServerConfig {
  /** TCP port the server listens on. Default 8484. */
  port: number;
  /** Interface to listen on. "0.0.0.0" in a container, so the port can be published. */
  host: string;
  /** Folder holding the database and the media files. Must be persistent (a Docker volume). */
  dataDir: string;
  /**
   * Chemin de cet arbre dans l'adresse : "" pour le premier, « /arbres/cousins »
   * pour un autre (trees/host.ts).
   */
  basePath: string;
  /** Ce que tous les arbres partagent : pays téléchargés, cache des images. Le dossier de données du premier. */
  sharedDir: string;
  /** Cookie de session, propre à chaque arbre : ouvrir l'un ne déconnecte pas de l'autre. */
  sessionCookie: string;
  /** Décalage de la sauvegarde quotidienne, en minutes : les arbres se sauvegardent l'un après l'autre. */
  backupOffsetMinutes: number;
  /** Folder of the media files (inside dataDir). */
  mediaDir: string;
  /**
   * Import folder (inside dataDir): images of records copied there by the user,
   * that the AI assistant proposes to attach (routes/media-import.ts).
   */
  importDir: string;
  /** Folder of the built web app, served at "/". Null when it is served separately (development). */
  webDir: string | null;
  /** Folder of the backups. Better on another disk than dataDir. */
  backupDir: string;
  /** Time of the daily backup, "HH:MM", server local time (TZ). */
  backupTime: string;
  backupRetention: BackupRetention;
  /**
   * Address(es) of the reverse proxy whose X-Forwarded-* headers are trusted
   * ("192.168.1.10", "172.16.0.0/12"). Null: such headers are ignored, so a
   * visitor cannot pretend to come from another address.
   */
  trustProxy: string | null;
  /** How long "stay signed in" lasts without visiting, in days. */
  sessionDays: number;
  /**
   * Whether the owner must enable two-factor authentication before using the
   * application. On by default when a reverse proxy or a public https address
   * is declared, that is when the server is reachable from the Internet.
   */
  requireOwner2fa: boolean;
  /**
   * Adresse publique du serveur (« https://genealogie.example.org »), telle que
   * la voient les connecteurs de Claude. Null : déduite de chaque requête
   * (protocole et nom d'hôte, en-têtes du proxy compris).
   */
  publicUrl: string | null;
  /** Adresse publique et proxy confirmés dans l'application, quand les variables sont vides. Partagé par tous les arbres. */
  online: OnlineAddress;
  /** STEMMA_REQUIRE_2FA remplie : la confirmation d'une adresse ne change plus l'obligation. */
  owner2faFixed: boolean;
  /** Code d'installation fixé par l'hébergeur (STEMMA_SETUP_CODE) ; null : tiré au sort (auth/setup-code.ts). */
  setupCode: string | null;
  /** Serveur embarqué dans l'application Windows (STEMMA_DESKTOP=1) : synchronisation avec le serveur de référence. */
  desktop: boolean;
  /**
   * Façon de travailler choisie à l'installation de l'application Windows
   * (STEMMA_DESKTOP_MODE) : « server », relié à un serveur, ou « alone », seul.
   */
  desktopMode: "server" | "alone";
  /** Secret tiré à chaque lancement par l'application Windows, pour lancer elle-même les échanges (auth/guard.ts). */
  desktopToken: string | null;
  /**
   * Taille du cache des images sur disque, en Mo (STEMMA_IMAGE_CACHE_MB, 1024 par
   * défaut) : scans décodés et aperçus déjà faits pour l'IA (media/image-jobs.ts).
   */
  imageCacheMb: number;
}

function positiveInteger(
  name: string,
  value: string | undefined,
  fallback: number,
): number {
  if (value === undefined || value === "") return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0)
    throw new Error(`${name} must be a whole number, got "${value}"`);
  return n;
}

/** « https://exemple.org/ » -> « https://exemple.org » ; refuse ce qui n'est pas une adresse web. */
export function publicOrigin(value: string | undefined): string | null {
  const text = value?.trim();
  if (!text) return null;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    throw new Error(
      `STEMMA_PUBLIC_URL must be an address like https://genealogie.example.org, got "${text}"`,
    );
  }
  if (url.protocol !== "https:" && url.protocol !== "http:")
    throw new Error(
      `STEMMA_PUBLIC_URL must start with https://, got "${text}"`,
    );
  if (url.pathname !== "/" || url.search || url.hash)
    throw new Error(
      `STEMMA_PUBLIC_URL must be the address of the site only, without a path, got "${text}"`,
    );
  return url.origin;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const port = Number(env.STEMMA_PORT ?? 8484);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(
      `STEMMA_PORT must be a port number, got "${env.STEMMA_PORT}"`,
    );
  }
  const dataDir = path.resolve(env.STEMMA_DATA_DIR ?? "data");

  const backupTime = env.STEMMA_BACKUP_TIME ?? "03:00";
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(backupTime)) {
    throw new Error(
      `STEMMA_BACKUP_TIME must look like 03:00, got "${backupTime}"`,
    );
  }
  const keep = (env.STEMMA_BACKUP_KEEP ?? "7/4/12").split("/");
  if (keep.length !== 3)
    throw new Error(`STEMMA_BACKUP_KEEP must look like 7/4/12`);
  const trustProxy = env.STEMMA_TRUST_PROXY?.trim() || null;
  const publicUrl = publicOrigin(env.STEMMA_PUBLIC_URL);
  const setupCode = env.STEMMA_SETUP_CODE?.trim() || null;
  if (setupCode && setupCode.replace(/[^a-z0-9]/gi, "").length < 8) throw new Error("STEMMA_SETUP_CODE must have at least 8 letters or digits");

  return {
    port,
    host: env.STEMMA_HOST ?? "127.0.0.1",
    dataDir,
    basePath: "",
    sharedDir: dataDir,
    sessionCookie: "stemma84_session",
    backupOffsetMinutes: 0,
    mediaDir: path.join(dataDir, "media"),
    importDir: path.join(dataDir, "import"),
    webDir: env.STEMMA_WEB_DIR ? path.resolve(env.STEMMA_WEB_DIR) : null,
    backupDir: path.resolve(
      env.STEMMA_BACKUP_DIR ?? path.join(dataDir, "backups"),
    ),
    backupTime,
    backupRetention: {
      daily: positiveInteger("STEMMA_BACKUP_KEEP", keep[0], 7),
      weekly: positiveInteger("STEMMA_BACKUP_KEEP", keep[1], 4),
      monthly: positiveInteger("STEMMA_BACKUP_KEEP", keep[2], 12),
    },
    trustProxy,
    sessionDays: positiveInteger(
      "STEMMA_SESSION_DAYS",
      env.STEMMA_SESSION_DAYS,
      30,
    ),
    requireOwner2fa:
      env.STEMMA_REQUIRE_2FA !== undefined
        ? env.STEMMA_REQUIRE_2FA === "true"
        : trustProxy !== null || (publicUrl?.startsWith("https://") ?? false),
    publicUrl,
    online: new OnlineAddress(dataDir, trustProxy !== null),
    owner2faFixed: env.STEMMA_REQUIRE_2FA !== undefined,
    setupCode,
    desktop: env.STEMMA_DESKTOP === "1",
    desktopMode: env.STEMMA_DESKTOP_MODE === "server" ? "server" : "alone",
    desktopToken: env.STEMMA_DESKTOP === "1" ? env.STEMMA_DESKTOP_TOKEN || null : null,
    imageCacheMb: Math.max(100, Number(env.STEMMA_IMAGE_CACHE_MB) || 1024),
  };
}
