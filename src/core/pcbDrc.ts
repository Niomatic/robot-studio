import { boardLayout } from './boards';
import { pcbZoneFillSource } from './pcbZones';
import type { ModuleLookup, Project, Vec2 } from './types';

/**
 * KiCad's design-rule check of a board as the window and agents see it (brief 158): every violation with the rule it
 * breaks in words and the items it names, placed on the board in its own millimetres. Pure: the server runs KiCad.
 */

export type PcbDrcItemKind = 'track' | 'via' | 'pad' | 'zone' | 'footprint' | 'hole' | 'graphic' | 'board' | 'other';
export interface PcbDrcItem { description: string; at: Vec2; kind: PcbDrcItemKind }
export interface PcbDrcViolation {
  id: string;
  /** KiCad's rule code without its prefix: clearance, shorting_items, unconnected_items … */
  rule: string;
  severity: 'error' | 'warning' | 'info';
  message: string;
  excluded: boolean;
  nets: string[]; parts: string[];
  items: PcbDrcItem[];
}
export interface PcbDrcResult {
  projectId: string; boardId: string;
  /** What the board was when it was checked: a result whose key differs from the board's now is out of date. */
  key: string;
  ranAt: number; ms: number;
  /** The regions were rebuilt first, as KiCad does before its check. */
  rebuilt: boolean;
  engine: 'kicad'; version: string;
  violations: PcbDrcViolation[];
}

/** KiCad's rules in words, as a person looks for them; anything else keeps KiCad's own message. */
export const DRC_RULES: Record<string, { label: string; what: string }> = {
  clearance: { label: 'Clearance', what: 'Copper of two nets closer than the rules allow.' },
  shorting_items: { label: 'Short circuit', what: 'Copper of two nets touches.' },
  tracks_crossing: { label: 'Tracks crossing', what: 'Two tracks of different nets cross on one layer.' },
  unconnected_items: { label: 'Unconnected', what: 'Pads of one net that no copper joins yet.' },
  track_width: { label: 'Track width', what: 'A track narrower or wider than its net allows.' },
  annular_width: { label: 'Annular ring', what: 'Too little copper round a hole.' },
  via_diameter: { label: 'Via size', what: 'A via smaller than the rules allow.' },
  drill_out_of_range: { label: 'Drill size', what: 'A hole smaller or larger than the board house drills.' },
  hole_clearance: { label: 'Hole clearance', what: 'Copper too close to a hole.' },
  hole_to_hole: { label: 'Hole to hole', what: 'Two holes too close together to drill.' },
  copper_edge_clearance: { label: 'Board edge', what: 'Copper too close to the board\'s edge.' },
  courtyards_overlap: { label: 'Courtyards overlap', what: 'Two components take the same room.' },
  missing_courtyard: { label: 'No courtyard', what: 'A footprint has no courtyard to check it by.' },
  starved_thermal: { label: 'Starved thermal', what: 'A thermal relief has fewer spokes than it needs.' },
  isolated_copper: { label: 'Isolated copper', what: 'Copper of a pour that touches nothing of its net.' },
  zones_intersect: { label: 'Regions overlap', what: 'Two pours of the same priority overlap.' },
  dangling_track: { label: 'Dangling track', what: 'A track that ends on nothing.' },
  dangling_via: { label: 'Dangling via', what: 'A via that joins nothing.' },
  items_not_allowed: { label: 'Keepout', what: 'Something inside a keepout that keeps it out.' },
  solder_mask_bridge: { label: 'Solder mask bridge', what: 'Mask between pads of two nets too thin to make.' },
  silk_over_copper: { label: 'Silkscreen on copper', what: 'Silkscreen printed on bare copper.' },
  silk_overlap: { label: 'Silkscreen overlap', what: 'Two silkscreen items overlap.' },
  silk_edge_clearance: { label: 'Silkscreen at the edge', what: 'Silkscreen too close to the board\'s edge.' },
  text_height: { label: 'Text height', what: 'Text too small to print.' },
  text_thickness: { label: 'Text stroke', what: 'Text strokes too thin to print.' },
  diff_pair_gap_out_of_range: { label: 'Pair gap', what: 'A differential pair\'s gap is outside its rule.' },
  length_out_of_range: { label: 'Length', what: 'A net is longer or shorter than its rule.' },
  skew_out_of_range: { label: 'Skew', what: 'A pair\'s two lengths differ by more than its rule.' },
  lib_footprint_mismatch: { label: 'Footprint changed', what: 'A footprint differs from its library.' },
  invalid_outline: { label: 'Board outline', what: 'The board\'s outline is not one closed shape.' },
};

