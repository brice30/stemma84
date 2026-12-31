/**
 * Garder la vue de l'arbre quand il est redessiné (après une modification) :
 * même zoom, et la personne la plus proche du milieu de l'écran ne bouge pas,
 * même si le nouveau dessin a décalé ses voisins.
 */
export interface View {
  x: number;
  y: number;
  s: number;
}
/** Milieu d'une case dans le dessin. */
export interface Spot {
  id: string;
  x: number;
  y: number;
}

/** Une personne peut figurer plusieurs fois : on suit chacune de ses places, dans l'ordre. */
function numbered(spots: Spot[]): Map<string, Spot> {
  const seen = new Map<string, number>();
  const out = new Map<string, Spot>();
  for (const spot of spots) {
    const n = seen.get(spot.id) ?? 0;
    seen.set(spot.id, n + 1);
    out.set(`${spot.id}#${n}`, spot);
  }
  return out;
}

export function keepView(view: View, before: Spot[], after: Spot[], size: { w: number; h: number }): View {
  const next = numbered(after);
  const cx = (size.w / 2 - view.x) / view.s;
  const cy = (size.h / 2 - view.y) / view.s;
  let best = Infinity;
  let shift = { x: 0, y: 0 };
  for (const [key, spot] of numbered(before)) {
    const moved = next.get(key);
    const distance = Math.hypot(spot.x - cx, spot.y - cy);
    if (!moved || distance >= best) continue;
    best = distance;
    shift = { x: moved.x - spot.x, y: moved.y - spot.y };
  }
  return { s: view.s, x: view.x - shift.x * view.s, y: view.y - shift.y * view.s };
}

/** Échelle à laquelle les noms se lisent encore. */
export const READABLE = 0.5;
const MARGIN = 12;

/**
 * La personne centrale au milieu de l'écran, et si possible tout l'arbre autour d'elle.
 * On ne rapetisse pas sous une taille lisible pour cela, sauf si l'arbre entier l'exige
 * de toute façon ; `min` borne ce cas.
 */
export function centreOn(layout: { width: number; height: number; focus: { x: number; y: number } }, size: { w: number; h: number }, min: number): View {
  const { width, height, focus } = layout;
  const [w, h] = [size.w - 2 * MARGIN, size.h - 2 * MARGIN];
  const fit = Math.min(w / width, h / height);
  const around = Math.min(w / 2 / Math.max(focus.x, width - focus.x), h / 2 / Math.max(focus.y, height - focus.y));
  const s = Math.min(1, Math.max(around, Math.min(fit, READABLE), min));
  return { s, x: size.w / 2 - focus.x * s, y: size.h / 2 - focus.y * s };
}
