import { closeSync, existsSync, openSync, readSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { safetensorsValues } from '@core/ai/inspect';
import { AI_FORMAT_INFO, aiModelOf } from '@core/ai/models';
import { act, emptyFeedback, observe, planPolicy, type PolicyCommand, type PolicyPlan } from '@core/ai/policy';
import { normalizePlay, type PolicyRun } from '@core/ai/policyRun';
import type { AiModel } from '@core/ai/types';
import { atRest, travelled, type DriveFrame } from '@core/drive';
import type { Mjcf } from '@core/mjcf';
import type { ModuleLookup, Project } from '@core/types';
import type { Jobs } from '../../jobs/Jobs';
import type { DriveService } from '../../sim/DriveService';
import { openDrive } from '../../sim/SimEngine';
import type { ProjectStore } from '../../store';
import type { ModelService } from '../ModelService';
import type { InferenceRuntime, InferenceSession } from './InferenceRuntime';

/** Time the robot is given to settle on its feet, holding the pose it is built in, before the policy takes over. */
const SETTLE_S = 0.5;
/** The longest stretch the engine is advanced in one go. */
const CHUNK_S = 0.1;
/** How often the body's place is kept for its path. */
const PATH_S = 0.1;

const median = (values: number[]): number => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
const heading = ([x, y, z, w]: DriveFrame['quaternion']): number => Math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z));

/**
 * A policy played on the robot in the studio's own physics (package AI3): the robot stands on the ground as it is
 * built, and at the policy's own rate it is fed what a controller on the robot would sense and its answer is where
 * the servos are sent. Robot Studio makes no decision of the policy's: it carries numbers between the engine and
 * the runtime, by the wiring the policy's exporter wrote. Nothing of it touches the project.
 */
export class PolicyPlayer {
  private last = new Map<string, PolicyRun>();
  /** The policy that drives the robot in control mode right now, and what it is told. */
  private flying: { model: string; command: PolicyCommand } | null = null;
  /** Counts what was asked of the live drive: an ask that is still loading its model gives way to a newer one. */
  private asked = 0;

  constructor(
    private readonly store: ProjectStore,
    private readonly models: ModelService,
    private readonly jobs: Jobs,
    private readonly runtimes: InferenceRuntime[],
    /** The robot as the engine simulates it (the physics analysis's own model, with the kernel's shapes). */
    private readonly mjcf: (project: Project, lookup: ModuleLookup) => Promise<Mjcf>,
  ) {}

  private fileOf(model: AiModel, path = model.main): string {
    return join(this.models.dir(model.id), ...path.split('/'));
  }

  /** The last time this model was played in this session. */
  of(ref: string): { result?: PolicyRun; running: boolean } {
    const model = aiModelOf(this.store.project, ref);
    const result = this.last.get(this.fileOf(model));
    return { ...(result ? { result } : {}), running: this.jobs.list.some((job) => job.key === `ai.play:${model.id}`) };
  }

  /** What a fed-back input starts from: the values its exporter wrote beside the model, by the input's name. */
  private initial(model: AiModel): Record<string, number[]> {
    const name = model.wiring?.initial;
    const file = name && model.files.some((f) => f.path === name) ? this.fileOf(model, name) : null;
    if (!file || !existsSync(file)) return {};
    const fd = openSync(file, 'r');
    try {
      const values = safetensorsValues({
        size: statSync(file).size,
        read(offset, length) {
          const out = Buffer.allocUnsafe(length);
          return out.subarray(0, readSync(fd, out, 0, length, offset));
        },
      });
      // The exporter names a tensor "model/input".
      return Object.fromEntries(Object.entries(values).map(([key, numbers]) => [key.split('/').pop()!, numbers]));
    } catch {
      return {}; // not a file of values: the input starts from zeros
    } finally {
      closeSync(fd);
    }
  }

