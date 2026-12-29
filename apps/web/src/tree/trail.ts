/**
 * Parcours dans l'arbre : les personnes mises au centre l'une après l'autre,
 * pour revenir à la précédente sans quitter l'arbre. Les flèches de la barre du
 * haut, elles, passent d'un écran à l'autre.
 */

/** Une étape : la personne au centre et l'union alors choisie dans la liste. */
export interface Stop {
  id: string;
  union: number;
}

export interface Trail {
  stops: Stop[];
  /** Étape affichée ; sans étape, l'arbre est encore sur sa personne de départ. */
  at: number;
}

export const NO_TRAIL: Trail = { stops: [], at: 0 };
const MAX_STOPS = 100;

export const currentStop = (trail: Trail): Stop | undefined => trail.stops[trail.at];
export const canMove = (trail: Trail, step: -1 | 1) => trail.stops[trail.at + step] !== undefined;

/** Va vers une personne depuis l'étape `from` ; ce qui suivait dans le parcours est oublié. */
export function visit(trail: Trail, from: Stop | null, id: string): Trail {
  if (from?.id === id) return trail;
  const before = trail.stops.slice(0, trail.at);
  const stops = [...before, ...(from ? [from] : []), { id, union: 0 }].slice(-MAX_STOPS);
  return { stops, at: stops.length - 1 };
}

/** Recule ou avance d'une étape, en retenant l'union choisie sur celle que l'on quitte. */
export function move(trail: Trail, step: -1 | 1, union = 0): Trail {
  if (!canMove(trail, step)) return trail;
  return { stops: trail.stops.map((s, i) => (i === trail.at ? { ...s, union } : s)), at: trail.at + step };
}

/** Retire une personne supprimée du parcours, sans laisser deux fois de suite la même étape. */
export function forget(trail: Trail, id: string): Trail {
  const stops: Stop[] = [];
  let at = 0;
  trail.stops.forEach((s, i) => {
    if (s.id !== id && stops.at(-1)?.id !== s.id) stops.push(s);
    if (i === trail.at) at = Math.max(0, stops.length - 1);
  });
  return { stops, at };
}

/** Parcours gardé avec l'écran dans l'historique du navigateur : on le retrouve en revenant d'une fiche. */
export function readTrail(state: unknown): Trail {
  const saved = (state as { treeTrail?: Trail } | null)?.treeTrail;
  return saved && Array.isArray(saved.stops) && saved.stops[saved.at] ? saved : NO_TRAIL;
}
