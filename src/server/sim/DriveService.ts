import { EventEmitter } from 'node:events';
import { atRest, type DriveFrame, type DriveGrab } from '@core/drive';
import { baseTargets, checkBaseVelocity, resolveDriveBase, type ResolvedDriveBase } from '@core/drivebase';
import { checkDriveBaseModel } from '@core/drivebaseModel';
import { poseMatrix, v3 } from '@core/math';
import { buildMjcf } from '@core/mjcf';
import type { ModelShapes } from '@core/robotModel';
import type { ModuleLookup, Project, Vec3 } from '@core/types';
import type { ProjectStore } from '../store';
import type { DriveApi } from './DriveApi';

/** How often the robot is advanced and a frame is sent to the window. */
const TICK_MS = 20;
/** The most simulated time one tick may catch up: after a stall the robot slows down instead of leaping. */
const MAX_LAG_S = 0.1;
/** A window that drives says so many times a second; this long without a word and it is gone. */
const SILENCE_MS = 3000;

/**
 * Something that moves the driven robot by itself — a policy played live (package AI3): asked once for every `step_s`
 * of simulated time where each joint should go (degrees or mm), from how the robot stands and moves at that moment.
 */
export interface DrivePilot {
  readonly step_s: number;
  next(frame: DriveFrame): Promise<Record<string, number>>;
  close(): void;
}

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
  private base: ResolvedDriveBase | null = null;
  private baseDrive: ReturnType<typeof baseTargets> | null = null;
  private last = 0;
  private heard = 0;
  private busy = false;
  /** The robot as the model was written from: every joint at rest. A held point is told in its parts. */
  private rest: Project | null = null;
  private grabbed: DriveGrab | null = null;
  /** Who moves the joints instead of the window's targets, where it sent them last, the simulated time it is owed, and the robot as it last saw it. */
  private pilot: DrivePilot | null = null;
  private flown: Record<string, number> = {};
  private owed = 0;
  private seen: DriveFrame | null = null;
  private starting: Promise<unknown> = Promise.resolve();
  private generation = 0;

  /** `shapes`: the kernel's hulls of the parts made here (server/sim/PhysicsShapes); without it they collide as their boxes. */
  constructor(
    private store: ProjectStore,
    private drive: DriveApi,
    private shapes?: { of(project: Project, lookup: ModuleLookup): Promise<ModelShapes> },
  ) {
    super();
    // The model was made from the design as it was: a changed design ends the drive.
    store.on('project', () => this.stop('The design changed, so the physics was switched off.'));
  }

  get running(): boolean {
    return this.timer !== null;
  }

  /** Stands the robot on the ground as it is built and starts the clock. */
  start(): Promise<{ joints: number; mass_kg: number; notes: string[] }> {
    this.stop();
    const generation = this.generation;
    const begun = this.starting.then(() => this.begin(generation));
    this.starting = begun.catch(() => undefined);
    return begun;
  }

  private async begin(generation: number): Promise<{ joints: number; mass_kg: number; notes: string[] }> {
    const canceled = () => new Error('Starting physics was canceled.');
    if (generation !== this.generation) throw canceled();
    const { project, lookup } = this.store;
    const rest = atRest(project, lookup);
    const base = resolveDriveBase(rest, lookup);
    const model = buildMjcf(rest, lookup, (await this.shapes?.of(rest, lookup)) ?? {}, { base });
    if (generation !== this.generation) throw canceled();
    if (!model.joints.some((j) => j.stall_Nm !== undefined)) throw new Error('This robot has no driven joint, so there is nothing for the physics to hold or move. Give a joint an actuator first.');
    if (base) checkDriveBaseModel(base, model);
    const frame = await this.drive.start(model);
    if (generation !== this.generation) {
      await this.drive.stop();
      throw canceled();
    }
    this.rest = rest;
    this.base = base;
    this.grabbed = null;
    this.baseDrive = null;
    this.targets = {};
    this.last = this.heard = Date.now();
    this.timer = setInterval(() => void this.tick(), TICK_MS);
    this.emit('frame', frame);
    return { joints: model.joints.length, mass_kg: model.mass_kg, notes: model.notes };
  }

  /** Where every joint should go (degrees or mm). Also the sign that the window is still there. */
  setTargets(values: Record<string, number>, baseVelocity?: unknown): void {
    this.heard = Date.now();
    this.targets = Object.fromEntries(Object.entries(values ?? {}).filter(([, v]) => typeof v === 'number' && Number.isFinite(v)).slice(0, 512));
    this.baseDrive = null;
    if (baseVelocity !== undefined) {
      if (!this.timer || !this.base) throw new Error('Start physics on a configured drive base first.');
      this.baseDrive = baseTargets(this.base, checkBaseVelocity(baseVelocity));
    }
  }

  /**
   * Holds the robot by an elastic band (brief 198): `part`, and `local` — the point in that part's own frame, mm — tied to
   * `target`, a point of the engine's world (mm); null lets go. Also a sign that the window is still there.
   */
  grab(held: { part: string; local: Vec3; target: Vec3 } | null): void {
    this.heard = Date.now();
    if (!held) return void (this.grabbed = null);
    const part = this.rest?.parts.find((p) => p.id === held.part);
    if (!this.timer || !part) throw new Error(this.timer ? `There is no part ${held.part} in the robot.` : 'The physics is not running.');
    const finite = (v: unknown): v is Vec3 => Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n));
    if (!finite(held.local) || !finite(held.target)) throw new Error('A held point and its target are three numbers each, mm.');
    const at = v3(held.local).applyMatrix4(poseMatrix(part.position, part.rotation));
    this.grabbed = { part: part.id, point: [at.x, at.y, at.z], target: held.target };
  }

  /**
   * Hands the joints to a pilot, which is then asked where they go instead of the window; null gives them back. A
   * drive that is being started is waited for. The pilot is closed when it is replaced and when the drive stops.
   */
  async fly(pilot: DrivePilot | null): Promise<void> {
    await this.starting;
    this.pilot?.close();
    this.pilot = null;
    if (!pilot) return;
    if (!this.timer) {
      pilot.close();
      throw new Error('The physics is not running: switch Physics on in control mode first.');
    }
    [this.pilot, this.flown, this.owed, this.seen] = [pilot, {}, 0, null];
  }

  stop(reason: string | null = null): void {
    this.generation++;
    if (!this.timer) return;
    this.grabbed = null;
    this.pilot?.close();
    this.pilot = null;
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
    const pilot = this.pilot;
    const generation = this.generation;
    try {
      let frame: DriveFrame | null = null;
      if (!pilot) {
        const base = this.baseDrive;
        frame = await this.drive.advance(seconds, base ? { ...this.targets, ...base.targets } : this.targets, this.grabbed, false, base?.rates);
      }
      else {
        // A pilot is asked once for each of its own steps, however the ticks fall: what is left of a step waits for the next tick.
        this.owed += seconds;
        for (; this.owed >= pilot.step_s && this.pilot === pilot && this.timer; this.owed -= pilot.step_s) {
          const seen = this.seen ?? await this.drive.advance(0, this.flown, this.grabbed, true);
          if (generation !== this.generation || this.pilot !== pilot) return;
          const flown = await pilot.next(seen);
          if (generation !== this.generation || this.pilot !== pilot) return;
          const next = await this.drive.advance(pilot.step_s, flown, this.grabbed, true);
          if (generation !== this.generation || this.pilot !== pilot) return;
          this.flown = flown;
          frame = this.seen = next;
        }
      }
      if (frame && this.timer && generation === this.generation) this.emit('frame', frame);
    } catch (e) {
      // A pilot that was let go while it was being asked fails that one call: the drive itself goes on.
      if (generation === this.generation && (!pilot || this.pilot === pilot)) this.stop(`The physics stopped: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      this.busy = false;
    }
  }
}
