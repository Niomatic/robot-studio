import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync, type WriteStream } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';
import type { AiTask } from '@core/ai/types';
import { checkedRun, normalizeRecipe, runFolder, runIdFor, thinned, trainerOf, trainerSpecs, withPoint, type LiveRun, type TrainerSpec, type TrainingRun } from '@core/ai/training';
import type { ProjectTask, TrainerDriver, TrainerRun, TrainStep } from '../addons/host';
import type { ModelService } from '../ai/ModelService';
import { isJobAbort, type JobContext, type Jobs } from '../jobs/Jobs';
import { killTree } from '../python/hosted';
import type { ProjectStore } from '../store';

/** A trainer as the window and agents are told of it: what it is, and whether this computer can train with it now. */
export interface TrainerState extends TrainerSpec {
  ready: boolean;
  version?: string;
  problem?: string;
}


interface Live extends LiveRun {
  run: TrainingRun;
  project: string;
  /** The run's folder as it was when it started: its project may no longer be the open one when it ends. */
  dir: string;
  lines: string[];
  log: WriteStream;
}

const TAIL = 400;
const READY_MS = 8000;
/** How long a stopped program is given to end with everything it started, before the run lets go of it. */
const STOP_GRACE_MS = 5000;
const ANSI = /\u001b\[[0-9;?]*[A-Za-z]/g;
const TASKS: AiTask[] = ['policy', 'vision', 'language', 'speech', 'other'];

/** The studio's environment with a step's laid over it. On Windows a name is one variable whatever its case (Path, PATH). */
function environment(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const [key, value] of Object.entries(extra)) {
    if (process.platform === 'win32') for (const k of Object.keys(env)) if (k.toLowerCase() === key.toLowerCase()) delete env[k];
    env[key] = value;
  }
  return env;
}

/** A driver's `ready`, which may hang: it gets READY_MS. */
function readiness(driver: TrainerDriver, toolsDir: string): Promise<{ ready: boolean; version?: string; problem?: string }> {
  return Promise.race([driver.ready({ toolsDir }), new Promise<never>((_, reject) => setTimeout(() => reject(new Error('it did not answer')), READY_MS).unref())]);
}

/**
 * Training runs (brief 220, package AI4). Robot Studio trains nothing itself: a trainer — the app's own script trainer,
 * or one an add-on brings — names the programs of a run, one after the other; this starts each, keeps what it prints in
 * the run's log, reads its progress through the trainer, can stop it with everything it started, and — when the run
 * made a model — brings that model into the project. The record of a run is project data; while it runs, how far it
 * is lives here.
 *
 * Events: "change" (a run started, moved on or ended).
 */
export class TrainingService extends EventEmitter {
  private live = new Map<string, Live>();
  private opened = '';

  constructor(
    private readonly store: ProjectStore,
    private readonly models: ModelService,
    private readonly jobs: Jobs,
    /** The trainers in effect, with the code that drives each: the app's own and those of the added add-ons. */
    private readonly drivers: () => TrainerDriver[],
    private readonly toolsDir: string,
    /** The project's learning tasks (package AI5): a recipe field of kind "task" names one, made ready here before its run. */
    private readonly tasks?: { prepare(id: string): Promise<ProjectTask>; trainerOf(id: string): string },
  ) {
    super();
    this.opened = store.project.id;
    this.adopt();
    // A run that ended while another project was open left its record beside its log: taken in when its project is back.
    store.on('project', () => {
      if (store.project.id === this.opened) return;
      this.opened = store.project.id;
      this.adopt();
      this.emit('change');
    });
  }

  dir(id: string): string {
    return join(this.store.folderPath, ...runFolder(id).split('/'));
  }

  /** The trainers in effect, each with whether this computer can train with it. */
  async trainers(): Promise<TrainerState[]> {
    const drivers = this.drivers();
    return Promise.all(
      trainerSpecs().map(async (spec): Promise<TrainerState> => {
        const driver = drivers.find((d) => d.id === spec.id);
        if (!driver) return { ...spec, ready: false, problem: 'Its add-on is not running.' };
        try {
          const state = await readiness(driver, this.toolsDir);
          return { ...spec, ready: state.ready === true, ...(state.version ? { version: String(state.version).slice(0, 40) } : {}), ...(state.problem ? { problem: String(state.problem).slice(0, 600) } : {}) };
        } catch (e) {
          return { ...spec, ready: false, problem: `${spec.name} could not say whether it is ready: ${(e as Error).message}` };
        }
      }),
    );
  }

