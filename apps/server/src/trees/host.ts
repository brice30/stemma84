/**
 * Plusieurs arbres sur le même serveur, complètement indépendants.
 *
 * Chaque arbre est un Stemma84 entier : sa base, ses images, son dossier
 * d'import, ses comptes, son accès pour l'IA, ses sauvegardes. Rien ne passe de
 * l'un à l'autre, sinon ce qui ne parle de personne (pays téléchargés) et la
 * file des images, commune pour ne pas charger la machine davantage.
 *
 *   <données>/                    le premier arbre, à la racine du site
 *   <données>/arbres/cousins/     un autre, à l'adresse /arbres/cousins/
 *   <données>/arbres-supprimes/   ceux qu'on a supprimés, qu'on peut remettre
 *   <sauvegardes>/arbres/cousins/ ses sauvegardes
 *
 * Le nom de chaque arbre est dans son fichier arbre.json. Le serveur écoute sur
 * un seul port : dispatch() remet chaque requête à l'arbre de son adresse.
 *
 * Le compte du propriétaire (même identifiant dans chaque base) est le même
 * partout : même mot de passe, même double authentification. Voir routes/trees.ts.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import type { IncomingMessage, RequestListener, ServerResponse } from "node:http";
import path from "node:path";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import type { FastifyInstance } from "fastify";
import { withDefaults } from "@stemma84/core";
import { buildApp } from "../app.ts";
import { BackupService } from "../backup/service.ts";
import type { ServerConfig } from "../config.ts";
import { copyBeforeUpgrade, rememberVersion } from "../db/before-upgrade.ts";
import { Store } from "../db/store.ts";
import { ImageJobs } from "../media/image-jobs.ts";
import { SERVER_VERSION } from "../routes/health.ts";
import { MAIN_TREE, REMOVED_FOLDER, TREES_FOLDER, routeToTree, slugOf, validTreeId } from "./paths.ts";

/** Les arbres se sauvegardent l'un après l'autre, à dix minutes d'écart. */
const BACKUP_GAP_MINUTES = 10;

export interface OpenTree {
  id: string;
  config: ServerConfig;
  store: Store;
  backups: BackupService;
  app: FastifyInstance;
}
interface TreeFile {
  name?: string;
  createdAt?: string;
  removedAt?: string;
}
export interface RemovedTree {
  id: string;
  name: string;
  removedAt: string | null;
}

/** Refus, avec un code traduit par l'interface (error.<code>). */
export class TreeError extends Error {
  readonly code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

type Row = Record<string, SQLInputValue>;
/** Ce qui permet de se connecter, copié d'un arbre à l'autre pour le propriétaire. */
const CREDENTIALS = ["display_name", "password_hash", "must_change_password", "totp_secret", "totp_enabled", "totp_last_step", "recovery_codes", "reset_key", "updated_at"];
const ownerRow = (db: DatabaseSync) => db.prepare("SELECT * FROM users WHERE role = 'owner' AND kind = 'account' AND disabled_at IS NULL").get() as Row | undefined;

function readTreeFile(dir: string): TreeFile {
  try {
    const value = JSON.parse(readFileSync(path.join(dir, "arbre.json"), "utf8")) as unknown;
    return typeof value === "object" && value !== null ? (value as TreeFile) : {};
  } catch {
    return {};
  }
}
const writeTreeFile = (dir: string, value: TreeFile) => writeFileSync(path.join(dir, "arbre.json"), `${JSON.stringify(value, null, 2)}\n`);

/** Sous Windows, un antivirus ou une image en cours peut tenir un fichier un instant. */
async function moveFolder(from: string, to: string): Promise<void> {
  mkdirSync(path.dirname(to), { recursive: true });
  for (let attempt = 0; ; attempt++) {
    try {
      return renameSync(from, to);
    } catch (error) {
      if (attempt >= 10) throw error;
      await new Promise((r) => setTimeout(r, 200));
    }
  }
}

export class TreeHost {
  readonly #config: ServerConfig;
  readonly #images: ImageJobs;
  readonly #open = new Map<string, OpenTree>();
  /** Arbres qui n'ont pas pu s'ouvrir : montrés comme tels, sans empêcher les autres de marcher. */
  readonly #broken = new Set<string>();
  /** Une création, une suppression ou une remise à la fois. */
  #queue: Promise<unknown> = Promise.resolve();
  #started = false;

