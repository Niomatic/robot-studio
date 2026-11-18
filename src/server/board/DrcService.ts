import { EventEmitter } from 'node:events';
import { boardById, boardLayout } from '@core/boards';
import { drcItemKind, drcSourceKey, type PcbDrcResult, type PcbDrcViolation } from '@core/pcbDrc';
import type { Vec2 } from '@core/types';
import type { EdaApi } from '../eda/Eda';
import { nativeBoardDrc } from '../kicad/boardDrc';
import type { KicadFinding } from '../kicad/report';
import { designSnapshot } from '../kicad/snapshot';
import type { Jobs } from '../jobs/Jobs';
import type { ProjectStore } from '../store';
import type { ZoneFillService } from '../zones/ZoneFillService';

/** The most violations kept of one check: a board with more has one cause, and the list stays quick to draw. */
const KEPT = 2000;

/**
 * KiCad's design-rule check of a board, run when asked (brief 158), its answer kept per board and told to every window
 * ('result'). As KiCad does before its own check, regions that are out of date are rebuilt first — so the copper that
 * is checked is the copper the board shows; a board without regions is checked as it stands.
 */
export class DrcService extends EventEmitter {
  private results = new Map<string, PcbDrcResult>();

  constructor(private store: ProjectStore, private eda: EdaApi, private jobs: Jobs, private zones?: ZoneFillService, private toolsDir?: string) {
    super();
    store.on('project', this.forget);
  }

  /** Results of a project that is no longer open are dropped. */
  private forget = () => {
    for (const [boardId, result] of this.results) if (result.projectId !== this.store.project.id) { this.results.delete(boardId); this.emit('result', boardId, null); }
  };

  get all(): PcbDrcResult[] { return [...this.results.values()]; }

  /** The last check of a board, and whether the board changed since. */
  get(boardId?: string): (PcbDrcResult & { stale: boolean }) | null {
    const id = boardById(this.store.project, boardId).id, result = this.results.get(id);
    if (!result) return null;
    let key = '';
    try { key = drcSourceKey(this.store.project, this.store.lookup, id); } catch { /* a board that cannot be read is out of date */ }
    return { ...result, stale: result.key !== key };
  }

  run(input: { projectId?: string; boardId?: string } = {}, origin = 'drc'): Promise<PcbDrcResult> {
    if (input.projectId !== undefined && input.projectId !== this.store.project.id) throw new Error('The project changed before the rule check. Run it again on the current board.');
    const boardId = boardById(this.store.project, input.boardId).id;
    return this.jobs.run({ key: `pcb.drc:${boardId}`, label: 'Design rule check', place: 'pcb', cancellable: true }, async (job) => {
      const started = Date.now(), pcb = boardLayout(this.store.project, boardId);
      let rebuilt = false, native: { findings: KicadFinding[]; origin: Vec2 } | undefined;
      if (this.zones && (pcb.zones?.length || pcb.teardrops)) {
        // KiCad fills the regions and checks the filled board in one run; that fill is stored, as a rebuild is.
        job.progress(.1, 'KiCad rebuilds the regions and checks the board');
        const filled = await this.zones.fill({ projectId: this.store.project.id, boardId }, origin);
        job.check();
        if (filled.stale) throw new Error('The board changed while it was being checked; nothing was kept. Run the check again.');
        if (filled.origin) { native = { findings: filled.findings, origin: filled.origin }; rebuilt = true; }
      }
      const snapshot = designSnapshot(this.store, boardId);
      if (!native) {
        job.progress(.3, 'KiCad checks the board');
        native = await nativeBoardDrc(snapshot.project, snapshot.lookup, this.eda, { toolsDir: this.toolsDir, signal: job.signal });
      }
      job.check();
      const key = drcSourceKey(snapshot.systemProject, snapshot.lookup, boardId);
      if (snapshot.source.revision !== this.store.rev) throw new Error('The board changed while it was being checked; nothing was kept. Run the check again.');
      const result: PcbDrcResult = { projectId: snapshot.source.projectId, boardId, key, ranAt: Date.now(), ms: Date.now() - started, rebuilt, engine: 'kicad', version: '10.0.8', violations: violations(native.findings, native.origin) };
      this.results.set(boardId, result);
      this.emit('result', boardId, result);
      return result;
    });
  }

  close(): void { this.store.off('project', this.forget); }
}

/** KiCad's findings in the board's own millimetres: what the window marks and an agent reads. */
export function violations(findings: KicadFinding[], origin: Vec2): PcbDrcViolation[] {
  return findings.slice(0, KEPT).map((finding, index): PcbDrcViolation => ({
    id: String(index + 1), rule: finding.code.replace(/^kicad\.drc\./, ''), severity: finding.severity, message: finding.message, excluded: finding.excluded,
    nets: finding.nets, parts: finding.parts,
    items: finding.items.map((item) => ({ description: item.description, kind: drcItemKind(item.description), at: [+(item.at[0] - origin[0]).toFixed(4), +(item.at[1] - origin[1]).toFixed(4)] as Vec2 })),
  }));
}