  /** The runs of the open project that have a program behind them right now. */
  get running(): LiveRun[] {
    return [...this.live.values()].filter((l) => l.project === this.store.project.id).map(({ id, doing, progress, curves }) => ({ id, doing, ...(progress ? { progress } : {}), curves }));
  }

  /** One run as it stands — the record, with how far it is when it is running — and the end of its log. */
  of(id: string, lines = 60): { run: TrainingRun; live: boolean; doing?: string; log: string[] } {
    const run = this.store.project.aiRuns?.find((r) => r.id === id || r.name === id);
    if (!run) throw new Error(`There is no training run "${id}".${this.store.project.aiRuns?.length ? ` The runs: ${this.store.project.aiRuns.map((r) => r.id).join(', ')}.` : ''}`);
    const live = this.live.get(run.id);
    const most = Math.max(0, Math.min(TAIL, Math.round(Number.isFinite(lines) ? lines : 60)));
    if (live && live.project === this.store.project.id) return { run: { ...run, ...(live.progress ? { progress: live.progress } : {}), curves: live.curves }, live: true, doing: live.doing, log: most ? live.lines.slice(-most) : [] };
    return { run, live: false, log: this.tail(run.id, most) };
  }

  private tail(id: string, lines: number): string[] {
    const file = join(this.dir(id), 'log.txt');
    if (!lines || !existsSync(file)) return [];
    // shortcut: the whole log is read for its last lines; a log of many megabytes should be read from its end.
    return readFileSync(file, 'utf8').split('\n').filter(Boolean).slice(-lines);
  }

  /**
   * Starts a run: checks the recipe against its trainer, makes the run's folder, records it and starts its first
   * program. Resolves as soon as it is under way; follow it with `of`.
   */
  async start(raw: { name?: unknown; trainer?: unknown; recipe?: unknown }, origin: string): Promise<TrainingRun> {
    const project = this.store.project.id;
    const folder = this.store.folderPath;
    const checkProject = () => {
      if (this.store.project.id !== project || this.store.folderPath !== folder) throw new Error('The open project changed while preparing training. Review the run again.');
    };
    const spec = trainerOf(String(raw?.trainer ?? ''));
    const driver = this.drivers().find((d) => d.id === spec.id);
    if (!driver) throw new Error(`${spec.name} is not running: its add-on did not load (Settings → Add-ons).`);
    const recipe = normalizeRecipe(spec, raw.recipe);
    // A field that names a learning task of the project: the task is made ready (its robot written again if the design changed) and handed to the trainer.
    let task: ProjectTask | undefined;
    for (const field of spec.fields.filter((f) => f.kind === 'task' && recipe[f.key] !== undefined)) {
      if (!this.tasks) throw new Error('Learning tasks are not available here.');
      const id = String(recipe[field.key]);
      if (this.tasks.trainerOf(id) !== spec.id) throw new Error(`The learning task "${id}" was written for another trainer (${this.tasks.trainerOf(id)}), not ${spec.name}.`);
      task = await this.tasks.prepare(id);
      checkProject();
      recipe[field.key] = task.id;
    }
    const ready = await readiness(driver, this.toolsDir).catch((e: Error) => ({ ready: false, problem: `${spec.name} could not say whether it is ready: ${e.message}` }));
    checkProject();
    if (!ready.ready) throw new Error(ready.problem ?? `${spec.name} is not ready on this computer.`);
    const name = (typeof raw.name === 'string' ? raw.name.trim().replace(/\s+/g, ' ').slice(0, 80) : '') || `${spec.name} run`;
    // A run's folder is never written over: one a removed run left on this computer keeps its id taken.
    const runsDir = join(this.store.folderPath, ...runFolder('x').split('/').slice(0, -1));
    const left = existsSync(runsDir) ? readdirSync(runsDir) : [];
    const id = runIdFor(name, [...(this.store.project.aiRuns ?? []).map((r) => r.id), ...left]);
    const dir = this.dir(id);
    mkdirSync(dir, { recursive: true });
    let session: TrainerRun;
    try {
      session = await driver.open({ recipe, dir, toolsDir: this.toolsDir, name, ...(task ? { task } : {}) });
      checkProject();
    } catch (e) {
      rmSync(dir, { recursive: true, force: true }); // made just now, empty
      throw e;
    }
    const run = checkedRun({ id, name, trainer: spec.id, recipe, status: 'running', startedAt: new Date().toISOString(), machine: cpus()[0]?.model.trim() });
    this.store.dispatch({ type: 'ai.run.set', run }, origin);
    const live: Live = { id, doing: 'Starting', curves: {}, run, project: this.store.project.id, dir, lines: [], log: createWriteStream(join(dir, 'log.txt'), { flags: 'a' }) };
    this.live.set(id, live);
    this.emit('change');
    void this.jobs
      .run({ key: `ai.train:${id}`, label: `Training ${name}`, place: 'ai', cancellable: true }, (job) => this.carry(live, session, job, origin))
      .catch(() => undefined);
    return run;
  }

