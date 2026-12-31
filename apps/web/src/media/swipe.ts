/** Un glissement du doigt sur une page : que faut-il en faire quand il s'arrête ? */

/** Part de la largeur à dépasser pour changer de page en glissant lentement. */
const SHARE = 0.25;
/** Un geste vif suffit, même court (pixels, et pixels par milliseconde). */
const FLICK = { distance: 30, speed: 0.4 };

/** La page à montrer après un glissement de `dx` pixels en `ms` : 1 la suivante, -1 la précédente, 0 la même. */
export function swipeStep(dx: number, ms: number, width: number, can: { previous: boolean; next: boolean }): -1 | 0 | 1 {
  const far = Math.abs(dx) > width * SHARE;
  const quick = Math.abs(dx) > FLICK.distance && Math.abs(dx) / Math.max(1, ms) > FLICK.speed;
  if (!far && !quick) return 0;
  if (dx < 0) return can.next ? 1 : 0;
  return can.previous ? -1 : 0;
}

/** L'image suit le doigt ; elle résiste quand il n'y a pas de page de ce côté. */
export const swipeOffset = (dx: number, can: { previous: boolean; next: boolean }): number => ((dx < 0 ? can.next : can.previous) ? dx : dx * 0.25);
