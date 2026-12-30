/**
 * Agrandir et déplacer l'image d'un acte, à la souris ou à deux doigts.
 * `x` et `y` : décalage de l'image par rapport au centre du cadre, en pixels ;
 * `scale` : 1 quand l'image entière tient dans le cadre.
 */
export interface ZoomView {
  scale: number;
  x: number;
  y: number;
}
export interface Point {
  x: number;
  y: number;
}
export const WHOLE: ZoomView = { scale: 1, x: 0, y: 0 };
export const MAX_SCALE = 12;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Le point `at` (depuis le centre du cadre) reste sous le doigt ou le curseur. */
export function zoomAt(view: ZoomView, factor: number, at: Point = { x: 0, y: 0 }): ZoomView {
  const scale = clamp(view.scale * factor, 1, MAX_SCALE);
  if (scale === 1) return WHOLE;
  const k = scale / view.scale;
  return { scale, x: at.x - (at.x - view.x) * k, y: at.y - (at.y - view.y) * k };
}

const middle = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Deux doigts passés de `from` à `to` : écarter agrandit, glisser déplace. */
export function pinch(view: ZoomView, from: [Point, Point], to: [Point, Point]): ZoomView {
  const [before, after] = [middle(...from), middle(...to)];
  const zoomed = zoomAt(view, distance(...to) / Math.max(1, distance(...from)), before);
  return zoomed.scale === 1 ? WHOLE : { ...zoomed, x: zoomed.x + after.x - before.x, y: zoomed.y + after.y - before.y };
}

/** L'image ne sort jamais du cadre : il en reste toujours une partie à l'écran. */
export function keepInside(view: ZoomView, frame: { width: number; height: number }): ZoomView {
  const [mx, my] = [(frame.width * view.scale) / 2, (frame.height * view.scale) / 2];
  return { ...view, x: clamp(view.x, -mx, mx), y: clamp(view.y, -my, my) };
}

/** Zoom maximal de la visionneuse, en part de la taille réelle de l'image. */
export const MAX_ZOOM = 4;

/**
 * Visionneuse : le zoom suivant, en part de la taille réelle de l'image, sans palier.
 * `fit` : l'échelle où l'image entière tient à l'écran ; null : on y est revenu.
 */
export function nextZoom(current: number | null, factor: number, fit: number): number | null {
  const next = Math.min((current ?? fit) * factor, Math.max(MAX_ZOOM, fit));
  return next <= fit * 1.001 ? null : next;
}
