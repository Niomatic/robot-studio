import screwTables from '../../library/mechanical/fasteners/screws.json';
import { FINE_TAP_DRILLS, parseThread } from './drawing/thread';
import type { HoleProfile } from './solid';

export const STANDARD_HOLE_KINDS = ['clearance', 'counterbore', 'countersink', 'tapped'] as const;
export const CLEARANCE_FITS = ['fine', 'medium', 'coarse'] as const;
export type StandardHoleKind = typeof STANDARD_HOLE_KINDS[number];
export type ClearanceFit = typeof CLEARANCE_FITS[number];

/** Stable reference stored alongside the actual feature dimensions in the project. */
export interface HolePreset {
  kind: StandardHoleKind;
  size: string;
  fit?: ClearanceFit;
}

export interface ResolvedHolePreset {
  diameter: number;
  profile?: HoleProfile;
  label: string;
  standard: string;
  note: string;
  pitch?: number;
  tapDrill?: number;
}

export const HOLE_STANDARDS = {
  clearance: { standard: 'ISO 273', source: 'https://www.iso.org/standard/4183.html', table: 'ISO 273:1979, section 2' },
  counterbore: { standard: 'DIN 974-1', source: 'https://www.dinmedia.de/en/standard/din-974-1/103701730', table: 'DIN 974-1:2008-02, Table 1 series 1 and Table 2' },
  countersink: { standard: 'DIN 74 form F', source: 'https://www.dinmedia.de/de/norm/din-74/312308391', table: 'DIN 74:2020-01, Table 3, form F' },
  tapped: { standard: 'ISO 261 / ISO 2306', source: 'https://www.iso.org/standard/7135.html', table: 'ISO 261 metric pitches; ISO 2306:1972, Tables 1 and 2 for cutting taps' },
} as const;

// DIN 974-1 series 1, ISO 4762 socket caps without washers. Each size here has k_max = d.
const counterbores: Record<string, number> = {
  M2: 4.4, 'M2.5': 5.5, M3: 6.5, M4: 8, M5: 10, M6: 11, M8: 15, M10: 18, M12: 20,
};
// DIN 74 form F, ISO 10642 socket countersunk heads. d2 is the reference mouth diameter.
const countersinks: Record<string, number> = {
  M3: 6.94, M4: 9.18, M5: 11.47, M6: 13.71, M8: 18.25, M10: 22.73, M12: 27.21,
};
const coarseSizes = Object.keys(counterbores);
const fineSizes = Object.keys(FINE_TAP_DRILLS);
const threadSizes = coarseSizes.flatMap(size => [size, ...fineSizes.filter(fine => fine.startsWith(size + 'x'))]);
const threads: Readonly<Record<string, readonly number[]>> = screwTables.threads;

export function holePresetSizes(kind: StandardHoleKind): string[] {
  if (kind === 'countersink') return Object.keys(countersinks);
  return [...(kind === 'tapped' ? threadSizes : coarseSizes)];
}

function readPreset(raw: unknown): HolePreset {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('A hole preset requires a kind and size.');
  const { kind, size, fit } = raw as Partial<HolePreset>;
  if (!kind || !STANDARD_HOLE_KINDS.includes(kind)) throw new Error('Unknown hole preset kind.');
  if (!size || !holePresetSizes(kind).includes(size)) throw new Error(`Unknown ${kind} preset size: ${size}.`);
  if (Object.keys(raw).some(key => !['kind', 'size', 'fit'].includes(key))) throw new Error('Unknown hole preset field.');
  if (fit !== undefined && (kind !== 'clearance' || !CLEARANCE_FITS.includes(fit))) throw new Error('Only a clearance preset accepts a fine, medium or coarse fit.');
  return kind === 'clearance' ? { kind, size, fit: fit ?? 'medium' } : { kind, size };
}

/** The CAD properties for this designation, in millimetres. The designer chooses placement and depth. */
export function resolveHolePreset(raw: HolePreset): ResolvedHolePreset {
  const { kind, size, fit } = readPreset(raw);
  const standard = HOLE_STANDARDS[kind].standard;
  if (kind === 'tapped') {
    const thread = parseThread(size);
    return {
      standard, label: `${size} tapped hole`, diameter: thread.nominal, pitch: thread.pitch, tapDrill: thread.tap_drill,
      profile: { type: 'tapped', thread: thread.name, representation: 'tap-drill' },
      note: 'Recommended pre-drill for a cutting tap. Forming taps require tool-specific pre-drills.',
    };
  }
  // screws.json stores pitch followed by the three ISO 273 series, in published order.
  const diameter = threads[size][1 + CLEARANCE_FITS.indexOf(fit ?? 'medium')];
  if (kind === 'clearance') return { standard, label: `${size} ${fit} clearance`, diameter, note: 'Clearance for a bolt or screw.' };
  if (kind === 'countersink') return {
    standard, label: `${size} countersunk socket screw`, diameter,
    profile: { type: 'countersink', diameter: countersinks[size], angle: 90 }, note: '90° seat for an ISO 10642 screw with medium clearance.',
  };
  const nominal = Number(size.slice(1));
  return {
    standard, label: `${size} socket head cap screw`, diameter,
    profile: { type: 'counterbore', diameter: counterbores[size], depth: nominal + (nominal <= 6 ? 0.4 : 0.6) },
    note: 'Recommended flush depth for an ISO 4762 screw without a washer, using maximum head height plus the DIN 974-1 allowance.',
  };
}

/** Reject inconsistent claims when opening a project or accepting an agent-authored solid. */
export function normalizeHolePreset(raw: unknown, diameter: number, profile?: HoleProfile): HolePreset {
  const preset = readPreset(raw);
  const expected = resolveHolePreset(preset);
  const ref = expected.profile;
  const close = (a: number, b: number) => Math.abs(a - b) <= 1e-8;
  let matches = profile === undefined && ref === undefined;
  if (ref?.type === 'counterbore' && profile?.type === 'counterbore') {
    matches = close(ref.diameter, profile.diameter) && close(ref.depth, profile.depth);
  } else if (ref?.type === 'countersink' && profile?.type === 'countersink') {
    matches = close(ref.diameter, profile.diameter) && close(ref.angle, profile.angle);
  } else if (ref?.type === 'tapped' && profile?.type === 'tapped') {
    matches = ref.thread === parseThread(profile.thread).name && (profile.representation === 'tap-drill' || profile.representation === 'modeled');
  }
  if (!matches || !close(expected.diameter, diameter)) throw new Error(`Hole geometry does not match the ${preset.size} ${preset.kind} preset.`);
  return preset;
}
