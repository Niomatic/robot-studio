/**
 * How the elastic band a person holds the robot by is drawn (brief 198), pure: thinner as it
 * stretches, sagging while it is slack, and its colour going from cool to hot as it pulls
 * harder — a band that holds the robot's weight is amber, one that pulls with several robots'
 * weight red.
 */

/** Its thickness unstretched and the thinnest it gets, mm. */
const THICK = 2.6;
const THIN = 0.9;
/** At this length it is as thick as it gets, mm. */
const SHORT = 60;

/** The band's radius at `length` mm: it keeps its volume, so it thins as it stretches. */
export const bandRadius = (length: number): number => Math.min(THICK, Math.max(THIN, THICK * Math.sqrt(SHORT / Math.max(length, SHORT))));

/** How far its middle sags below the straight line, mm: a slack band hangs, a band that holds the robot does not. */
export const bandSag = (length: number, tension: number): number => length * 0.22 * Math.max(0, 1 - tension);

/** How hard it pulls, in robot weights. */
export const tensionOf = (force: number, weight: number): number => (weight > 0 ? force / weight : 0);

/** Colour stops by tension: slack, holding the robot's weight, pulling hard. */
const STOPS: [number, [number, number, number]][] = [
  [0, [0.36, 0.72, 0.96]],
  [1, [0.95, 0.66, 0.23]],
  [2.5, [0.95, 0.33, 0.35]],
];

/** The band's colour at `tension`, as r, g, b 0 … 1. */
export function bandColor(tension: number): [number, number, number] {
  const t = Math.max(0, tension);
  const i = STOPS.findIndex(([at]) => at > t);
  if (i === -1) return STOPS[STOPS.length - 1][1];
  if (i === 0) return STOPS[0][1];
  const [[a, ca], [b, cb]] = [STOPS[i - 1], STOPS[i]];
  const k = (t - a) / (b - a);
  return [0, 1, 2].map((c) => ca[c] + (cb[c] - ca[c]) * k) as [number, number, number];
}

/** The pull as a person reads it: newtons, and against the robot's weight. */
export function pullWords(force: number, weight: number): { force: string; share: string } {
  const share = tensionOf(force, weight);
  return { force: `${force < 10 ? force.toFixed(1) : Math.round(force)} N`, share: share < 0.05 ? 'slack' : `${share < 1 ? Math.round(share * 100) + ' % of' : share.toFixed(1) + '×'} its weight` };
}
