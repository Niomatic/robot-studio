import type { Pcb } from './types';

/**
 * A pad's own solder mask and paste (brief 159), as Altium's pad properties and KiCad's local margins hold them: how far the
 * mask opening stands off the pad — or the pad covered by mask (tented) — and the paste aperture's margin, or no paste.
 * Absent, a pad follows the board's mask settings and gets the paste its footprint gives.
 */
export interface PcbPadOverride {
  /** The mask opening's expansion past the pad's edge in mm (negative shrinks it), or false: the pad is covered. */
  mask?: number | false;
  /** The paste aperture's margin in mm (negative shrinks it), or false: no paste. Surface-mount lands only. */
  paste?: number | false;
}

/** Part id → physical pad number → its own mask and paste. */
export type PcbPadOverrides = Record<string, Record<string, PcbPadOverride>>;

export const PAD_MASK_RANGE = [-0.5, 1] as const;
export const PAD_PASTE_RANGE = [-1, 0.5] as const;
const MAX_PADS = 4096;

function margin(value: unknown, [min, max]: readonly [number, number], what: string): number | false {
  if (value === false) return false;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) throw new Error(`${what} must be false or a margin from ${min} to ${max} mm.`);
  return +value.toFixed(4);
}

export function normalizePadOverride(value: unknown, where = 'A pad'): PcbPadOverride {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${where}'s mask and paste must be an object.`);
  const raw = value as Record<string, unknown>;
  const extra = Object.keys(raw).find((key) => key !== 'mask' && key !== 'paste');
  if (extra) throw new Error(`${where} has an unknown setting ${extra}; it takes mask and paste.`);
  const result: PcbPadOverride = {};
  if (raw.mask !== undefined) result.mask = margin(raw.mask, PAD_MASK_RANGE, `${where}'s mask`);
  if (raw.paste !== undefined) result.paste = margin(raw.paste, PAD_PASTE_RANGE, `${where}'s paste`);
  return result;
}

/** Checked on load; empty entries go. */
export function normalizePcbPadOverrides(value: unknown): PcbPadOverrides | undefined {
  if (value === undefined) return undefined;
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('A board\'s pad overrides must be an object of parts.');
  const result: PcbPadOverrides = {};
  let count = 0;
  for (const [partId, pads] of Object.entries(value)) {
    if (!pads || typeof pads !== 'object' || Array.isArray(pads)) throw new Error(`The pad overrides of ${partId} must be an object of pads.`);
    for (const [number, raw] of Object.entries(pads)) {
      const override = normalizePadOverride(raw, `Pad ${partId}.${number}`);
      if (!Object.keys(override).length) continue;
      if (++count > MAX_PADS) throw new Error(`A board holds at most ${MAX_PADS} pads with their own mask or paste.`);
      (result[partId] ??= {})[number] = override;
    }
  }
  return Object.keys(result).length ? result : undefined;
}

export const padOverride = (pcb: Pick<Pcb, 'padOverrides'>, partId: string, number: string): PcbPadOverride | undefined => pcb.padOverrides?.[partId]?.[number];

/** The pads of a part with a patch applied: a field given null goes back to the board's, a pad left with nothing goes. */
export function patchPadOverrides(current: PcbPadOverrides | undefined, partId: string, numbers: readonly string[], patch: { mask?: number | false | null; paste?: number | false | null }): PcbPadOverrides | undefined {
  const next = structuredClone(current ?? {}), pads = next[partId] ?? {};
  for (const number of numbers) {
    const pad = { ...pads[number] };
    for (const key of ['mask', 'paste'] as const) {
      const value = patch[key];
      if (value === undefined) continue;
      if (value === null) delete pad[key]; else pad[key] = value;
    }
    const checked = normalizePadOverride(pad, `Pad ${partId}.${number}`);
    if (Object.keys(checked).length) pads[number] = checked; else delete pads[number];
  }
  if (Object.keys(pads).length) next[partId] = pads; else delete next[partId];
  return normalizePcbPadOverrides(next);
}

/** In words, for a pad's row: "Mask +0.05 mm · no paste". */
export function padOverrideWords(override: PcbPadOverride | undefined): string {
  if (!override) return 'Board\'s mask and paste';
  const words: string[] = [];
  if (override.mask === false) words.push('covered by mask');
  else if (override.mask !== undefined) words.push(`mask ${override.mask >= 0 ? '+' : ''}${override.mask} mm`);
  if (override.paste === false) words.push('no paste');
  else if (override.paste !== undefined) words.push(`paste ${override.paste >= 0 ? '+' : ''}${override.paste} mm`);
  return words.join(' · ') || 'Board\'s mask and paste';
}
