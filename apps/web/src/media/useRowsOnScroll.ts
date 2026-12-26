/**
 * Grille de vignettes affichée quatre rangées à la fois : les quatre suivantes
 * viennent quand on arrive au bout de celles déjà affichées.
 */
import { useEffect, useLayoutEffect, useState } from "react";

const ROWS = 4;

/**
 * `grid` se pose sur la grille CSS, `end` sur son dernier élément (dans la grille :
 * si elle défile dans son propre cadre, un élément posé après serait toujours visible,
 * et toute la liste se chargerait d'un coup).
 */
export function useRowsOnScroll(total: number) {
  const [grid, setGrid] = useState<HTMLElement | null>(null);
  const [end, setEnd] = useState<HTMLElement | null>(null);
  const [columns, setColumns] = useState(1);
  const [rows, setRows] = useState(ROWS);
  const limit = rows * columns;

  // Le nombre de colonnes dépend de la largeur de l'écran.
  useLayoutEffect(() => {
    if (!grid) return;
    const measure = () => setColumns(Math.max(1, getComputedStyle(grid).gridTemplateColumns.split(" ").length));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(grid);
    return () => observer.disconnect();
  }, [grid]);

  // En bas de page, le navigateur recale le défilement sur ce qui suit la liste : la fin
  // resterait à l'écran après chaque ajout et tout se chargerait à la file. On l'en empêche.
  useLayoutEffect(() => {
    if (!grid) return;
    const page = document.documentElement;
    const before = page.style.overflowAnchor;
    page.style.overflowAnchor = "none";
    grid.style.overflowAnchor = "none";
    return () => void (page.style.overflowAnchor = before);
  }, [grid]);

  const more = () => setRows((r) => r + ROWS);
  useEffect(() => {
    if (!end) return;
    const observer = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setRows((r) => r + ROWS));
    observer.observe(end);
    // Recréé après chaque ajout : sur un très grand écran, si la fin est encore visible, la suite vient aussitôt.
    return () => observer.disconnect();
  }, [end, limit]);

  return { grid: setGrid, end: setEnd, limit, step: Math.min(ROWS * columns, Math.max(0, total - limit)), more, reset: () => setRows(ROWS) };
}
