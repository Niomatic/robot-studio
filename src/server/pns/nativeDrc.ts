import { createHash } from 'node:crypto';
import type { DrcFinding } from '@core/boardCircuit';
import { pcbZoneFillSource } from '@core/pcbZones';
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

type BoardDrc = Awaited<ReturnType<typeof nativeBoardDrc>>;
/** KiCad's answer for a board as it stands, under its physical source: every edit of an unchanged board compares against it. */
const baselines = new Map<string, Promise<BoardDrc>>();
const KEPT = 4;

function sourceKey(project: Project, lookup: ModuleLookup, refill: boolean): string | null {
  // The silkscreen and the mask are no copper, but KiCad's DRC judges them (brief 155): a baseline is of them too.
  // A check with the regions filled and one without them are different answers (brief 158).
  try { return createHash('sha1').update(pcbZoneFillSource(project, lookup)).update(JSON.stringify([project.pcb.graphics ?? [], project.pcb.mask ?? null, refill])).digest('hex'); } catch { return null; }
}

/**
 * The native DRC of the board before an edit, worked out once per physical source (brief 154). It runs to its end
 * whoever stops waiting for it, so a cancelled edit leaves a finished baseline for the next one; each caller waits
 * only as long as its own signal lets it.
 */
export function nativeBaselineDrc(project: Project, lookup: ModuleLookup, eda: EdaApi, options: NativeBoardDrcOptions = {}): Promise<BoardDrc> {
  const key = sourceKey(project, lookup, options.refill !== false);
  if (!key) return nativeBoardDrc(project, lookup, eda, options);
  let known = baselines.get(key);
  if (!known) {
    known = nativeBoardDrc(project, lookup, eda, { toolsDir: options.toolsDir, refill: options.refill });
    baselines.set(key, known);
    known.catch(() => { if (baselines.get(key) === known) baselines.delete(key); });
    while (baselines.size > KEPT) baselines.delete(baselines.keys().next().value!);
  }
  const signal = options.signal;
  if (!signal) return known;
  signal.throwIfAborted();
  return Promise.race([known, new Promise<never>((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }))]);
}

/** Starts the baseline while the person is still dragging: by the time they let go, KiCad has checked the board before. */
export function warmNativeBaseline(project: Project, lookup: ModuleLookup, eda: EdaApi, options: { toolsDir?: string; refill?: boolean } = {}): void {
  void nativeBaselineDrc(project, lookup, eda, options).catch(() => undefined);
}

/** Private snapshot files only; the rounded canonical candidate is the native DRC master. */
export const nativeRouteDrc: NativeRouteDrc = async (before, after, lookup, eda, options = {}) => {
  const baseline = await nativeBaselineDrc(before, lookup, eda, options);
  const candidate = options.filledAfter ?? await nativeBoardDrc(after, lookup, eda, options);
  return addedNativeFindings(baseline.findings, candidate.findings, candidate.origin);
};
