/** Les arbres du serveur, et le passage de l'un à l'autre (apps/server/src/routes/trees.ts). */
import { api } from "../api.ts";
import { t } from "../i18n.ts";

export interface TreeInfo {
  id: string;
  name: string | null;
  path: string;
  main: boolean;
  /** Même compte : on y entre sans se reconnecter. */
  direct: boolean;
  persons: number | null;
  backupAlert: "failed" | "stale" | null;
  broken: boolean;
}
export interface TreeList {
  current: string;
  canManage: boolean;
  trees: TreeInfo[];
  removed: { id: string; name: string; removedAt: string | null }[];
}

export const readTrees = () => api<TreeList>("GET", "/api/trees");
/** Le premier arbre n'a pas de nom tant qu'on ne lui en donne pas. */
export const treeName = (tree: { name: string | null }): string => tree.name ?? t("trees.mainName");

/** Ouvre un autre arbre dans cette fenêtre. */
export async function openTree(tree: Pick<TreeInfo, "id" | "path" | "direct">): Promise<void> {
  if (tree.direct) await api("POST", `/api/trees/${tree.id}/open`, {});
  // Les filtres des sources peuvent viser un dépôt qui n'existe que dans l'arbre quitté.
  sessionStorage.removeItem("stemma84.sourceFilters");
  location.assign(tree.path);
}
