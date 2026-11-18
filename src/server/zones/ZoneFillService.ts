import { randomUUID } from 'node:crypto';
import { boardById, boardLayout, projectBoards, projectForBoard } from '@core/boards';
import { applyCommand } from '@core/commands';
import { stitchingJob, type PcbStitching } from '@core/pcbStitching';
import { pcbRegionsRebuildAutomatically, pcbZoneFillSource, type PcbZoneFill } from '@core/pcbZones';
import type { EdaApi } from '../eda/Eda';
import type { KicadFinding } from '../kicad/report';
import { catalogIdentity, designSnapshot, type DesignSnapshot } from '../kicad/snapshot';
import type { ProjectStore } from '../store';
import { fillNativeZones, locateZoneEngine, stitchNativeVias, type NativeStitchJob } from './provider';
import { Jobs } from '../jobs/Jobs';

/** With `stitching`, the job places that stitching's vias on KiCad's fill and fills again (its earlier vias go). */
export interface ZoneFillArgs { projectId?: string; boardId?: string; stitching?: Partial<PcbStitching> & Pick<PcbStitching, 'id' | 'netId'> }
/** `origin` is where KiCad's coordinates of `findings` start on the board (its outline's top left corner). */
export interface ZoneFillResult { source: string; stale: boolean; fill: PcbZoneFill | null; findings: KicadFinding[]; origin?: [number, number]; result?: Record<string, unknown>; stitched?: { vias: number; rejected: number } }
export interface ZoneFillJob {
  id: string; status: 'running' | 'completed' | 'failed' | 'cancelled';
  source: DesignSnapshot['source']; startedAt: string; finishedAt?: string;
  result?: ZoneFillResult; error?: string;
}
interface Job { info: ZoneFillJob; snapshot: DesignSnapshot; physicalSource: string; controller: AbortController; promise: Promise<ZoneFillResult>; committing: boolean; committedRevision?: number; stitch?: NativeStitchJob; superseded?: boolean }

/**
 * One bounded native fill at a time; only its unchanged design can receive the result. A fill asked for while another
 * runs takes its place: the older one is stopped (brief 154), as is one whose board changes under it.
 */
export class ZoneFillService {
  private jobs = new Map<string, Job>();
  private closed = false;
  private changed = () => {
    for (const job of this.jobs.values()) if (job.info.status === 'running' && !job.committing && this.isStale(job, true)) job.controller.abort();
    this.scheduleRebuild();
  };
  /** The source each board was last rebuilt for by itself: a fill that failed is not tried again until the board changes. */
  private rebuilt = new Map<string, string>();
  private rebuildTimer: ReturnType<typeof setTimeout> | undefined;

  private background: Jobs;

  constructor(private store: ProjectStore, private eda: EdaApi, private options: { toolsDir?: string; jobs?: Jobs } = {}) {
    this.background = options.jobs ?? new Jobs();
    store.on('project', this.changed); store.on('catalog', this.changed);
  }

  status() { return locateZoneEngine(this.options); }

  start(args: ZoneFillArgs = {}, origin = 'zones'): ZoneFillJob & { stale: boolean } {
    if (this.closed) throw new Error('The zone filling service is closed.');
    if (args.projectId !== undefined && args.projectId !== this.store.project.id) throw new Error('The project changed before zone filling. Refresh the board.');
    if ([...this.jobs.values()].some((job) => job.info.status === 'running' && job.committing)) throw new Error('A zone fill is being stored. Try again in a moment.');
    for (const running of this.jobs.values()) if (running.info.status === 'running') { running.superseded = true; running.controller.abort(); }
    const snapshot = designSnapshot(this.store, boardById(this.store.project, args.boardId).id);
    const stitch = args.stitching ? stitchingJob(projectForBoard(snapshot.systemProject, snapshot.source.boardId), args.stitching) : undefined;
    const info: ZoneFillJob = { id: randomUUID(), status: 'running', source: snapshot.source, startedAt: new Date().toISOString() };
    const job: Job = { info, snapshot, physicalSource: pcbZoneFillSource(snapshot.project, snapshot.lookup), controller: new AbortController(), promise: undefined!, committing: false, ...(stitch ? { stitch } : {}) };
    this.jobs.set(info.id, job);
    while (this.jobs.size > 12) this.jobs.delete(this.jobs.keys().next().value!);
    job.promise = this.background.run({ key: `pcb.fill:${snapshot.source.boardId ?? 'board'}`, label: stitch ? 'Stitching vias' : 'Filling copper pours', place: 'pcb', cancellable: true, signal: job.controller.signal }, (background) => {
      background.progress(null, stitch ? 'KiCad places and checks the vias' : 'KiCad fills the pours');
      return this.run(job, origin);
    }).then((result) => {
      info.result = result; info.status = job.controller.signal.aborted ? 'cancelled' : 'completed'; if (job.superseded) info.error = 'A newer fill of this board took its place.'; return result;
    }).catch((error: unknown) => {
      info.status = job.controller.signal.aborted ? 'cancelled' : 'failed';
      info.error = job.superseded ? 'A newer fill of this board took its place.' : error instanceof Error ? error.message : String(error);
      if (job.controller.signal.aborted) return { source: job.physicalSource, stale: this.isStale(job), fill: null, findings: [] };
      throw error;
    }).finally(() => { info.finishedAt = new Date().toISOString(); });
    // Polling callers retain a failed job even when they do not await its promise.
    void job.promise.catch(() => undefined);
    return this.job(info.id);
  }

