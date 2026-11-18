import { z } from 'zod';
import { applyCommand } from '@core/commands';
import { boardById, projectForBoard } from '@core/boards';
import { boardCircuit, type DrcFinding } from '@core/boardCircuit';
import { pcbNetRules } from '@core/pcbNetRules';
import { PCB_COPPER_LAYERS } from '@core/pcbConfiguration';
import type { GeometryFinding } from '../eda/geometryFindings';
import type { EdaApi } from '../eda/Eda';
import { catalogIdentity, designSnapshot, type DesignSnapshot } from '../kicad/snapshot';
import { copperIdentity } from '@core/commands/pcbCopper';
import type { Command } from '@core/commands';
import type { ProjectStore } from '../store';
import { attachPcbZoneFill, type PcbZoneFill } from '@core/pcbZones';
import { fillNativeZones, keepoutsRestrictCopper, needsNativeFill } from '../zones/provider';
import { pcbRegionsRebuildAutomatically } from '@core/pcbZones';
import { nativeRouteDrc } from '../pns/nativeDrc';
import { disconnectedPadGroups } from '../pns/commit';
import { Jobs } from '../jobs/Jobs';
import { hasNativeRules } from '@core/pcbScopedRules';

const point = z.tuple([z.number(), z.number()]);
export const pcbPathInput = {
  projectId: z.string().optional(), boardId: z.string().optional(), net: z.string().min(1),
  width: z.number().min(.1).max(10).optional(),
  stretches: z.array(z.object({ layer: z.enum(PCB_COPPER_LAYERS), points: z.array(point).min(1).max(10000) }).strict()).min(1).max(256),
  expectedSource: z.string().max(1024 * 1024).optional(),
};
const pathSchema = z.object(pcbPathInput);
export type PcbPathInput = z.infer<typeof pathSchema>;

const copperRecord = z.union([
  z.object({ id: z.string(), netId: z.string(), layer: z.enum(PCB_COPPER_LAYERS), width: z.number(), points: z.array(point) }).strict(),
  z.object({ id: z.string(), netId: z.string(), at: point, drill: z.number(), diameter: z.number(), stitch: z.string().optional() }).strict(),
]);
export const pcbCopperInput = {
  projectId: z.string().optional(), boardId: z.string().optional(), id: z.string().min(1).max(200),
  width: z.number().min(.1).max(10).optional(), diameter: z.number().min(.4).max(5).optional(), drill: z.number().min(.2).max(4.8).optional(),
  expected: copperRecord.optional(),
};
const copperSchema = z.object(pcbCopperInput).strict();
type GatedCommand = Extract<Command, { type: 'pcb.path.add' | 'pcb.copper.set' }>;
type Prepare = (snapshot: DesignSnapshot, boardId: string) => { problems: DrcFinding[]; stale?: boolean; command?: GatedCommand };

export interface PcbPathCheck {
  ok: boolean;
  stale: boolean;
  problems: DrcFinding[];
  source: { projectId: string; boardId?: string; revision: number; catalogHash: string };
  result?: Record<string, unknown>;
}

/** A multiset keeps a second identical physical violation from disappearing into the baseline. */
export function addedRouteFindings(before: GeometryFinding[], after: GeometryFinding[]): DrcFinding[] {
  const remaining = new Map<string, number>();
  for (const finding of before) remaining.set(finding.identity, (remaining.get(finding.identity) ?? 0) + 1);
  return after.filter((finding) => {
    const count = remaining.get(finding.identity) ?? 0;
    if (!count) return true;
    remaining.set(finding.identity, count - 1);
    return false;
  }).map(({ identity: _identity, ...finding }) => finding);
}

/** A draft and the live copper always go through the same upstream EDA checks. */
export class RoutePathService {
  private baseline: { key: string; findings: Promise<GeometryFinding[]> } | null = null;

  constructor(private store: ProjectStore, private eda: EdaApi, private jobs = new Jobs()) {}

  async check(input: unknown, origin?: string, caller = 'agent'): Promise<PcbPathCheck> {
    const args = pathSchema.parse(input);
    return this.gate(args.projectId, args.boardId, ({ project, lookup, source }, boardId) => {
      const net = project.nets.find((net) => net.id === args.net || net.name === args.net);
      if (!net) throw new Error('The net does not have a member on this board.');
      const rules = pcbNetRules(project, lookup, net.id);
      const width = args.width ?? rules.trackWidth;
      if (width + 1e-6 < rules.minWidth || width - 1e-6 > rules.maxWidth) return { problems: [{ kind: 'trace_width', message: `${net.name} needs ${rules.minWidth}–${rules.maxWidth} mm trace width; the path is ${width} mm.`, at: args.stretches[0].points[0] }] };
      const problems: DrcFinding[] = [];
      for (const stretch of args.stretches) for (const at of stretch.points) {
        if (at[0] < 0 || at[1] < 0 || at[0] > project.pcb.width || at[1] > project.pcb.height) {
          problems.push({ kind: 'board_boundary', message: 'A route point is outside the board outline.', at });
        }
      }
      return { problems, command: { type: 'pcb.path.add' as const, ...args, projectId: source.projectId, boardId, width } };
    }, origin, caller);
  }