  private constructor(config: ServerConfig) {
    this.#config = config;
    this.#images = new ImageJobs({ cacheDir: path.join(config.dataDir, "cache", "images"), cacheMb: config.imageCacheMb });
  }

  /** Ouvre le premier arbre, puis tous les autres. */
  static async start(config: ServerConfig): Promise<TreeHost> {
    const host = new TreeHost(config);
    try {
      await host.#openTree(MAIN_TREE);
    } catch (error) {
      host.#images.close();
      throw error;
    }
    for (const id of host.#folders(host.#treesDir)) {
      try {
        await host.#openTree(id);
      } catch (error) {
        host.#broken.add(id);
        host.main.app.log.error(error, `L'arbre « ${id} » n'a pas pu s'ouvrir`);
      }
    }
    // Un seul port : la requête va à l'arbre de son adresse, le reste au premier.
    const server = host.main.app.server;
    const toMain = server.listeners("request") as RequestListener[];
    server.removeAllListeners("request");
    server.on("request", (request, response) => host.dispatch(request, response, () => toMain.forEach((listener) => listener.call(server, request, response))));
    return host;
  }

  get main(): OpenTree {
    return this.#open.get(MAIN_TREE)!;
  }
  get trees(): OpenTree[] {
    return [...this.#open.values()];
  }
  get broken(): string[] {
    return [...this.#broken];
  }
  tree(id: string): OpenTree | undefined {
    return this.#open.get(id);
  }

  get #treesDir() {
    return path.join(this.#config.dataDir, TREES_FOLDER);
  }
  get #removedDir() {
    return path.join(this.#config.dataDir, REMOVED_FOLDER);
  }
  #dirOf(id: string): string {
    if (id === MAIN_TREE) return this.#config.dataDir;
    if (!validTreeId(id)) throw new TreeError("tree_not_found");
    return path.join(this.#treesDir, id);
  }
  /** Dossiers d'arbres : pas ceux du NAS (@eaDir…), qui ne sont pas des identifiants valables. */
  #folders(dir: string): string[] {
    if (!existsSync(dir)) return [];
    return readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isDirectory() && validTreeId(e.name) && existsSync(path.join(dir, e.name, "stemma84.db")))
      .map((e) => e.name)
      .sort();
  }

  /** Nom donné par l'utilisateur ; null pour le premier arbre tant qu'il n'en a pas. */
  nameOf(id: string): string | null {
    return readTreeFile(this.#dirOf(id)).name ?? (id === MAIN_TREE ? null : id);
  }
  pathOf = (id: string): string => (id === MAIN_TREE ? "/" : `/${TREES_FOLDER}/${id}/`);

  #configOf(id: string): ServerConfig {
    if (id === MAIN_TREE) return this.#config;
    const dataDir = this.#dirOf(id);
    return {
      ...this.#config,
      dataDir,
      basePath: `/${TREES_FOLDER}/${id}`,
      sharedDir: this.#config.dataDir,
      sessionCookie: `${this.#config.sessionCookie}_${id}`,
      mediaDir: path.join(dataDir, "media"),
      importDir: path.join(dataDir, "import"),
      backupDir: path.join(this.#config.backupDir, TREES_FOLDER, id),
      backupOffsetMinutes: this.#open.size * BACKUP_GAP_MINUTES,
    };
  }

  async #openTree(id: string): Promise<OpenTree> {
    const config = this.#configOf(id);
    mkdirSync(config.dataDir, { recursive: true });
    // Nouvelle version : copie de la base avant que les migrations ne la modifient.
    const copy = copyBeforeUpgrade(config.dataDir, SERVER_VERSION);
    if (copy && process.env.NODE_ENV !== "test") console.log(`Nouvelle version ${SERVER_VERSION} : base copiée dans ${copy}`);
    const store = new Store(path.join(config.dataDir, "stemma84.db"));
    try {
      let log: (message: string) => void = () => {};
      const backups = new BackupService(store, config, (message) => log(message));
      const app = await buildApp({ config, store, backups, trees: this, images: this.#images });
      log = (message) => app.log.info(message);
      await app.ready();
      const tree = { id, config, store, backups, app };
      this.#open.set(id, tree);
      this.#broken.delete(id);
      if (id !== MAIN_TREE) this.shareCredentials(this.main, tree);
      if (this.#started) this.#startTree(tree);
      return tree;
    } catch (error) {
      store.close();
      throw error;
    }
  }

  #startTree(tree: OpenTree): void {
    tree.backups.start();
    rememberVersion(tree.config.dataDir, SERVER_VERSION);
  }

  /** Une fois le serveur à l'écoute : sauvegardes quotidiennes, et version notée dans chaque dossier. */
  started(): void {
    this.#started = true;
    for (const tree of this.trees) this.#startTree(tree);
  }

  dispatch(request: IncomingMessage, response: ServerResponse, toMain: () => void): void {
    const target = routeToTree(request.url ?? "/");
    if (!target) return toMain();
    const tree = target.id === MAIN_TREE ? undefined : this.#open.get(target.id);
    if (tree) {
      request.url = target.url;
      tree.app.routing(request, response);
    } else if (/^\/(api|oauth|\.well-known)\//.test(target.url)) {
      response.writeHead(404, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }).end('{"error":"tree_not_found"}');
    } else {
      // Arbre supprimé, ou lien mal recopié : le premier arbre, qui demande de se connecter.
      response.writeHead(302, { Location: "/", "Cache-Control": "no-store" }).end();
    }
  }

  async #closeTree(tree: OpenTree): Promise<void> {
    this.#open.delete(tree.id);
    const steps = [() => tree.app.close(), () => tree.backups.stop(), () => tree.store.close()];
    for (const step of steps) {
      try {
        await step();
      } catch (error) {
        console.error(`Fermeture de l'arbre « ${tree.id} »`, error);
      }
    }
  }