export const drcRule = (rule: string) => DRC_RULES[rule] ?? { label: rule.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()), what: '' };

/** What a violating item is, from KiCad's own words for it ("Track [GND] on F.Cu …", "Pad 2 [VCC] of U1 …"). */
export function drcItemKind(description: string): PcbDrcItemKind {
  const head = description.trim().toLowerCase();
  if (head.startsWith('track') || head.startsWith('arc')) return 'track';
  if (head.startsWith('via')) return 'via';
  if (head.startsWith('pad') || head.startsWith('through hole pad') || head.startsWith('smd pad')) return 'pad';
  if (head.startsWith('zone') || head.startsWith('copper zone') || head.startsWith('rule area') || head.startsWith('teardrop')) return 'zone';
  if (head.startsWith('footprint')) return 'footprint';
  if (head.startsWith('hole') || head.startsWith('npth')) return 'hole';
  if (head.startsWith('board edge') || head.includes('edge.cuts')) return 'board';
  if (/^(text|line|rectangle|circle|polygon|segment|graphic|reference|value)/.test(head)) return 'graphic';
  return 'other';
}

/** The copper layer an item names ("on F.Cu", "on In2.Cu"), in the board's own names. */
export function drcItemLayer(description: string): string | undefined {
  const match = /\bon (F|B|In(\d+))\.Cu\b/.exec(description);
  return !match ? undefined : match[1] === 'F' ? 'top' : match[1] === 'B' ? 'bottom' : `inner${match[2]}`;
}

/** What KiCad says it found against what the rule wants, when it says it: "clearance 0.2000 mm; actual 0.1500 mm". */
export function drcMeasure(message: string): string | undefined {
  const match = /\(([^()]*\b(?:actual|min|max|clearance|width|diameter)\b[^()]*)\)/i.exec(message);
  return match?.[1].replace(/(\d+\.\d*?)0+\b/g, '$1').replace(/\.\s/g, ' ').trim();
}

const fnv = (text: string) => { let hash = 0x811c9dc5; for (let i = 0; i < text.length; i++) { hash ^= text.charCodeAt(i); hash = Math.imul(hash, 0x01000193); } return (hash >>> 0).toString(16).padStart(8, '0'); };

/** What a check is of: the board's copper, regions and parts, its rules, its silkscreen and mask. */
export function drcSourceKey(project: Project, lookup: ModuleLookup, boardId?: string): string {
  const pcb = boardLayout(project, boardId);
  const source = pcbZoneFillSource(project, lookup, boardId) + JSON.stringify([pcb.rules ?? null, pcb.netClasses ?? null, pcb.routing ?? null, pcb.graphics ?? [], pcb.mask ?? null, pcb.holes ?? []]);
  return `${source.length.toString(16)}-${fnv(source)}`;
}

/** Errors first, then warnings, each rule's violations together. */
export function drcGroups(violations: PcbDrcViolation[]): { rule: string; severity: PcbDrcViolation['severity']; violations: PcbDrcViolation[] }[] {
  const groups = new Map<string, PcbDrcViolation[]>();
  for (const violation of violations) groups.set(violation.rule, [...groups.get(violation.rule) ?? [], violation]);
  const rank = { error: 0, warning: 1, info: 2 } as const;
  return [...groups].map(([rule, list]) => ({ rule, severity: list.reduce<PcbDrcViolation['severity']>((worst, item) => rank[item.severity] < rank[worst] ? item.severity : worst, 'info'), violations: list }))
    .sort((a, b) => rank[a.severity] - rank[b.severity] || b.violations.length - a.violations.length || a.rule.localeCompare(b.rule));
}
