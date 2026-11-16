import type { Pcb } from './types';

/**
 * Teardrops widen the joint where a track meets a pad or a via, so a drill that wanders or an etch that
 * undercuts does not break it. KiCad's own TEARDROP_MANAGER makes them, during the native fill; these are the
 * parameters of its TEARDROP_PARAMETERS (pcbnew/teardrop/teardrop_parameters.h), set on every target item.
 * A pad or a via inside a pour of its own net gets none, as in KiCad.
 */
export interface PcbTeardrops {
  /** On joints to vias. */
  vias: boolean;
  /** On joints to component pads: plated through-hole and surface-mount. */
  pads: boolean;
  /** Preferred length as a share of the pad or via size (KiCad: best length ratio). */
  lengthRatio: number;
  /** Longest teardrop, mm; 0 = no limit. */
  maxLength: number;
  /** Preferred width as a share of the pad or via size (KiCad: best width ratio). */
  widthRatio: number;
  /** Widest teardrop, mm; 0 = no limit. */
  maxWidth: number;
  /** Curved sides rather than straight ones. */
  curved: boolean;
}

/** KiCad 10's defaults, except curved sides, which read as the joint they are. */
export const PCB_TEARDROP_DEFAULTS: PcbTeardrops = { vias: true, pads: true, lengthRatio: .5, maxLength: 1, widthRatio: 1, maxWidth: 2, curved: true };

const KEYS = Object.keys(PCB_TEARDROP_DEFAULTS) as (keyof PcbTeardrops)[];

function ratio(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < .1 || value > 2) throw new Error(`Teardrop ${label} must be between 10 % and 200 % of the pad or via size.`);
  return value;
}
function limit(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 10) throw new Error(`Teardrop ${label} must be between 0 (no limit) and 10 mm.`);
  return value;
}
function flag(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean') throw new Error(`Teardrop ${label} must be true or false.`);
  return value;
}

/** A partial input is completed from the defaults; anything else is refused, never guessed. */
export function normalizePcbTeardrops(value: unknown): PcbTeardrops {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some((key) => !KEYS.includes(key as keyof PcbTeardrops))) throw new Error(`Teardrop settings take only ${KEYS.join(', ')}.`);
  const input = { ...PCB_TEARDROP_DEFAULTS, ...value } as Record<string, unknown>;
  const settings: PcbTeardrops = {
    vias: flag(input.vias, 'vias'), pads: flag(input.pads, 'pads'),
    lengthRatio: ratio(input.lengthRatio, 'length'), maxLength: limit(input.maxLength, 'maximum length'),
    widthRatio: ratio(input.widthRatio, 'width'), maxWidth: limit(input.maxWidth, 'maximum width'),
    curved: flag(input.curved, 'curved'),
  };
  if (!settings.vias && !settings.pads) throw new Error('Teardrops need vias, pads or both; to turn them off, remove the setting.');
  return settings;
}

/** Whether a native fill has teardrops to make on this board. */
export const teardropsOn = (pcb: Pcb): boolean => !!pcb.teardrops;