  /** Arrêt du serveur : d'abord ne plus recevoir de requêtes, puis fermer chaque arbre. */
  async close(): Promise<void> {
    const { main } = this;
    await main.app.close();
    await Promise.all(this.trees.map((tree) => this.#closeTree(tree)));
    this.#images.close();
  }

  // ---------------------------------------------------------------------------
  // Le compte du propriétaire, le même dans tous ses arbres
  // ---------------------------------------------------------------------------

  /** Le propriétaire du premier arbre est celui du serveur : lui seul ajoute et retire des arbres. */
  managerId(): string | null {
    return (ownerRow(this.main.store.realDb)?.id as string | undefined) ?? null;
  }
  ownerId(tree: OpenTree): string | null {
    return (ownerRow(tree.store.realDb)?.id as string | undefined) ?? null;
  }

  /** Recopie le mot de passe et la double authentification, sauf si l'autre arbre en a de plus récents. */
  shareCredentials(from: OpenTree, to: OpenTree): void {
    const source = ownerRow(from.store.realDb);
    const target = ownerRow(to.store.realDb);
    if (!source || !target || from === to || source.id !== target.id || String(source.updated_at) < String(target.updated_at)) return;
    to.store.realDb.prepare(`UPDATE users SET ${CREDENTIALS.map((c) => `${c} = ?`).join(", ")} WHERE id = ?`).run(...CREDENTIALS.map((c) => source[c]!), source.id!);
  }

  // ---------------------------------------------------------------------------
  // Ajouter, renommer, supprimer, remettre
  // ---------------------------------------------------------------------------

  #oneAtATime<T>(work: () => Promise<T>): Promise<T> {
    const run = this.#queue.then(work, work);
    this.#queue = run.catch(() => {});
    return run;
  }

  #checkName(name: string, except?: string): string {
    const clean = name.trim().replace(/\s+/g, " ").slice(0, 80);
    if (!clean) throw new TreeError("tree_name_required");
    const same = (id: string) => id !== except && this.nameOf(id)?.toLowerCase() === clean.toLowerCase();
    if ([...this.#open.keys(), ...this.#broken].some(same)) throw new TreeError("tree_name_taken");
    return clean;
  }

  /** Un arbre vide, avec le compte du propriétaire et les réglages de l'arbre où il se trouve. */
  create(name: string, from: OpenTree): Promise<OpenTree> {
    return this.#oneAtATime(async () => {
      const clean = this.#checkName(name);
      // Jamais le nom d'un ancien dossier : ses sauvegardes ne doivent pas se mêler à celles du nouveau.
      const used = (id: string) =>
        id === MAIN_TREE || [this.#dirOf(id), path.join(this.#removedDir, id), path.join(this.#config.backupDir, TREES_FOLDER, id)].some((dir) => existsSync(dir));
      const slug = slugOf(clean);
      let id = slug;
      for (let n = 2; used(id); n++) id = `${slug}-${n}`;
      const dir = this.#dirOf(id);
      mkdirSync(dir, { recursive: true });
      try {
        writeTreeFile(dir, { name: clean, createdAt: new Date().toISOString() });
        const tree = await this.#openTree(id);
        const owner = ownerRow(from.store.realDb)!;
        const columns = Object.keys(owner);
        const db = tree.store.realDb;
        db.prepare(`INSERT INTO users (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`).run(...columns.map((c) => owner[c]!));
        const saved = from.store.realDb.prepare("SELECT value FROM preferences WHERE id = 1").get();
        if (saved) {
          const preferences = withDefaults(JSON.parse(String(saved.value)));
          // L'individu principal est une personne de l'autre arbre.
          preferences.general.rootPersonId = null;
          db.prepare("INSERT INTO preferences (id, value, updated_at, updated_by) VALUES (1, ?, ?, ?)").run(JSON.stringify(preferences), new Date().toISOString(), owner.id!);
        }
        return tree;
      } catch (error) {
        const half = this.#open.get(id);
        if (half) await this.#closeTree(half);
        // Rien n'y a encore été saisi : ce dossier vient d'être fait ici.
        rmSync(dir, { recursive: true, force: true });
        throw error;
      }
    });
  }

  rename(id: string, name: string): string {
    if (!this.#open.has(id)) throw new TreeError("tree_not_found");
    const clean = this.#checkName(name, id);
    const dir = this.#dirOf(id);
    writeTreeFile(dir, { ...readTreeFile(dir), name: clean });
    return clean;
  }

  /** Retire un arbre du serveur ; son dossier est gardé dans arbres-supprimes. */
  remove(id: string): Promise<void> {
    return this.#oneAtATime(async () => {
      if (id === MAIN_TREE) throw new TreeError("tree_main");
      const tree = this.#open.get(id);
      if (!tree) throw new TreeError("tree_not_found");
      const dir = this.#dirOf(id);
      await this.#closeTree(tree);
      try {
        await moveFolder(dir, path.join(this.#removedDir, id));
      } catch (error) {
        await this.#openTree(id);
        throw error;
      }
      const removed = path.join(this.#removedDir, id);
      writeTreeFile(removed, { ...readTreeFile(removed), removedAt: new Date().toISOString() });
    });
  }

  removed(): RemovedTree[] {
    return this.#folders(this.#removedDir).map((id) => {
      const file = readTreeFile(path.join(this.#removedDir, id));
      return { id, name: file.name ?? id, removedAt: file.removedAt ?? null };
    });
  }

  putBack(id: string): Promise<OpenTree> {
    return this.#oneAtATime(async () => {
      const from = this.#removedFolder(id);
      const dir = this.#dirOf(id);
      if (existsSync(dir)) throw new TreeError("tree_name_taken");
      const { removedAt: _removedAt, ...file } = readTreeFile(from);
      // Son nom a pu être repris entre-temps.
      const name = file.name ?? id;
      if ([...this.#open.keys()].some((other) => this.nameOf(other)?.toLowerCase() === name.toLowerCase())) throw new TreeError("tree_name_taken");
      await moveFolder(from, dir);
      writeTreeFile(dir, file);
      try {
        return await this.#openTree(id);
      } catch (error) {
        this.#broken.add(id);
        throw error;
      }
    });
  }

  /** Efface pour de bon un arbre déjà supprimé. Ses sauvegardes restent dans leur dossier. */
  erase(id: string): Promise<void> {
    return this.#oneAtATime(async () => {
      rmSync(this.#removedFolder(id), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    });
  }

  #removedFolder(id: string): string {
    if (!this.#folders(this.#removedDir).includes(id)) throw new TreeError("tree_not_found");
    return path.join(this.#removedDir, id);
  }
}