  /** Stops a run with everything it started. What it wrote so far stays in its folder. */
  stop(id: string): { stopping: string } {
    const live = this.live.get(this.of(id, 0).run.id);
    if (!live) throw new Error(`The run "${id}" is not running.`);
    const job = this.jobs.list.find((j) => j.key === `ai.train:${live.id}`);
    if (!job || !this.jobs.cancel(job.id)) throw new Error(`The run "${id}" could not be stopped: it is ending by itself.`);
    return { stopping: live.id };
  }

  /** Takes a run's record out of the project; with `files`, its folder on this computer too. */
  remove(id: string, origin: string, files = false): Record<string, unknown> {
    const { run, live } = this.of(id, 0);
    if (live) throw new Error(`${run.name} is running: stop it first.`);
    const result = this.store.dispatch({ type: 'ai.run.remove', id: run.id }, origin);
    if (files) rmSync(this.dir(run.id), { recursive: true, force: true });
    this.emit('change');
    return { ...result, folder: files ? 'deleted' : `${runFolder(run.id)} is left on this computer` };
  }

  private say(live: Live, line: string): void {
    live.log.write(`${line}\n`);
    live.lines.push(line);
    if (live.lines.length > TAIL) live.lines.splice(0, live.lines.length - TAIL);
  }

