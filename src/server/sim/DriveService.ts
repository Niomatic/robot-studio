import { EventEmitter } from 'node:events';
import { atRest } from '@core/drive';
import { buildMjcf } from '@core/mjcf';
import type { ProjectStore } from '../store';
import type { DriveApi } from './DriveApi';

/** How often the robot is advanced and a frame is sent to the window. */
const TICK_MS = 20;
/** The most simulated time one tick may catch up: after a stall the robot slows down instead of leaping. */
const MAX_LAG_S = 0.1;
/** A window that drives says so many times a second; this long without a word and it is gone. */
const SILENCE_MS = 3000;

/**
 * The robot driven in the physics engine in real time, for the Controls place (brief
 * 47): a window says where every joint should go, the engine says where the robot really
 * is. Nothing of it touches the project, and nothing runs unless a window asked for it.
 *
 * Events: "frame" (DriveFrame), "stopped" (reason: string | null).
 */
export class DriveService extends EventEmitter {
  private timer: NodeJS.Timeout | null = null;
  private targets: Record<string, number> = {};
  private last = 0;
  private heard = 0;
  private busy = false;

  constructor(private store: ProjectStore, private drive: DriveApi) {
    super();
    // The model was made from the design as it was: a changed design ends the drive.
    store.on('project', () => this.stop('The design changed, so the physics was switched off.'));
  }

  get running(): boolean {
    return this.timer !== null;
  }

  /** Stands the robot on the ground as it is built and starts the clock. */
  async start(): Promise<{ joints: number; mass_kg: number; notes: string[] }> {
    this.stop();
    const { project, lookup } = this.store;
    const model = buildMjcf(atRest(project, lookup), lookup);
    if (!model.joints.some((j) => j.stall_Nm !== undefined)) throw new Error('This robot has no driven joint, so there is nothing for the physics to hold or move. Give a joint an actuator first.');
    this.targets = {};
    this.emit('frame', await this.drive.start(model));
    this.last = this.heard = Date.now();
    this.timer = setInterval(() => void this.tick(), TICK_MS);
    return { joints: model.joints.length, mass_kg: model.mass_kg, notes: model.notes };
  }

  /** Where every joint should go (degrees or mm). Also the sign that the window is still there. */
  setTargets(values: Record<string, number>): void {
    this.heard = Date.now();
    this.targets = Object.fromEntries(Object.entries(values ?? {}).filter(([, v]) => typeof v === 'number' && Number.isFinite(v)).slice(0, 512));
  }

  stop(reason: string | null = null): void {
    if (!this.timer) return;
    clearInterval(this.timer);
    this.timer = null;
    void this.drive.stop().catch(() => undefined);
    this.emit('stopped', reason);
  }

  private async tick(): Promise<void> {
    if (this.busy || !this.timer) return;
    if (Date.now() - this.heard > SILENCE_MS) return this.stop(null);
    const now = Date.now();
    const seconds = Math.min(MAX_LAG_S, (now - this.last) / 1000);
    this.last = now;
    this.busy = true;
    try {
      const frame = await this.drive.advance(seconds, this.targets);
      if (this.timer) this.emit('frame', frame);
    } catch (e) {
      this.stop(`The physics stopped: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      this.busy = false;
    }
  }
}