  /** Everything a policy needs before it can move this robot — or why it cannot, in words. */
  private ready(ref: string) {
    const { project, lookup } = this.store;
    const model = aiModelOf(project, ref);
    const rest = atRest(project, lookup);
    const plan = planPolicy(rest, model);
    const runtime = this.runtimes.find((r) => r.formats.includes(model.format));
    if (!runtime) throw new Error(`${model.name} is ${AI_FORMAT_INFO[model.format].label}, which Robot Studio cannot run here.`);
    const state = runtime.state();
    if (!state.installed) throw new Error(state.problem ?? `${runtime.name} is not installed.`);
    const file = this.fileOf(model);
    if (!existsSync(file)) throw new Error(`${model.main} of ${model.name} is not on this computer.`);
    return { model, rest, lookup, plan, runtime, file };
  }

  /** The robot as the engine simulates it — refused when the policy moves a joint that nothing drives there. */
  private async robot(model: AiModel, plan: PolicyPlan, rest: Project, lookup: ModuleLookup): Promise<Mjcf> {
    const robot = await this.mjcf(rest, lookup);
    const driven = new Set(robot.joints.filter((j) => j.stall_Nm !== undefined).map((j) => j.id));
    const loose = Object.entries(plan.joints).filter(([, j]) => !driven.has(j.id));
    if (loose.length) throw new Error(`${model.name} moves ${loose.map(([name]) => name).slice(0, 8).join(', ')}, which ${loose.length === 1 ? 'has' : 'have'} no actuator on this robot (or ${loose.length === 1 ? 'is' : 'are'} left out of the physics model): there is nothing for the policy to move there.`);
    return robot;
  }

  /** What the policy's fed-back inputs start from; refused when the wiring names an input the model does not have. */
  private feedback(model: AiModel, plan: PolicyPlan, session: InferenceSession): Record<string, number[]> {
    const sizes = Object.fromEntries(session.inputs.map((i) => [i.name, i.shape.reduce((a, b) => a * b, 1)]));
    const missing = plan.wiring.inputs.filter((t) => !(t.name in sizes));
    if (missing.length) throw new Error(`The wiring of ${model.name} names ${missing.map((t) => `"${t.name}"`).join(', ')}, which ${missing.length === 1 ? 'is' : 'are'} no input of ${model.main}: the description beside it is of another model.`);
    return { ...emptyFeedback(plan, sizes), ...this.initial(model) };
  }

  /**
   * Lets a policy drive the robot of control mode (the live drive a window watches): from now on it is asked, at its
   * own rate, where the servos go, and told `raw` (a command; nothing: stand). `steer` tells it something else.
   */
  async fly(drive: DriveService, ref: string, raw: unknown): Promise<{ model: string; name: string; rate_Hz: number; command: PolicyCommand }> {
    const mine = ++this.asked;
    const { model, rest, lookup, plan, runtime, file } = this.ready(ref);
    const told = { model: model.id, command: normalizePlay(raw).command };
    await this.robot(model, plan, rest, lookup);
    const session = await runtime.open(file);
    try {
      if (mine !== this.asked) throw new Error('Something else was asked of the drive meanwhile.');
      let fed = this.feedback(model, plan, session);
      await drive.fly({
        step_s: plan.step_s,
        next: async (frame) => {
          const answer = act(plan, await session.run(observe(plan, frame, frame.motion!, told.command, fed)));
          fed = answer.fed;
          return answer.targets;
        },
        close: () => {
          session.close();
          if (this.flying === told) this.flying = null;
        },
      });
    } catch (e) {
      session.close();
      throw e;
    }
    this.flying = told;
    return { model: model.id, name: model.name, rate_Hz: plan.wiring.rate_Hz, command: told.command };
  }

  /** Gives the joints back to whoever sets the drive's targets. */
  release(drive: DriveService): Promise<void> {
    this.asked++;
    return drive.fly(null);
  }

