/**
 * Choix de l'arbre, dans la barre du haut. Rien n'apparaît tant qu'il n'y en a
 * qu'un : ajouter un arbre se fait dans Réglages → Arbres.
 */
import { useEffect, useState } from "react";
import { errorText, t } from "../i18n.ts";
import { openTree, readTrees, treeName, type TreeList } from "./trees.ts";

const MANAGE = "+";

export function TreeSwitcher({ onManage }: { onManage: () => void }) {
  const [list, setList] = useState<TreeList | null>(null);
  useEffect(() => {
    // Sans la liste, l'arbre ouvert marche quand même.
    const load = () => void readTrees().then(setList, () => undefined);
    load();
    addEventListener("stemma84:trees", load);
    return () => removeEventListener("stemma84:trees", load);
  }, []);
  const current = list?.trees.find((tree) => tree.id === list.current);
  const several = (list?.trees.length ?? 0) > 1;
  useEffect(() => {
    if (current) document.title = several || current.name ? `${treeName(current)} – Stemma84` : "Stemma84";
  }, [current, several]);
  if (!list || !current || !several) return null;
  const choose = (id: string) => {
    if (id === MANAGE) return onManage();
    const tree = list.trees.find((x) => x.id === id);
    if (tree) openTree(tree).catch((e) => alert(errorText(e)));
  };
  return (
    <select className="tree-switcher" value={list.current} onChange={(e) => choose(e.target.value)} aria-label={t("trees.switch")} title={t("trees.switch")}>
      {list.trees.map((tree) => (
        <option key={tree.id} value={tree.id} disabled={tree.broken}>
          {treeName(tree)}
        </option>
      ))}
      {list.canManage && <option value={MANAGE}>{t("trees.manage")}</option>}
    </select>
  );
}
