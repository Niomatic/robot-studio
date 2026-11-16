import { pcbConfiguration, type PcbCopperLayer } from './pcbConfiguration';
import type { Pcb } from './types';

/**
 * Via stitching ties the pours of one net on different copper layers together with a field of vias: a shorter
 * return path, a quieter plane, heat spread through the board. KiCad has no automatic stitcher; its own notion is
 * the free via inside a pour of its net, joined to the plane by its zone filler and checked by its DRC. The
 * native job places such vias on this grid where KiCad's fill has copper of the net on every layer, keeps those
 * KiCad's DRC accepts, and fills again. The vias are ordinary board vias marked with the stitching they belong to.
 */
export interface PcbStitching {
  id: string;
  name: string;
  netId: string;
  /** Grid spacing, mm. */
  pitch: number;
  /** Via copper and hole, mm. */
  diameter: number;
  drill: number;
  /** Copper kept all round each via inside the pours, mm. */
  margin: number;
  /** Rows offset by half a pitch, or a square grid. */
  pattern: 'grid' | 'staggered';
}

export const PCB_STITCHING_DEFAULTS = { pitch: 5, margin: .5, pattern: 'staggered' } as const;
const KEYS = ['id', 'name', 'netId', 'pitch', 'diameter', 'drill', 'margin', 'pattern'];

function number(value: unknown, min: number, max: number, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) throw new Error(`Stitching ${label} must be between ${min} and ${max} mm.`);
  return value;
}

/** A partial input is completed from the defaults and the board's via rule; anything else is refused. */
export function normalizePcbStitching(value: unknown, pcb?: Pcb): PcbStitching {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some((key) => !KEYS.includes(key))) throw new Error(`Via stitching takes only ${KEYS.join(', ')}.`);
  const rules = pcb ? pcbConfiguration(pcb).rules : undefined;
  const input = { ...PCB_STITCHING_DEFAULTS, ...(rules ? { diameter: rules.viaDiameter, drill: rules.viaDrill } : {}), ...value } as Record<string, unknown>;
  if (typeof input.id !== 'string' || !/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(input.id)) throw new Error('A stitching ID starts with a letter and holds only letters, digits, dots, dashes or underscores.');
  if (typeof input.netId !== 'string' || !input.netId) throw new Error('Via stitching needs the net whose pours it ties together.');
  const name = typeof input.name === 'string' && input.name.trim() ? input.name.trim().slice(0, 120) : input.id;
  if (input.pattern !== 'grid' && input.pattern !== 'staggered') throw new Error('The stitching pattern is grid or staggered.');
  const diameter = number(input.diameter, .3, 5, 'via diameter'), drill = number(input.drill, .15, 4, 'via drill');
  if (diameter - drill < .2 - 1e-9) throw new Error('A stitching via needs at least 0.1 mm of copper round its hole.');
  if (rules && drill < rules.viaDrill - 1e-9) throw new Error(`A stitching via hole of ${drill} mm is under the board's via drill rule of ${rules.viaDrill} mm.`);
  const pitch = number(input.pitch, 1, 50, 'pitch');
  if (pitch < diameter + .25) throw new Error('The stitching pitch must leave room between neighbouring vias.');
  return { id: input.id, name, netId: input.netId, pitch, diameter, drill, margin: number(input.margin, 0, 5, 'margin'), pattern: input.pattern };
}

/** The copper layers where the net has a pour: stitching needs two or more. */
export function stitchingLayers(pcb: Pcb, netId: string): PcbCopperLayer[] {
  const layers = new Set((pcb.zones ?? []).filter((zone) => zone.netId === netId).map((zone) => zone.layer));
  return pcbConfiguration(pcb).copperLayers.filter((layer) => layers.has(layer));
}

export const stitchingVias = (pcb: Pcb, id: string) => pcb.vias.filter((via) => via.stitch === id);

/** Load-time gate: specs are checked, and a via keeps its mark only while its stitching exists on its net. */
export function normalizePcbStitchings(pcb: Pcb, netIds?: readonly string[]): void {
  if (pcb.stitching !== undefined) {
    if (!Array.isArray(pcb.stitching) || pcb.stitching.length > 64) throw new Error('A board holds at most 64 via stitchings.');
    const ids = new Set<string>();
    pcb.stitching = pcb.stitching.map((raw) => {
      const stitching = normalizePcbStitching(raw);
      if (ids.has(stitching.id)) throw new Error(`Via stitching ${stitching.id} is repeated.`);
      if (netIds && !netIds.includes(stitching.netId)) throw new Error(`Via stitching ${stitching.id} refers to a net outside this board.`);
      ids.add(stitching.id);
      return stitching;
    });
    if (!pcb.stitching.length) delete pcb.stitching;
  }
  for (const via of pcb.vias) if (via.stitch !== undefined && !pcb.stitching?.some((item) => item.id === via.stitch && item.netId === via.netId)) delete via.stitch;
}

/** What the native job needs: the stitching checked, its net's name, the layers it ties and the widest clearance. */
export interface StitchingJob { stitching: PcbStitching; netName: string; layers: PcbCopperLayer[]; clearance: number }

/**
 * Checked before any native work, on a board's own project: the stitching is sound and its net is poured on two or
 * more layers. Settings that are left out keep what the stitching of that id already has.
 */
export function stitchingJob(board: { pcb: Pcb; nets: { id: string; name: string }[] }, input: unknown): StitchingJob {
  const id = input && typeof input === 'object' ? (input as { id?: unknown }).id : undefined;
  const saved = board.pcb.stitching?.find((item) => item.id === id);
  const stitching = normalizePcbStitching(saved && input && typeof input === 'object' ? { ...saved, ...input } : input, board.pcb), net = board.nets.find((item) => item.id === stitching.netId);
  if (!net) throw new Error('Via stitching needs a net of this board.');
  const layers = stitchingLayers(board.pcb, net.id);
  if (layers.length < 2) throw new Error(`${net.name} has a copper pour on ${layers.length ? 'one layer' : 'no layer'}; stitching ties pours of one net on two or more layers. Add a pour first.`);
  const { rules, netClasses } = pcbConfiguration(board.pcb);
  return { stitching, netName: net.name, layers, clearance: Math.max(rules.clearance, ...(netClasses?.classes ?? []).map((netClass) => netClass.clearance)) };
}
