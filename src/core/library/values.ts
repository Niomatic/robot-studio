/**
 * The values standard components come in (IEC 60063) and how a value is read and written:
 * "4k7", "4.7 kΩ", "100n", "2u2" (IEC 60062 puts the multiplier where the decimal point is).
 * Pure numbers in base units — ohm, farad, henry.
 */

export type SeriesName = 'E6' | 'E12' | 'E24' | 'E96';

/** Preferred values of one decade, IEC 60063. E96 follows its formula, rounded to three digits. */
export const E_SERIES: Record<SeriesName, readonly number[]> = {
  E6: [1, 1.5, 2.2, 3.3, 4.7, 6.8],
  E12: [1, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2],
  E24: [1, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2, 2.2, 2.4, 2.7, 3, 3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1],
  E96: Array.from({ length: 96 }, (_, i) => Math.round(100 * 10 ** (i / 96)) / 100),
};

/** Three significant digits: what a standard value has at most, and what keeps 4.7e-6 from being 4.699999e-6. */
export const tidy = (value: number): number => (value === 0 ? 0 : Number(value.toPrecision(3)));

const decade = (value: number) => Math.floor(Math.log10(value) + 1e-9);
const mantissa = (value: number) => tidy(value / 10 ** decade(value));

export function inSeries(value: number, series: readonly SeriesName[]): boolean {
  if (!(value > 0)) return false;
  const m = mantissa(value);
  return series.some((name) => E_SERIES[name].some((entry) => Math.abs(entry - m) < 1e-9));
}

/** The standard values nearest to `value`: the one below and the one above (one value when it is standard). */
export function nearestStandard(value: number, series: readonly SeriesName[]): number[] {
  if (!(value > 0)) return [];
  const steps = [...new Set(series.flatMap((name) => E_SERIES[name]))].sort((a, b) => a - b);
  const exponent = decade(value);
  const ladder = [-1, 0, 1].flatMap((shift) => steps.map((step) => tidy(step * 10 ** (exponent + shift))));
  const below = ladder.filter((entry) => entry <= value * (1 + 1e-9)).at(-1), above = ladder.find((entry) => entry >= value * (1 - 1e-9));
  return [...new Set([below, above].filter((entry): entry is number => entry !== undefined))];
}

const MULTIPLIERS: Record<string, number> = { p: 1e-12, n: 1e-9, u: 1e-6, 'µ': 1e-6, 'μ': 1e-6, m: 1e-3, r: 1, k: 1e3, K: 1e3, M: 1e6, meg: 1e6, g: 1e9, G: 1e9 };

/**
 * Reads a value as people and part numbers write it: "10k", "4k7", "4.7 kΩ", "100nF", "2u2", "0R", "1M", "1meg5".
 * `m` is milli and `M` is mega; a unit (Ω, ohm, R, F, H) may follow. Null when it is not a value.
 */
export function parseValue(text: string): number | null {
  const compact = text.trim().replace(/\s+/g, '').replace(/(ohms?|Ω|[FH])$/i, '');
  const match = /^(\d*)(?:[.,](\d+))?(meg|[pnuµμmrRkKMgG])?(\d*)$/.exec(compact);
  if (!match || !(match[1] || match[2] || match[4])) return null;
  const [, whole, fraction, letter, after] = match;
  if (fraction && after) return null;
  const digits = Number(`${whole || '0'}.${fraction ?? (after || '0')}`);
  const value = digits * (letter ? MULTIPLIERS[letter === 'R' ? 'r' : letter] : 1);
  return Number.isFinite(value) ? tidy(value) : null;
}

const SCALE: [number, string, string][] = [[1e9, 'G', 'g'], [1e6, 'M', 'meg'], [1e3, 'k', 'k'], [1, '', 'r'], [1e-3, 'm', 'm'], [1e-6, 'µ', 'u'], [1e-9, 'n', 'n'], [1e-12, 'p', 'p']];

function scaled(value: number, unit: string): { digits: string; prefix: string; letter: string } {
  if (value === 0) return { digits: '0', prefix: '', letter: 'r' };
  // Capacitors are never written in millifarads: 2200 µF, not 2.2 mF.
  const steps = unit === 'F' ? SCALE.filter(([factor]) => factor <= 1e-6) : SCALE;
  const [factor, prefix, letter] = steps.find(([f]) => value >= f * (1 - 1e-9)) ?? steps[steps.length - 1];
  return { digits: String(tidy(value / factor)), prefix, letter };
}

/** "4.7 kΩ", "100 nF", "10 µH". */
export function formatValue(value: number, unit: string): string {
  const { digits, prefix } = scaled(value, unit);
  return `${digits} ${prefix}${unit}`;
}

/** The value as a part number writes it, in lower case for ids: "4k7", "100n", "10r", "1meg5", "0r". */
export function valueCode(value: number, unit: string): string {
  const { digits, letter } = scaled(value, unit);
  const [whole, fraction] = digits.split('.');
  return fraction ? `${whole}${letter}${fraction}` : `${whole}${letter}`;
}
