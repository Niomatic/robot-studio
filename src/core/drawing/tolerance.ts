import { isFiniteVec3 } from '../math';
import type { FeatureTolerance, Manufacturing, ToleranceClass } from '../types';
import { parseThread } from './thread';

/**
 * Tolerances as data: the general classes of ISO 2768-1 and the limits of an ISO 286 tolerance
 * class ("H7", "g6"), worked out by the standard's own rules from its tables. Sizes in mm,
 * the tables in micrometres. What the standard gives no value for is refused, never guessed.
 */

export const TOLERANCE_CLASSES: ToleranceClass[] = ['f', 'm', 'c', 'v'];

export const TOLERANCE_CLASS_LABEL: Record<ToleranceClass, string> = { f: 'fine', m: 'medium', c: 'coarse', v: 'very coarse' };

/** Upper and lower deviation from the nominal size, mm. */
export interface Limits {
  upper: number;
  lower: number;
}

// ───────────── ISO 2768-1: general tolerances ─────────────

/** ISO 2768-1 table 1 — linear sizes over 0.5 up to 3, 6, 30, 120, 400, 1000, 2000, 4000 mm: ± mm. */
const LINEAR_UP_TO = [3, 6, 30, 120, 400, 1000, 2000, 4000];
const LINEAR: Record<ToleranceClass, (number | null)[]> = {
  f: [0.05, 0.05, 0.1, 0.15, 0.2, 0.3, 0.5, null],
  m: [0.1, 0.1, 0.2, 0.3, 0.5, 0.8, 1.2, 2],
  c: [0.2, 0.3, 0.5, 0.8, 1.2, 2, 3, 4],
  v: [null, 0.5, 1, 1.5, 2.5, 4, 6, 8],
};

/** The ± a general class allows on a linear size; null where the standard has no value (under 0.5 mm, over 4 m, v under 3 mm, f over 2 m). */
export function generalTolerance(cls: ToleranceClass, size_mm: number): number | null {
  const size = Math.abs(size_mm);
  if (size < 0.5) return null;
  const i = LINEAR_UP_TO.findIndex((limit) => size <= limit);
  return i < 0 ? null : LINEAR[cls][i];
}

// ───────────── ISO 286-1: tolerance classes ─────────────

/** Nominal sizes up to and including 3, 6, 10 … 500 mm. */
const SIZE_UP_TO = [3, 6, 10, 18, 30, 50, 80, 120, 180, 250, 315, 400, 500];

/** Standard tolerance grades IT4 … IT13, µm. IT4 is here only as the step below IT5 (Δ of a hole K5 … P5). */
const IT: Record<number, number[]> = {
  4: [3, 4, 4, 5, 6, 7, 8, 10, 12, 14, 16, 18, 20],
  5: [4, 5, 6, 8, 9, 11, 13, 15, 18, 20, 23, 25, 27],
  6: [6, 8, 9, 11, 13, 16, 19, 22, 25, 29, 32, 36, 40],
  7: [10, 12, 15, 18, 21, 25, 30, 35, 40, 46, 52, 57, 63],
  8: [14, 18, 22, 27, 33, 39, 46, 54, 63, 72, 81, 89, 97],
  9: [25, 30, 36, 43, 52, 62, 74, 87, 100, 115, 130, 140, 155],
  10: [40, 48, 58, 70, 84, 100, 120, 140, 160, 185, 210, 230, 250],
  11: [60, 75, 90, 110, 130, 160, 190, 220, 250, 290, 320, 360, 400],
  12: [100, 120, 150, 180, 210, 250, 300, 350, 400, 460, 520, 570, 630],
  13: [140, 180, 220, 270, 330, 390, 460, 540, 630, 720, 810, 890, 970],
};

/** Shafts d … h: the upper deviation (es), µm. A hole D … H has the same number as its lower deviation, positive. */
const CLEARANCE: Record<string, number[]> = {
  d: [-20, -30, -40, -50, -65, -80, -100, -120, -145, -170, -190, -210, -230],
  e: [-14, -20, -25, -32, -40, -50, -60, -72, -85, -100, -110, -125, -135],
  f: [-6, -10, -13, -16, -20, -25, -30, -36, -43, -50, -56, -62, -68],
  g: [-2, -4, -5, -6, -7, -9, -10, -12, -14, -15, -17, -18, -20],
  h: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
};

/** Shafts k … p: the lower deviation (ei), µm. k as it stands for IT4 … IT7. */
const INTERFERENCE: Record<string, number[]> = {
  k: [0, 1, 1, 1, 2, 2, 2, 3, 3, 4, 4, 4, 5],
  m: [2, 4, 6, 7, 8, 9, 11, 13, 15, 17, 20, 21, 23],
  n: [4, 8, 10, 12, 15, 17, 20, 23, 27, 31, 34, 37, 40],
  p: [6, 12, 15, 18, 22, 26, 32, 37, 43, 50, 56, 62, 68],
};

