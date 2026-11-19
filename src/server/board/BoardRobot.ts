import { boardSpec, staleBoards } from '@core/boardModule';
import { boardById } from '@core/boards';
import type { BoardBuilt } from '@core/commands/boardRobot';
import type { ModuleLookup, Project, Vec3 } from '@core/types';
import { isJobAbort, type Jobs } from '../jobs/Jobs';
import type { SolidService } from '../solids/SolidService';
import type { ProjectStore } from '../store';

type Kernel = Pick<SolidService, 'derive'>;

/** The solids of boards as their PCBs make them now, built and measured by the kernel (a worker thread; kept by hash). */
export async function builtBoards(project: Project, lookup: ModuleLookup, solids: Kernel, boardIds: string[]): Promise<BoardBuilt[]> {
  const built: BoardBuilt[] = [];
  for (const boardId of boardIds) {
    const spec = boardSpec(project, lookup, boardId);
    const { derived } = await solids.derive((spec.module.solid as { features: unknown }).features);
    built.push({ boardId, source: spec.source, derived });
  }
  return built;
}

export const BOARD_SYNC_ORIGIN = 'board-sync';
const JOB = 'board.robot';

/**
 * Keeps the boards in the robot as their PCBs are (brief 181) — in the background, and not while a PCB is being
 * worked on: a board is built again when no window shows the PCB place any more (the person went on to the robot),
 * when nobody is at a window at all (an agent's edit, after a pause), or when it is asked for (Save, a button, a
 * tool). The kernel builds the solid in its own thread; what is stored is no Undo step of its own, so Undo takes
 * a PCB edit back and the board follows again.
 */
export class BoardRobotService {
  private seen: { project: Project; stale: string[] } | null = null;
  /** The design an update is on its way for, and the one it failed for: neither is asked for twice. */
  private asked: Project | null = null;
  private failed: Project | null = null;

  /** `editing` says whether a window shows the PCB place right now. */
  constructor(private store: ProjectStore, private solids: Kernel, private jobs: Jobs, private editing: () => boolean) {
    store.on('project', (origin: string) => { if (origin !== BOARD_SYNC_ORIGIN) this.consider(); });
    store.on('ui', () => this.consider());
  }

  /** The boards in the robot that are not as their PCBs are; asked once per project state. */
  get stale(): string[] {
    const project = this.store.project;
    if (this.seen?.project !== project) this.seen = { project, stale: staleBoards(project, this.store.lookup) };
    return this.seen.stale;
  }

  /** Something changed, or a window went somewhere else: is there a board to bring up, and is it the moment? */
  consider(): void {
    if (this.editing() || !this.stale.length) return;
    // A window that only selects something, or a second look at the same design, starts nothing again.
    const project = this.store.project;
    if (this.asked === project || this.failed === project) return;
    this.asked = project;
    void this.sync(false)
      .catch((e) => {
        // A newer request took its place: that one answers.
        if (isJobAbort(e)) return;
        this.failed = project;
        console.error('[robot-studio] the board in the robot was not updated:', (e as Error).message);
      })
      .finally(() => { if (this.asked === project) this.asked = null; });
  }

  /** Brings every board in the robot up to its PCB. `now` skips the pause that waits for an edit to settle. */
  sync(now = true): Promise<{ boards: string[] }> {
    return this.jobs.run({ key: JOB, label: 'Updating the board in the robot', place: 'robot', ...(now ? {} : { debounceMs: 600 }) }, async (job) => {
      // The PCB may change while the kernel works: what was built for an older PCB is dropped and built again.
      for (let attempt = 0; attempt < 4; attempt++) {
        const project = this.store.project, ids = staleBoards(project, this.store.lookup);
        if (!ids.length) return { boards: [] };
        job.progress(0.2, `Building ${ids.map((id) => boardById(project, id).name).join(', ')}`);
        const built = await builtBoards(project, this.store.lookup, this.solids, ids);
        job.check();
        if (this.store.project !== project) continue;
        job.progress(0.9, 'Seating its components');
        this.store.amend({ type: 'board.sync', built }, BOARD_SYNC_ORIGIN);
        return { boards: ids };
      }
      return { boards: [] };
    });
  }

  /** Puts a board of the project into the robot as the module its PCB makes — measured first, so it is drawn as it is at once. */
  async place(opts: { boardId?: string; assemblyId?: string; name?: string; position?: Vec3; rotation?: Vec3; replace?: string }, origin: string): Promise<Record<string, unknown>> {
    const project = this.store.project, boardId = boardById(project, opts.boardId).id;
    const built = await builtBoards(project, this.store.lookup, this.solids, [boardId]);
    if (this.store.project !== project) throw new Error('The design changed while the board was being built. Nothing was stored; try again.');
    return this.store.dispatch({ type: 'board.place', ...opts, boardId, built }, origin);
  }
}
