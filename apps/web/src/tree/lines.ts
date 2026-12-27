/** Traits des arbres : à quelle union chacun appartient, et le départ commun des jumeaux. */
export interface TreeLine {
  d: string;
  /** Union que le trait dessine (trait double si les conjoints sont apparentés) ; absent pour un trait vers les enfants. */
  union?: string;
}

/**
 * Des enfants sous leur barre : pour chacun, le point de la barre d'où part son
 * trait. Les enfants d'une même naissance partent du même point, puis d'une petite
 * barre à eux, au milieu entre `bar` et `low`.
 */
export function childDrops(children: { id: string; x: number }[], bar: number, low: (id: string) => number, twins: ReadonlyMap<string, string>): { starts: number[]; paths: string[] } {
  const groups = new Map<string, { id: string; x: number }[]>();
  for (const c of children) {
    const key = twins.has(c.id) ? `t${twins.get(c.id)}` : c.id;
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  const starts: number[] = [];
  const paths: string[] = [];
  for (const group of groups.values()) {
    if (group.length === 1) {
      const c = group[0]!;
      starts.push(c.x);
      paths.push(`M${c.x} ${bar}V${low(c.id)}`);
      continue;
    }
    const xs = group.map((c) => c.x);
    const [lo, hi] = [Math.min(...xs), Math.max(...xs)];
    const mid = (lo + hi) / 2;
    const own = bar + (Math.min(...group.map((c) => low(c.id))) - bar) / 2;
    starts.push(mid);
    paths.push(`M${mid} ${bar}V${own}`, `M${lo} ${own}H${hi}`, ...group.map((c) => `M${c.x} ${own}V${low(c.id)}`));
  }
  return { starts, paths };
}
