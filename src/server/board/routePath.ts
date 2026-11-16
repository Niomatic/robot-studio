import { z } from 'zod';
import { applyCommand } from '@core/commands';
import { boardById, projectForBoard } from '@core/boards';
import { boardCircuit, type DrcFinding } from '@core/boardCircuit';
import { pcbNetRules } from '@core/pcbNetRules';
import { PCB_COPPER_LAYERS } from '@core/pcbConfiguration';
import type { GeometryFinding } from '../eda/geometryFindings';
import type { EdaApi } from '../eda/Eda';
import { catalogIdentity, designSnapshot } from '../kicad/snapshot';
import type { ProjectStore } from '../store';
import { attachPcbZoneFill, type PcbZoneFill } from '@core/pcbZones';
import { fillNativeZones, needsNativeFill } from '../zones/provider';
import { nativeRouteDrc } from '../pns/nativeDrc';
import { disconnectedPadGroups } from '../pns/commit';

const point = z.tuple([z.number(), z.number()]);
export const pcbPathInput = {
  projectId: z.string().optional(), boardId: z.string().optional(), net: z.string().min(1),
  width: z.number().min(.1).max(10).optional(),
  stretches: z.array(z.object({ layer: z.enum(PCB_COPPER_LAYERS), points: z.array(point).min(1).max(10000) }).strict()).min(1).max(256),
  expectedSource: z.string().max(1024 * 1024).optional(),
};
const pathSchema = z.object(pcbPathInput);
export type PcbPathInput = z.infer<typeof pathSchema>;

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

  constructor(private store: ProjectStore, private eda: EdaApi) {}

  async check(input: unknown, origin?: string): Promise<PcbPathCheck> {
    const args = pathSchema.parse(input);
    if (args.projectId !== undefined && args.projectId !== this.store.project.id) throw new Error('The project changed before routing started. Retry on the current board.');
    const boardId = boardById(this.store.project, args.boardId).id;
    const { project, systemProject, lookup, source } = designSnapshot(this.store, boardId);
    const net = project.nets.find((net) => net.id === args.net || net.name === args.net);
    if (!net) throw new Error('The net does not have a member on this board.');
    const rules = pcbNetRules(project, lookup, net.id);
    const width = args.width ?? rules.trackWidth;
    if (width + 1e-6 < rules.minWidth || width - 1e-6 > rules.maxWidth) return { ok: false, stale: false, source, problems: [{ kind: 'trace_width', message: `${net.name} needs ${rules.minWidth}–${rules.maxWidth} mm trace width; the path is ${width} mm.`, at: args.stretches[0].points[0] }] };
    const command = { type: 'pcb.path.add' as const, ...args, projectId: source.projectId, boardId, width, zoneFill: undefined as PcbZoneFill | undefined };
    const proposed = projectForBoard(applyCommand(systemProject, command, lookup).project, boardId);
    const problems: DrcFinding[] = [];
    for (const stretch of args.stretches) for (const at of stretch.points) {
      if (at[0] < 0 || at[1] < 0 || at[0] > project.pcb.width || at[1] > project.pcb.height) {
        problems.push({ kind: 'board_boundary', message: 'A route point is outside the board outline.', at });
      }
    }
    const circuit = boardCircuit(project, lookup);
    const key = JSON.stringify(circuit);
    if (this.baseline?.key !== key) {
      const entry = { key, findings: this.eda.checkGeometry(circuit, project.pcb) };
      this.baseline = entry;
      entry.findings.catch(() => { if (this.baseline === entry) this.baseline = null; });
    }
    const before = await this.baseline!.findings;
    const after = await this.eda.checkGeometry(boardCircuit(proposed, lookup), proposed.pcb);
    problems.push(...addedRouteFindings(before, after));
    if (!problems.length && needsNativeFill(project.pcb)) {
      const filled = await fillNativeZones(proposed, lookup, this.eda);
      attachPcbZoneFill(proposed, lookup, filled.fill, filled.fill.source, boardId);
      command.zoneFill = filled.fill;
      problems.push(...disconnectedPadGroups(project, proposed, lookup));
      problems.push(...await nativeRouteDrc(project, proposed, lookup, this.eda, { filledAfter: filled }));
    }
    else if (!problems.length && project.pcb.netClasses?.classes.length) problems.push(...await nativeRouteDrc(project, proposed, lookup, this.eda));
    const stale = source.projectId !== this.store.project.id || source.revision !== this.store.rev || source.catalogHash !== catalogIdentity(this.store)
      || key !== JSON.stringify(boardCircuit(projectForBoard(this.store.project, boardId), this.store.lookup));
    const response: PcbPathCheck = { ok: !stale && !problems.length, stale, problems, source };
    if (origin && response.ok) response.result = this.store.dispatch(command, origin);
    return response;
  }
}