  async fill(args: ZoneFillArgs = {}, origin = 'zones'): Promise<ZoneFillResult> {
    return this.jobs.get(this.start(args, origin).id)!.promise;
  }

  job(id: string): ZoneFillJob & { stale: boolean } {
    const job = this.jobs.get(id);
    if (!job) throw new Error(`Unknown zone-fill job ${id}.`);
    return { ...structuredClone(job.info), stale: this.isStale(job) };
  }

  cancel(id: string): ZoneFillJob & { stale: boolean } {
    const job = this.jobs.get(id);
    if (!job) throw new Error(`Unknown zone-fill job ${id}.`);
    if (job.info.status === 'running') job.controller.abort();
    return this.job(id);
  }

  /**
   * A board set to rebuild its regions after every change (brief 158) gets a fill once its edits pause: debounced, one
   * board at a time — the next is taken when this one's fill is stored.
   */
  private scheduleRebuild(): void {
    if (this.closed) return;
    clearTimeout(this.rebuildTimer);
    this.rebuildTimer = setTimeout(() => this.rebuildStale(), 400);
  }

  private rebuildStale(): void {
    if (this.closed || [...this.jobs.values()].some((job) => job.info.status === 'running')) return;
    const project = this.store.project;
    for (const board of projectBoards(project)) {
      const pcb = boardLayout(project, board.id);
      if (!pcbRegionsRebuildAutomatically(pcb) || !(pcb.zones?.length || pcb.teardrops)) continue;
      let source: string;
      try { source = pcbZoneFillSource(project, this.store.lookup, board.id); } catch { continue; }
      if (pcb.zoneFill?.source === source || this.rebuilt.get(board.id) === source) continue;
      this.rebuilt.set(board.id, source);
      try { this.start({ projectId: project.id, boardId: board.id }, 'zones'); } catch { /* a fill being stored: the next change asks again */ }
      return;
    }
  }

  close(): void {
    this.closed = true; clearTimeout(this.rebuildTimer); this.store.off('project', this.changed); this.store.off('catalog', this.changed);
    for (const job of this.jobs.values()) if (job.info.status === 'running') job.controller.abort();
  }

  private isStale(job: Job, originalRevision = false): boolean {
    const source = job.snapshot.source;
    if (source.projectId !== this.store.project.id || source.catalogHash !== catalogIdentity(this.store) || (originalRevision ? source.revision : job.committedRevision ?? source.revision) !== this.store.rev) return true;
    try { return job.physicalSource !== pcbZoneFillSource(this.store.project, this.store.lookup, source.boardId); } catch { return true; }
  }

  private async run(job: Job, origin: string): Promise<ZoneFillResult> {
    if (job.stitch) return this.runStitch(job, job.stitch, origin);
    const native = await fillNativeZones(job.snapshot.project, job.snapshot.lookup, this.eda, { ...this.options, signal: job.controller.signal });
    if (job.controller.signal.aborted) return { source: job.physicalSource, stale: this.isStale(job, true), fill: null, findings: [] };
    const result: ZoneFillResult = { source: job.physicalSource, stale: this.isStale(job, true), fill: native.fill, findings: native.findings, origin: native.origin };
    if (result.stale) return result;
    job.committing = true;
    try {
      result.result = this.store.dispatch({ type: 'pcb.zoneFill.set', projectId: job.snapshot.source.projectId, boardId: job.snapshot.source.boardId, expectedSource: job.physicalSource, fill: native.fill }, origin);
      job.committedRevision = this.store.rev;
    } finally { job.committing = false; }
    return result;
  }

  /** The stitching's earlier vias are left out of the native board; the vias KiCad kept and its fill land together. */
  private async runStitch(job: Job, stitch: NativeStitchJob, origin: string): Promise<ZoneFillResult> {
    const draft = structuredClone(job.snapshot.project);
    draft.pcb.vias = draft.pcb.vias.filter((via) => via.stitch !== stitch.stitching.id);
    const native = await stitchNativeVias(draft, job.snapshot.lookup, this.eda, stitch, { ...this.options, signal: job.controller.signal });
    const stitched = { vias: native.vias.length, rejected: native.rejected };
    if (job.controller.signal.aborted) return { source: job.physicalSource, stale: this.isStale(job, true), fill: null, findings: [], stitched };
    const { projectId, boardId } = job.snapshot.source;
    const command = { type: 'pcb.stitching.set' as const, projectId, boardId, stitching: stitch.stitching, vias: native.vias, expectedSource: job.physicalSource };
    const after = applyCommand(job.snapshot.systemProject, command, job.snapshot.lookup).project;
    const fill: PcbZoneFill = { ...native.fill, source: pcbZoneFillSource(after, job.snapshot.lookup, boardId) };
    const result: ZoneFillResult = { source: job.physicalSource, stale: this.isStale(job, true), fill, findings: native.findings, stitched };
    if (result.stale) return result;
    job.committing = true;
    try {
      result.result = this.store.dispatch({ ...command, zoneFill: fill }, origin);
      job.committedRevision = this.store.rev;
    } finally { job.committing = false; }
    return result;
  }
}

