/**
 * Adresse publique du serveur et reverse proxy, confirmés par le propriétaire.
 *
 * Le https est fait devant Stemma84 (hébergeur, NAS) : lui ne voit que du http. Le navigateur,
 * lui, connaît la vraie adresse. Quand le propriétaire ouvre l'arbre en https, l'application lui
 * demande si c'est bien l'adresse du site ; s'il confirme, elle est gardée ici avec l'adresse du
 * proxy par lequel il vient de passer, dont les en-têtes sont crus désormais.
 *
 * On ne croit jamais un proxy sans cet accord : n'importe quel visiteur peut envoyer ces en-têtes.
 * STEMMA_TRUST_PROXY remplie l'emporte : rien n'est demandé. STEMMA_PUBLIC_URL seule donne l'adresse
 * mais pas le proxy : il reste à confirmer, à cette adresse seulement (routes/online.ts).
 */
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { BlockList, isIP } from "node:net";
import path from "node:path";

interface Saved {
  publicUrl?: string;
  /** Adresse du proxy vue du serveur ; absente s'il ne s'est pas annoncé. */
  proxy?: string;
  /** « Non » : adresse à ne plus proposer. */
  ignored?: string;
}

const PRIVATE = new BlockList();
for (const [net, bits] of [["10.0.0.0", 8], ["172.16.0.0", 12], ["192.168.0.0", 16], ["127.0.0.0", 8], ["100.64.0.0", 10], ["169.254.0.0", 16]] as const) PRIVATE.addSubnet(net, bits);
PRIVATE.addAddress("::1", "ipv6");
PRIVATE.addSubnet("fc00::", 7, "ipv6");
PRIVATE.addSubnet("fe80::", 10, "ipv6");

/** « ::ffff:172.17.0.1 » -> « 172.17.0.1 ». */
const bare = (address: string | undefined) => (address ?? "").replace(/^::ffff:/i, "");

/** Le proxy de cette requête, s'il s'annonce et se trouve sur le réseau du serveur. */
export function announcedProxy(remoteAddress: string | undefined, headers: Record<string, unknown>): string | null {
  const address = bare(remoteAddress);
  const family = isIP(address);
  if (!family || !(headers["x-forwarded-for"] || headers["x-forwarded-proto"])) return null;
  return PRIVATE.check(address, family === 6 ? "ipv6" : "ipv4") ? address : null;
}

export class OnlineAddress {
  readonly #file: string;
  /** Proxy réglé par les variables du conteneur : rien à demander ni à confirmer. */
  readonly managed: boolean;
  #saved: Saved | null = null;

  constructor(dataDir: string, managed: boolean) {
    this.#file = path.join(dataDir, "adresse.json");
    this.managed = managed;
  }

  get #state(): Saved {
    if (this.managed) return {};
    if (!this.#saved) {
      try {
        this.#saved = JSON.parse(readFileSync(this.#file, "utf8")) as Saved;
      } catch {
        this.#saved = {};
      }
    }
    return this.#saved;
  }

  #save(next: Saved): void {
    writeFileSync(this.#file, `${JSON.stringify(next, null, 2)}\n`);
    this.#saved = next;
  }

  get publicUrl(): string | null {
    return this.#state.publicUrl ?? null;
  }
  get ignored(): string | null {
    return this.#state.ignored ?? null;
  }

  trusts(address: string | undefined): boolean {
    const { proxy } = this.#state;
    return proxy !== undefined && bare(address) === proxy;
  }

  confirm(publicUrl: string, proxy: string | null): void {
    this.#save({ publicUrl, ...(proxy ? { proxy } : {}) });
  }
  ignore(url: string): void {
    this.#save({ ...this.#state, ignored: url });
  }
  forget(): void {
    rmSync(this.#file, { force: true });
    this.#saved = {};
  }
}
