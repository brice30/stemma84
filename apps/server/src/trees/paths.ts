/** Adresses et dossiers des arbres (voir trees/host.ts). */

/** Identifiant du premier arbre : le dossier de données lui-même, à la racine du site. */
export const MAIN_TREE = "principal";
/** Dossier des autres arbres, dans celui des données et dans celui des sauvegardes. */
export const TREES_FOLDER = "arbres";
/** Arbres supprimés : gardés ici jusqu'à leur suppression définitive. */
export const REMOVED_FOLDER = "arbres-supprimes";

/** « /arbres/cousins » en tête d'une adresse. */
export const TREE_PATH = /^\/arbres\/([a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?)(?=[/?#]|$)/;
export const validTreeId = (id: string): boolean => TREE_PATH.exec(`/arbres/${id}`)?.[0] === `/arbres/${id}`;

/**
 * À quel arbre va une adresse, et ce qu'elle devient pour lui :
 * « /arbres/cousins/api/persons » → { id: "cousins", url: "/api/persons" }.
 * La découverte OAuth met le chemin à la fin (RFC 8414 et 9728) :
 * « /.well-known/oauth-authorization-server/arbres/cousins ». Null : le premier arbre.
 */
export function routeToTree(url: string): { id: string; url: string } | null {
  const wellKnown = /^(\/\.well-known\/[a-z-]+)(\/arbres\/.*)$/.exec(url);
  const path = wellKnown ? wellKnown[2]! : url;
  const match = TREE_PATH.exec(path);
  if (!match) return null;
  const rest = path.slice(match[0].length);
  if (wellKnown) return { id: match[1]!, url: wellKnown[1]! + rest };
  return { id: match[1]!, url: rest.startsWith("/") ? rest : `/${rest}` };
}

/** « Famille de Zoé » → « famille-de-zoe » (l'adresse ne change plus ensuite, même si le nom change). */
export function slugOf(name: string): string {
  const slug = name
    .replace(/œ/gi, "oe")
    .replace(/æ/gi, "ae")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, 32)
    .replace(/-+$/, "");
  return slug || "arbre";
}