  /** Tells the policy that drives the robot another command. */
  steer(raw: unknown): PolicyCommand {
    if (!this.flying) throw new Error('No policy is driving the robot.');
    return (this.flying.command = normalizePlay(raw).command);
  }

  async simulate(ref: string, raw: unknown): Promise<PolicyRun> {
    const { seconds, command } = normalizePlay(raw);
    const { model, rest, lookup, plan, runtime, file } = this.ready(ref);

    return this.jobs.run({ key: `ai.play:${model.id}`, label: `Playing ${model.name} in the physics`, place: 'ai', cancellable: true }, async (job) => {
      const robot = await this.robot(model, plan, rest, lookup);
      job.progress(null, 'Loading the policy');
      const session = await runtime.open(file);
      let drive;
      try {
        drive = await openDrive(robot);
        let fed = this.feedback(model, plan, session);
        let targets: Record<string, number> = {};

        let now = drive.advance(0, targets, null, true);
        for (let t = 0; t < SETTLE_S; t += CHUNK_S) now = drive.advance(CHUNK_S, targets, null, true);
        const start = now;
        const h0 = heading(start.quaternion);
        let [tilt, load, turned, along, across] = [now.tilt, now.load, 0, 0, 0];
        const path: [number, number][] = [[0, 0]];
        const times: number[] = [];
        const steps = Math.round(seconds / plan.step_s);
        const every = Math.max(1, Math.round(PATH_S / plan.step_s));
        let calls = 0;
        for (; calls < steps && !now.fell; calls++) {
          job.check();
          const before = now;
          const asked = performance.now();
          const answer = await session.run(observe(plan, now, now.motion!, command, fed));
          times.push(performance.now() - asked);
          ({ targets, fed } = act(plan, answer));
          for (let left = plan.step_s; left > 1e-9; left -= CHUNK_S) now = drive.advance(Math.min(left, CHUNK_S), targets, null, true);
          tilt = Math.max(tilt, now.tilt);
          load = Math.max(load, now.load);
          // What it did, step by step, along and across where it was heading then — a robot that turns still walks "forward".
          const [h, dx, dy] = [heading(before.quaternion), now.position[0] - before.position[0], now.position[1] - before.position[1]];
          along += dx * Math.cos(h) + dy * Math.sin(h);
          across += -dx * Math.sin(h) + dy * Math.cos(h);
          turned += ((heading(now.quaternion) - h + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
          if ((calls + 1) % every === 0 && path.length < 800) {
            const [px, py] = [now.position[0] - start.position[0], now.position[1] - start.position[1]];
            path.push([Math.round(px * Math.cos(h0) + py * Math.sin(h0)), Math.round(-px * Math.sin(h0) + py * Math.cos(h0))]);
          }
          if (calls % Math.max(1, Math.round(plan.wiring.rate_Hz / 4)) === 0) job.progress(calls / steps, `${(calls * plan.step_s).toFixed(1)} of ${seconds} s`);
        }
        const went = travelled(start, now);
        const lasted = Math.max(calls * plan.step_s, 1e-9);
        const round = (value: number, digits: number) => Math.round(value * 10 ** digits) / 10 ** digits;
        const result: PolicyRun = {
          at: new Date().toISOString(),
          model: model.id,
          rate_Hz: plan.wiring.rate_Hz,
          command,
          ...went,
          turned_deg: round((turned * 180) / Math.PI, 1), // counted turn by turn: more than half a turn is still told
          speed: { forward_m_s: round(along / 1000 / lasted, 4), left_m_s: round(across / 1000 / lasted, 4), turn_rad_s: round(turned / lasted, 4) },
          tilt_max_deg: tilt,
          peak_load_pct: load,
          fell: now.fell,
          calls,
          call_ms: round(median(times), 4),
          path,
          notes: drive.notes,
        };
        this.last.set(file, result);
        return result;
      } finally {
        drive?.close();
        session.close();
      }
    });
  }
}