  /** One program of a run, to its end: its exit code. Every line it prints goes to the log and to the trainer. */
  private exec(live: Live, step: TrainStep, session: TrainerRun, job: JobContext): Promise<number | null> {
    return new Promise((resolve, reject) => {
      const child = spawn(step.program, step.args, { cwd: step.cwd, env: environment(step.env), stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
      let over = false;
      const finish = (code: number | null) => {
        if (over) return;
        over = true;
        job.signal.removeEventListener('abort', stop);
        resolve(code);
      };
      const stop = () => {
        killTree(child);
        // Something it started may outlive it and hold its output open: the run is not held by that. Asked once more, then let go.
        setTimeout(() => {
          if (over) return;
          killTree(child);
          child.stdout?.destroy();
          child.stderr?.destroy();
          finish(null);
        }, STOP_GRACE_MS).unref();
      };
      job.signal.addEventListener('abort', stop, { once: true });
      // Stopped in the moment between two programs: this one is ended as soon as it has begun.
      if (job.signal.aborted) stop();
      let told = 0;
      const take = (line: string) => {
        const text = line.replace(ANSI, '').trimEnd();
        if (!text.trim()) return;
        this.say(live, text);
        let event;
        try {
          event = session.read?.(text);
        } catch {
          event = undefined; // a line the trainer cannot read is a line of the log, nothing more
        }
        if (!event) return;
        if (typeof event.step === 'number' && Number.isFinite(event.step)) live.progress = { step: event.step, ...(typeof event.of === 'number' && event.of > 0 ? { of: event.of } : live.progress?.of ? { of: live.progress.of } : {}) };
        if (event.metrics && live.progress) live.curves = withPoint(live.curves, live.progress.step, event.metrics);
        if (Date.now() - told < 250) return;
        told = Date.now();
        job.progress(live.progress?.of ? Math.min(1, live.progress.step / live.progress.of) : null, `${live.doing}${live.progress ? ` — ${live.progress.step}${live.progress.of ? ` of ${live.progress.of}` : ''}` : ''}`);
        this.emit('change');
      };
      for (const stream of [child.stdout!, child.stderr!]) {
        let rest = '';
        stream.setEncoding('utf8');
        stream.on('data', (chunk: string) => {
          const lines = (rest + chunk).split(/\r\n|\n|\r/);
          rest = lines.pop() ?? '';
          lines.forEach(take);
        });
        stream.on('end', () => rest && take(rest));
      }
      child.on('error', (e) => {
        over = true;
        job.signal.removeEventListener('abort', stop);
        reject(new Error(`${step.program} could not be started: ${e.message}`));
      });
      child.on('close', (code) => finish(code));
    });
  }

  private async carry(live: Live, session: TrainerRun, job: JobContext, origin: string): Promise<void> {
    const end: Partial<TrainingRun> = {};
    try {
      for (;;) {
        job.check();
        const step = await session.next();
        if (!step) break;
        live.doing = String(step.label).slice(0, 80) || 'Running';
        this.say(live, `── ${live.doing}: ${step.program} ${step.args.join(' ')}`);
        job.progress(null, live.doing);
        this.emit('change');
        const code = await this.exec(live, step, session, job);
        job.check();
        if (code !== 0) throw new Error(`${live.doing} ended with code ${code}. Its last lines: ${live.lines.slice(-4).join(' · ').slice(0, 400)}`);
      }
      live.doing = 'Bringing its model in';
      this.emit('change');
      const result = await session.result();
      end.status = 'finished';
      if (result?.note) end.message = String(result.note).slice(0, 600);
      const made = result?.model?.folder ?? result?.model?.file;
      if (made && this.store.project.id === live.project) {
        if (!existsSync(made)) throw new Error(`It ended, but the model it was to leave is not there: ${made}.`);
        const task = TASKS.includes(result!.model!.task as AiTask) ? (result!.model!.task as AiTask) : 'policy';
        const files = statSync(made).isDirectory() ? { folder: made } : { files: [{ from: made }] };
        const model = await this.models.add({ name: String(result!.model!.name ?? live.run.name).slice(0, 80), task, ...files, description: `Made by the training run ${live.run.name} (${live.run.trainer}).` }, origin);
        end.model = String(model.id);
      } else if (made) {
        end.message = `Its model is in ${made}: bring it in with Add a model.`;
      }
    } catch (e) {
      const stopped = isJobAbort(e) || job.signal.aborted;
      end.status = stopped ? 'stopped' : 'failed';
      end.message = stopped ? 'Stopped before it was done.' : (e as Error).message.slice(0, 600);
      this.say(live, `── ${end.message}`);
    }
    const curves = Object.fromEntries(Object.entries(live.curves).map(([name, curve]) => [name, thinned(curve)]));
    const run = checkedRun({ ...live.run, ...end, endedAt: new Date().toISOString(), ...(live.progress ? { progress: live.progress } : {}), ...(Object.keys(curves).length ? { curves } : {}) });
    await new Promise<void>((resolve) => live.log.end(resolve));
    this.live.delete(live.id);
    // The record goes beside the log as well: a run that ends while another project is open is taken in from there.
    writeFileSync(join(live.dir, 'run.json'), `${JSON.stringify(run, null, 2)}\n`);
    if (this.store.project.id === live.project) this.record(run, origin);
    this.emit('change');
  }

  private record(run: TrainingRun, origin: string): void {
    try {
      this.store.dispatch({ type: 'ai.run.set', run }, origin);
    } catch {
      // The model it names is gone, or the project has no room: the run is kept without what cannot be kept.
      const { model: _model, ...rest } = run;
      try {
        this.store.dispatch({ type: 'ai.run.set', run: rest }, origin);
      } catch {
        /* its record stays beside its log */
      }
    }
  }

  /** Runs the project says are running, with no program behind them, whose end was written beside their log. */
  private adopt(): void {
    for (const run of this.store.project.aiRuns ?? []) {
      if (run.status !== 'running' || this.live.has(run.id)) continue;
      const file = join(this.dir(run.id), 'run.json');
      if (!existsSync(file)) continue;
      try {
        const ended = checkedRun(JSON.parse(readFileSync(file, 'utf8')));
        if (ended.id === run.id && ended.status !== 'running') this.record(ended, 'training');
      } catch {
        /* not a record: the run stays as it is told */
      }
    }
  }
}
