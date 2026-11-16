import type { DrcFinding } from '@core/boardCircuit';
import type { ModuleLookup, Project, Vec2 } from '@core/types';
import type { EdaApi } from '../eda/Eda';
import { nativeBoardDrc, type NativeBoardDrcOptions } from '../kicad/boardDrc';
import type { KicadFinding } from '../kicad/report';

const INCREMENTAL = new Set(['unconnected_items', 'track_dangling', 'dangling_track', 'dangling_via', 'silk_over_copper', 'silk_overlap', 'silk_edge_clearance', 'text_height', 'text_thickness']);
const geometric = (finding: KicadFinding) => !INCREMENTAL.has(finding.code.replace(/^kicad\.drc\./, ''));
const identity = (finding: KicadFinding) => JSON.stringify([finding.code, finding.message, finding.items.map((item) => [item.description, item.at]).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))]);

/** Native UUIDs vary between exports; compare the actual rule and located physical items. */
export function addedNativeFindings(before: KicadFinding[], after: KicadFinding[], origin: Vec2): DrcFinding[] {
  const remaining = new Map<string, number>();
  for (const finding of before.filter(geometric)) { const key = identity(finding); remaining.set(key, (remaining.get(key) ?? 0) + 1); }
  return after.filter(geometric).filter((finding) => {
    const key = identity(finding), count = remaining.get(key) ?? 0;
    if (!count) return true;
    remaining.set(key, count - 1); return false;
  }).map((finding) => ({ kind: finding.code, message: finding.message, ...(finding.items[0] ? { at: [+(finding.items[0].at[0] - origin[0]).toFixed(6), +(finding.items[0].at[1] - origin[1]).toFixed(6)] as Vec2 } : {}) }));
}

export type NativeDrcOptions = NativeBoardDrcOptions & { filledAfter?: { findings: KicadFinding[]; origin: Vec2 } };
export type NativeRouteDrc = (before: Project, after: Project, lookup: ModuleLookup, eda: EdaApi, options?: NativeDrcOptions) => Promise<DrcFinding[]>;

/** Private snapshot files only; the rounded canonical candidate is the native DRC master. */
export const nativeRouteDrc: NativeRouteDrc = async (before, after, lookup, eda, options = {}) => {
  const baseline = await nativeBoardDrc(before, lookup, eda, options);
  const candidate = options.filledAfter ?? await nativeBoardDrc(after, lookup, eda, options);
  return addedNativeFindings(baseline.findings, candidate.findings, candidate.origin);
};