const LETTERS = [...Object.keys(CLEARANCE), 'js', ...Object.keys(INTERFERENCE)];

/** The classes this studio can work out, for messages and tool descriptions. */
export const FIT_HELP = `a letter (${LETTERS.map((l) => l.toUpperCase()).join(', ')} for a hole; ${LETTERS.join(', ')} for a shaft) and a grade 5–13, e.g. "H7", "g6"`;

interface FitClass {
  letter: string;
  grade: number;
  kind: 'hole' | 'shaft';
}

function parseFit(cls: string): FitClass {
  const m = /^([A-Za-z]{1,2})(\d{1,2})$/.exec(cls.trim());
  const letters = m?.[1] ?? '';
  const kind = letters === letters.toUpperCase() ? 'hole' : 'shaft';
  const letter = letters.toLowerCase();
  const grade = Number(m?.[2]);
  // A mixed-case letter pair ("Js") is neither a hole class nor a shaft class.
  if (!m || (letters !== letters.toUpperCase() && letters !== letter) || !LETTERS.includes(letter) || !(grade >= 5 && grade <= 13)) throw new Error(`"${cls}" is not a tolerance class this studio knows: use ${FIT_HELP}.`);
  // k follows this table only for IT4–IT7; the hole rule (below) holds for K, M, N up to IT8 and for P up to IT7 or as it stands above.
  if (letter === 'k' && grade > (kind === 'hole' ? 8 : 7)) throw new Error(`"${cls}": ${kind === 'hole' ? 'K is tabulated here up to K8' : 'k is tabulated here for k5 … k7'}.`);
  if (kind === 'hole' && letter === 'm' && grade > 8) throw new Error(`"${cls}": M is tabulated here up to M8.`);
  return { letter, grade, kind };
}

/** Whether a tolerance class is written for a hole (capital letters) or a shaft (small letters). */
export const fitKind = (cls: string): 'hole' | 'shaft' => parseFit(cls).kind;

/** The limit deviations of an ISO 286 tolerance class at a nominal size, in mm. */
export function fitLimits(cls: string, size_mm: number): Limits {
  const { letter, grade, kind } = parseFit(cls);
  if (!(size_mm > 0) || size_mm > 500) throw new Error(`ISO 286 limits are tabulated here for sizes up to 500 mm; ${size_mm} mm is outside.`);
  if (kind === 'hole' && letter === 'n' && grade > 8 && size_mm <= 1) throw new Error(`"${cls}": the standard does not use N above N8 for sizes up to 1 mm.`);
  const i = SIZE_UP_TO.findIndex((limit) => size_mm <= limit);
  const it = IT[grade][i];
  let upper: number;
  let lower: number;
  if (letter === 'js') [upper, lower] = [it / 2, -it / 2];
  else if (kind === 'shaft') {
    if (letter in CLEARANCE) [upper, lower] = [CLEARANCE[letter][i], CLEARANCE[letter][i] - it];
    else [upper, lower] = [INTERFERENCE[letter][i] + it, INTERFERENCE[letter][i]];
  } else if (letter in CLEARANCE) [upper, lower] = [-CLEARANCE[letter][i] + it, -CLEARANCE[letter][i]];
  else {
    // Holes K … P mirror the shaft of the same letter: ES = −ei + Δ, with Δ = ITn − IT(n−1) for K, M, N up to IT8
    // and P up to IT7, and no Δ up to 3 mm. Above those grades N has ES = 0 (over 3 mm) and P has ES = −ei.
    const ruled = grade <= (letter === 'p' ? 7 : 8);
    const delta = ruled && i > 0 ? it - IT[grade - 1][i] : 0;
    upper = letter === 'n' && !ruled && i > 0 ? 0 : -INTERFERENCE[letter][i] + delta;
    // The standard's one exception among these: M6 over 250 up to 315 mm is −9, not −11.
    if (letter === 'm' && grade === 6 && i === 10) upper = -9;
    lower = upper - it;
  }
  return { upper: upper / 1000 || 0, lower: lower / 1000 || 0 };
}

const signed = (n: number): string => (n > 0 ? `+${trim(n)}` : n < 0 ? `−${trim(-n)}` : '0');
const trim = (n: number): string => String(Math.round(n * 1e4) / 1e4);

/** Limit deviations as they are written beside a size: "±0.1", "+0.015 / 0". */
export const formatLimits = (l: Limits): string => (l.upper === -l.lower ? `±${trim(l.upper)}` : `${signed(l.upper)} / ${signed(l.lower)}`);

/** The limits a feature tolerance asks for at its diameter: its own numbers, or those of its ISO 286 class. */
export const featureLimits = (t: FeatureTolerance): Limits | null => (t.limits ? { upper: t.limits[0], lower: t.limits[1] } : t.fit ? fitLimits(t.fit, t.diameter) : null);

