/**
 * Télécharge l'image d'un acte à l'adresse qu'une proposition de l'IA donne,
 * une fois acceptée (opération fetch_media, routes/media-import.ts).
 *
 * L'adresse vient de l'extérieur : le serveur ne doit pas servir à lire le
 * réseau de la maison. Seules les adresses publiques sont permises, contrôlées
 * au moment même de la connexion (après la résolution du nom) et à chaque
 * redirection. Aucun identifiant ni cookie n'est envoyé.
 *
 * Un site qui refuse (visionneuse, conditions à accepter, contrôle anti-robot)
 * n'est pas contourné : l'utilisateur télécharge alors l'image lui-même.
 */
import { lookup as dnsLookup } from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP } from "node:net";
import path from "node:path";
import { Invalid } from "../routes/edit.ts";

const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 60_000;

/** Adresses IPv4 qui ne mènent pas à un site public. */
const RESERVED = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3],
] as const)
  RESERVED.addSubnet(net, bits);
/** En IPv6, seul 2000::/3 est public ; moins les tunnels qui cachent une adresse IPv4. */
const GLOBAL6 = new BlockList();
GLOBAL6.addSubnet("2000::", 3, "ipv6");
const TUNNEL6 = new BlockList();
TUNNEL6.addSubnet("2001::", 23, "ipv6");
TUNNEL6.addSubnet("2001:db8::", 32, "ipv6");
TUNNEL6.addSubnet("2002::", 16, "ipv6");

export function isPublicAddress(address: string): boolean {
  const kind = isIP(address);
  if (kind === 4) return !RESERVED.check(address);
  return kind === 6 && GLOBAL6.check(address, "ipv6") && !TUNNEL6.check(address, "ipv6");
}

let privateAllowed = false;
/** Pour les tests seulement : leur faux site est sur cette machine. */
export function allowPrivateAddresses(value: boolean) {
  privateAllowed = value;
}

/** L'adresse, si c'est un lien web utilisable ; sinon une erreur. */
export function imageUrl(value: unknown): URL {
  if (typeof value !== "string" || value.length > 2000) throw new Invalid("fetch_bad_url");
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Invalid("fetch_bad_url");
  }
  if (!/^https?:$/.test(url.protocol) || url.username || url.password) throw new Invalid("fetch_bad_url");
  if (!privateAllowed && isIP(url.hostname.replace(/^\[|\]$/g, "")) && !isPublicAddress(url.hostname.replace(/^\[|\]$/g, ""))) throw new Invalid("fetch_bad_url");
  return url;
}

/** Résolution du nom qui ne rend que des adresses publiques : la connexion se fait sur celles-ci. */
const publicLookup: typeof dnsLookup = ((host: string, options: object, done: (e: Error | null, a?: unknown, family?: number) => void) => {
  dnsLookup(host, { ...options, all: true }, (error, found) => {
    if (error) return done(error);
    const kept = privateAllowed ? found : found.filter((a) => isPublicAddress(a.address));
    if (kept.length === 0) return done(new Invalid("fetch_bad_url"));
    return (options as { all?: boolean }).all ? done(null, kept) : done(null, kept[0]!.address, kept[0]!.family);
  });
}) as unknown as typeof dnsLookup;

function get(url: URL, maxBytes: number, signal: AbortSignal): Promise<{ redirect: string } | { data: Buffer; fileName: string | null }> {
  return new Promise((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http;
    const request = client.get(url, { lookup: publicLookup, signal, headers: { "User-Agent": "Stemma84 (logiciel libre de genealogie)", Accept: "image/*,application/pdf" } }, (response) => {
      const status = response.statusCode ?? 0;
      const stop = (code: string) => {
        response.destroy();
        reject(new Invalid(code));
      };
      if (status >= 300 && status < 400 && response.headers.location) {
        response.destroy();
        return resolve({ redirect: response.headers.location });
      }
      if (status === 404 || status === 410) return stop("fetch_not_found");
      if (status >= 400 && status < 500) return stop("fetch_refused");
      if (status !== 200) return stop("fetch_failed");
      // Une page web au lieu de l'image : visionneuse, conditions à accepter, connexion demandée.
      if (/^text\/|xhtml/i.test(response.headers["content-type"] ?? "")) return stop("fetch_not_image");
      if (Number(response.headers["content-length"] ?? 0) > maxBytes) return stop("too_large");
      const parts: Buffer[] = [];
      let size = 0;
      response.on("data", (part: Buffer) => {
        size += part.length;
        if (size > maxBytes) return stop("too_large");
        parts.push(part);
      });
      response.on("error", reject);
      response.on("end", () => resolve({ data: Buffer.concat(parts), fileName: /filename="?([^";]+)"?/i.exec(response.headers["content-disposition"] ?? "")?.[1] ?? null }));
    });
    request.on("error", reject);
  });
}

/** Nom du fichier : celui que donne le site, sinon la fin de l'adresse ; sans caractère gênant. */
function nameOf(url: URL, given: string | null, ext: string): string {
  let last = given ?? url.pathname.split("/").at(-1) ?? "";
  try {
    last = decodeURIComponent(last);
  } catch {
    // Adresse mal codée : le nom reste tel quel.
  }
  const base = path.parse(last.split(/[\\/]/).at(-1)!).name.replace(/[^\p{L}\p{N}_. -]+/gu, "_").replace(/^[. ]+/, "").slice(0, 100);
  // « native.jpg », « default.jpg » : les adresses IIIF finissent toutes ainsi, cela ne dit rien.
  return `${!base || /^(native|default|image|download)$/i.test(base) ? url.hostname : base}.${ext}`;
}

/** Télécharge un document ; `typeOf` reconnaît son format d'après son contenu, jamais d'après ce que dit le site. */
export async function downloadImage(value: unknown, maxBytes: number, typeOf: (data: Buffer) => { ext: string } | null): Promise<{ data: Buffer; fileName: string }> {
  let url = imageUrl(value);
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  try {
    for (let i = 0; i <= MAX_REDIRECTS; i++) {
      const answer = await get(url, maxBytes, signal);
      if ("redirect" in answer) {
        url = imageUrl(new URL(answer.redirect, url).href);
        continue;
      }
      const type = typeOf(answer.data);
      if (!type) throw new Invalid("fetch_not_image");
      return { data: answer.data, fileName: nameOf(url, answer.fileName, type.ext.replace(/^\./, "")) };
    }
  } catch (e) {
    if (e instanceof Invalid) throw e;
  }
  throw new Invalid("fetch_failed");
}