  /** A track's width or a via's size, changed only when the copper at its new size is as clean as before (brief 152). */
  async updateCopper(input: unknown, origin?: string): Promise<PcbPathCheck> {
    const args = copperSchema.parse(input);
    if (args.width === undefined && args.diameter === undefined && args.drill === undefined) throw new Error('Give a track width, or a via diameter, drill or both.');
    return this.gate(args.projectId, args.boardId, ({ project, lookup, source }, boardId) => {
      const trace = project.pcb.traces.find((item) => item.id === args.id), via = project.pcb.vias.find((item) => item.id === args.id), item = trace ?? via;
      if (!item) throw new Error(`Copper ${args.id} is not on this board.`);
      if (args.expected !== undefined && JSON.stringify(copperIdentity(item)) !== JSON.stringify(copperIdentity(args.expected))) return { problems: [], stale: true };
      if (trace && (args.diameter !== undefined || args.drill !== undefined)) throw new Error('A track has a width; diameter and drill belong to a via.');
      if (via && args.width !== undefined) throw new Error('A via has a diameter and a drill; width belongs to a track.');
      const net = project.nets.find((net) => net.id === item.netId), rules = pcbNetRules(project, lookup, item.netId);
      if (trace && args.width !== undefined && (args.width + 1e-6 < rules.minWidth || args.width - 1e-6 > rules.maxWidth)) return { problems: [{ kind: 'trace_width', message: `${net?.name ?? item.netId} needs ${rules.minWidth}–${rules.maxWidth} mm track width; ${args.width} mm was asked for.`, at: trace.points[0] }] };
      return { problems: [], command: { type: 'pcb.copper.set' as const, projectId: source.projectId, boardId, id: item.id, expected: item, ...(args.width !== undefined ? { width: args.width } : {}), ...(args.diameter !== undefined ? { diameter: args.diameter } : {}), ...(args.drill !== undefined ? { drill: args.drill } : {}) } };
    }, origin);
  }

  /**
   * The one gate of every copper edit drawn or asked for here: the edit is applied to a snapshot, the local check
   * reports only what it adds, KiCad fills and checks where the board needs it, and a source that moved meanwhile
   * stores nothing. A background job (brief 154): a check that only looks is superseded by the next one of the board,
   * an edit to be stored waits its turn.
   */
  private gate(projectId: string | undefined, boardInput: string | undefined, prepare: Prepare, origin?: string, caller = 'agent'): Promise<PcbPathCheck> {
    if (projectId !== undefined && projectId !== this.store.project.id) throw new Error('The project changed before the copper edit started. Retry on the current board.');
    const boardId = boardById(this.store.project, boardInput).id;
    const spec = origin ? { key: `pcb.commit:${boardId}`, label: 'Checking the copper edit', mode: 'queue' as const } : { key: `pcb.check:${boardId}:${caller}`, label: 'Checking the path' };
    return this.jobs.run({ ...spec, place: 'pcb' }, (job) => this.checked(boardId, prepare, origin, job.signal, (value, detail) => job.progress(value, detail)));
  }

  private async checked(boardId: string, prepare: Prepare, origin: string | undefined, signal: AbortSignal, progress: (value: number, detail: string) => void): Promise<PcbPathCheck> {
    const snapshot = designSnapshot(this.store, boardId), { project, systemProject, lookup, source } = snapshot;
    const prepared = prepare(snapshot, boardId);
    if (!prepared.command) return { ok: false, stale: !!prepared.stale, source, problems: prepared.problems };
    const command: GatedCommand = { ...prepared.command, zoneFill: undefined };
    const proposed = projectForBoard(applyCommand(systemProject, command, lookup).project, boardId);
    const problems = [...prepared.problems];
    const circuit = boardCircuit(project, lookup);
    const key = JSON.stringify(circuit);
    if (this.baseline?.key !== key) {
      const entry = { key, findings: this.eda.checkGeometry(circuit, project.pcb) };
      this.baseline = entry;
      entry.findings.catch(() => { if (this.baseline === entry) this.baseline = null; });
    }
    progress(.1, 'Checking clearances');
    const before = await this.baseline!.findings;
    const after = await this.eda.checkGeometry(boardCircuit(proposed, lookup), proposed.pcb);
    signal.throwIfAborted();
    problems.push(...addedRouteFindings(before, after));
    // Regions are filled here only when the board rebuilds them after every change (brief 158); else the edit is checked
    // against the board as it stands, and its regions wait for the person to rebuild them.
    const rebuild = needsNativeFill(project.pcb) && pcbRegionsRebuildAutomatically(project.pcb);
    if (!problems.length && rebuild) {
      progress(.35, 'KiCad fills the copper pours');
      const filled = await fillNativeZones(proposed, lookup, this.eda, { signal });
      attachPcbZoneFill(proposed, lookup, filled.fill, filled.fill.source, boardId);
      command.zoneFill = filled.fill;
      problems.push(...disconnectedPadGroups(project, proposed, lookup));
      progress(.7, 'KiCad design-rule check');
      problems.push(...await nativeRouteDrc(project, proposed, lookup, this.eda, { filledAfter: filled, signal }));
    }
    else if (!problems.length && (hasNativeRules(project.pcb) || keepoutsRestrictCopper(project.pcb))) { progress(.5, 'KiCad design-rule check'); problems.push(...await nativeRouteDrc(project, proposed, lookup, this.eda, { signal, refill: false })); }
    signal.throwIfAborted();
    const stale = source.projectId !== this.store.project.id || source.revision !== this.store.rev || source.catalogHash !== catalogIdentity(this.store)
      || key !== JSON.stringify(boardCircuit(projectForBoard(this.store.project, boardId), this.store.lookup));
    const response: PcbPathCheck = { ok: !stale && !problems.length, stale, problems, source };
    if (origin && response.ok) response.result = this.store.dispatch(command, origin);
    return response;
  }
}