// ───────────── validation ─────────────

const positive = (v: unknown, what: string): number => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) throw new Error(`${what} must be a number greater than 0.`);
  return v;
};

function normalizeFeature(raw: any, i: number): FeatureTolerance {
  const at = `tolerances[${i}]`;
  if (!raw || typeof raw !== 'object') throw new Error(`${at} must be an object.`);
  if (raw.feature !== 'hole' && raw.feature !== 'shaft') throw new Error(`${at}.feature must be "hole" or "shaft".`);
  const out: FeatureTolerance = { feature: raw.feature, diameter: positive(raw.diameter, `${at}.diameter`) };
  if (raw.near !== undefined) {
    if (!isFiniteVec3(raw.near)) throw new Error(`${at}.near must be [x, y, z], a point on the axis in the part's own frame.`);
    out.near = raw.near;
  }
  if (raw.fit !== undefined && raw.limits !== undefined) throw new Error(`${at}: give a fit or limits, not both.`);
  if (raw.fit !== undefined) {
    const fit = String(raw.fit).trim();
    if (fitKind(fit) !== out.feature) throw new Error(`${at}: "${fit}" is a ${fitKind(fit)} class and this feature is a ${out.feature} — holes take capital letters (H7), shafts small ones (h6).`);
    fitLimits(fit, out.diameter);
    out.fit = fit;
  }
  if (raw.limits !== undefined) {
    const [upper, lower] = Array.isArray(raw.limits) ? raw.limits : [];
    if (![upper, lower].every((n) => typeof n === 'number' && Number.isFinite(n)) || raw.limits.length !== 2 || upper < lower) throw new Error(`${at}.limits must be [upper, lower] deviations in mm, upper ≥ lower.`);
    out.limits = [upper, lower];
  }
  if (raw.ra_um !== undefined) out.ra_um = positive(raw.ra_um, `${at}.ra_um`);
  if (raw.note !== undefined && String(raw.note).trim()) out.note = String(raw.note).trim().slice(0, 200);
  if (raw.thread !== undefined && raw.thread !== null) {
    const thread = parseThread(String(raw.thread));
    if (out.fit) throw new Error(`${at}: a threaded ${out.feature} takes no fit — its thread says how exact it is.`);
    // A screw is modelled at its nominal diameter too: in a hole of that size it fits without a clash, and the drawing gives the tap drill.
    if (Math.abs(thread.nominal - out.diameter) > 1e-6) throw new Error(`${at}: a threaded feature is modelled at the thread's nominal diameter — ${thread.name} is Ø${thread.nominal}, and this ${out.feature} is Ø${out.diameter}.`);
    out.thread = thread.name;
    if (raw.thread_depth !== undefined && raw.thread_depth !== null) out.thread_depth = positive(raw.thread_depth, `${at}.thread_depth`);
  } else if (raw.thread_depth !== undefined && raw.thread_depth !== null) throw new Error(`${at}.thread_depth needs a thread.`);
  if (!out.fit && !out.limits && out.ra_um === undefined && !out.note && !out.thread) throw new Error(`${at} says nothing: give a fit, limits, a thread, ra_um or a note.`);
  return out;
}

/** The tolerance fields of untrusted manufacturing data (MCP input, project files), validated; absent fields stay absent. */
export function normalizeTolerances(raw: any): Pick<Manufacturing, 'tolerance' | 'ra_um' | 'finish' | 'revision' | 'tolerances'> {
  const out: Pick<Manufacturing, 'tolerance' | 'ra_um' | 'finish' | 'revision' | 'tolerances'> = {};
  if (raw?.tolerance !== undefined) {
    if (!TOLERANCE_CLASSES.includes(raw.tolerance)) throw new Error(`manufacturing.tolerance must be an ISO 2768-1 class: ${TOLERANCE_CLASSES.map((c) => `${c} (${TOLERANCE_CLASS_LABEL[c]})`).join(', ')}.`);
    out.tolerance = raw.tolerance;
  }
  if (raw?.ra_um !== undefined) out.ra_um = positive(raw.ra_um, 'manufacturing.ra_um');
  if (raw?.finish !== undefined && String(raw.finish).trim()) out.finish = String(raw.finish).trim().slice(0, 120);
  if (raw?.revision !== undefined && String(raw.revision).trim()) out.revision = String(raw.revision).trim().slice(0, 12);
  if (raw?.tolerances !== undefined) {
    if (!Array.isArray(raw.tolerances) || raw.tolerances.length > 200) throw new Error('manufacturing.tolerances must be a list of at most 200 feature tolerances.');
    if (raw.tolerances.length) out.tolerances = raw.tolerances.map(normalizeFeature);
  }
  return out;
}
