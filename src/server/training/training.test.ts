import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { normalizeTrainerSpec, readReport, setAddonTrainers, type TrainingRun } from '@core/ai/training';
import { linearPolicyOnnx } from '@core/testing/onnx';
import type { TrainerDriver } from '../addons/host';
import { ModelService } from '../ai/ModelService';
import { Jobs } from '../jobs/Jobs';
import type { McpContext, ToolRegistrar } from '../mcp';
import { registerTrainingTools } from '../mcp/trainingTools';
import { ProjectStore } from '../store';
import { createScriptTrainer } from './scriptTrainer';
import { TrainingService } from './TrainingService';

/**
 * Training runs (package AI4) with a stand-in trainer whose programs are small Node scripts: they print report lines,
 * write a model, fail, or start a child of their own and wait — so starting, following, finishing, bringing the model
 * in, failing, stopping a whole tree and taking a record back in are all done for real, without a GPU.
 */

let dataDir: string;
let work: string;
let store: ProjectStore;
let models: ModelService;
let jobs: Jobs;
let service: TrainingService;

const NODE = process.execPath;
const STAND_IN = normalizeTrainerSpec({
  id: 'stand-in',
  name: 'Stand-in',
  what: 'Node scripts that act as a trainer.',
  makes: 'A policy.',
  fields: [{ key: 'script', label: 'Script', kind: 'choice', required: true, choices: ['train', 'fail', 'hang'].map((value) => ({ value, label: value })) }],
});

/** The stand-in: one program, a script of `work`; it reads the script protocol and leaves out/ as the model. */
const standIn: TrainerDriver = {
  id: 'stand-in',
  ready: async () => ({ ready: true, version: '0.0.1' }),
  open: (job) => {
    let given = false;
    return {
      next: () => (given ? undefined : ((given = true), { label: 'Training', program: NODE, args: [join(work, `${job.recipe.script}.mjs`), job.dir], cwd: work, env: { STAND_IN: '1' } })),
      read: (line) => readReport(line),
      result: () => ({ model: { folder: join(job.dir, 'out'), name: `${job.name} policy`, task: 'policy' } }),
    };
  },
};

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

async function until(done: () => boolean, ms = 30_000, what = 'It'): Promise<void> {
  for (const end = Date.now() + ms; !done(); await new Promise((r) => setTimeout(r, 50))) if (Date.now() > end) throw new Error(`${what} did not happen in time.`);
}
const runOf = (id: string): TrainingRun => store.project.aiRuns!.find((r) => r.id === id)!;
const ended = (id: string) => until(() => runOf(id)?.status !== 'running' && !service.running.some((r) => r.id === id), 30_000, `The end of ${id}`);

beforeAll(() => {
  dataDir = mkdtempSync(join(tmpdir(), 'robot-studio-train-'));
  work = join(dataDir, 'work');
  mkdirSync(work, { recursive: true });
  writeFileSync(join(work, 'policy.onnx'), linearPolicyOnnx());
  writeFileSync(
    join(work, 'train.mjs'),
    [
      "import { copyFileSync, mkdirSync } from 'node:fs';",
      "import { join } from 'node:path';",
      'const dir = process.argv[2];',
      "console.log('Starting, env', process.env.STAND_IN);",
      'for (let i = 1; i <= 4; i++) {',
      '  console.log(JSON.stringify({ step: i, of: 4, "Mean reward": i * 0.5, loss: 1 / i }));',
      '  await new Promise((r) => setTimeout(r, 30));',
      '}',
      "mkdirSync(join(dir, 'out'), { recursive: true });",
      "copyFileSync(join(process.cwd(), 'policy.onnx'), join(dir, 'out', 'policy.onnx'));",
      "console.error('done on stderr');",
    ].join('\n'),
  );
  writeFileSync(join(work, 'fail.mjs'), "console.log(JSON.stringify({ step: 1, of: 9 }));\nconsole.error('CUDA out of memory');\nprocess.exit(3);\n");
  writeFileSync(
    join(work, 'hang.mjs'),
    [
      "import { spawn } from 'node:child_process';",
      "import { writeFileSync } from 'node:fs';",
      "import { join } from 'node:path';",
      "const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });",
      "writeFileSync(join(process.argv[2], 'pids.json'), JSON.stringify([process.pid, child.pid]));",
      "console.log(JSON.stringify({ step: 1, of: 100 }));",
      'setInterval(() => {}, 1000);',
    ].join('\n'),
  );
  writeFileSync(join(work, 'script.py.mjs'), "console.log(JSON.stringify({ step: 1, of: 2, accuracy: 0.5 }));\nconsole.log(JSON.stringify({ step: 2, of: 2, accuracy: 0.75 }));\nimport { copyFileSync } from 'node:fs';\ncopyFileSync('policy.onnx', 'made.onnx');\n");
  store = new ProjectStore(dataDir);
  store.newProject('Trainer Bot', 'test');
  models = new ModelService(store);
  jobs = new Jobs();
  setAddonTrainers([STAND_IN]);
  const scriptTrainer = createScriptTrainer();
  service = new TrainingService(store, models, jobs, () => [scriptTrainer, standIn], join(dataDir, 'tools'));
});

afterAll(() => {
  setAddonTrainers([]);
  // A process just ended may still hold its folder for a moment on Windows.
  rmSync(dataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});

describe('a training run', { timeout: 40_000 }, () => {
  it('says which trainers there are, the app\'s own first', async () => {
    const trainers = await service.trainers();
    expect(trainers.map((t) => [t.id, t.ready])).toEqual([['script', true], ['stand-in', true]]);
    expect(trainers[1]!.version).toBe('0.0.1');
  });

  it('is started, followed as it reports, finished, and its model brought into the project', async () => {
    const changes: number[] = [];
    service.on('change', () => changes.push(Date.now()));
    const run = await service.start({ name: 'First walk', trainer: 'stand-in', recipe: { script: 'train' } }, 'test');
    expect(run).toMatchObject({ id: 'first-walk', status: 'running', trainer: 'stand-in' });
    expect(runOf('first-walk').status).toBe('running');
    expect(jobs.list.some((j) => j.key === 'ai.train:first-walk' && j.cancellable)).toBe(true);
    await ended('first-walk');
    const done = runOf('first-walk');
    expect(done).toMatchObject({ status: 'finished', progress: { step: 4, of: 4 }, model: 'first-walk-policy' });
    expect(done.curves!['Mean reward']).toEqual([[1, 0.5], [2, 1], [3, 1.5], [4, 2]]);
    expect(store.project.aiModels!.find((m) => m.id === 'first-walk-policy')).toMatchObject({ task: 'policy', format: 'onnx' });
    const log = readFileSync(join(service.dir('first-walk'), 'log.txt'), 'utf8');
    expect(log).toContain('Starting, env 1');
    expect(log).toContain('done on stderr');
    expect(JSON.parse(readFileSync(join(service.dir('first-walk'), 'run.json'), 'utf8'))).toMatchObject({ status: 'finished' });
    expect(changes.length).toBeGreaterThan(1);
    const { log: tail } = service.of('first-walk', 3);
    expect(tail).toHaveLength(3);
  });

  it('fails with the reason and the last lines of its program', async () => {
    await service.start({ name: 'Too big', trainer: 'stand-in', recipe: { script: 'fail' } }, 'test');
    await ended('too-big');
    expect(runOf('too-big')).toMatchObject({ status: 'failed', progress: { step: 1, of: 9 } });
    expect(runOf('too-big').message).toMatch(/Training ended with code 3.*CUDA out of memory/);
    expect(runOf('too-big').model).toBeUndefined();
  });

  it('is stopped with everything it started', async () => {
    await service.start({ name: 'Forever', trainer: 'stand-in', recipe: { script: 'hang' } }, 'test');
    const pids = join(service.dir('forever'), 'pids.json');
    await until(() => existsSync(pids) && service.running.some((r) => r.id === 'forever' && r.progress?.step === 1), 30_000, 'The first report');
    const [parent, child] = JSON.parse(readFileSync(pids, 'utf8')) as number[];
    expect(alive(parent!) && alive(child!)).toBe(true);
    expect(() => service.remove('forever', 'test')).toThrow(/is running: stop it first/);
    expect(service.stop('forever')).toEqual({ stopping: 'forever' });
    await ended('forever');
    expect(runOf('forever')).toMatchObject({ status: 'stopped', message: 'Stopped before it was done.' });
    await until(() => !alive(parent!) && !alive(child!), 10_000, 'The end of the whole tree');
    expect(() => service.stop('forever')).toThrow(/is not running/);
  }, 40_000);

  it('refuses a recipe its trainer does not take, before anything is made', async () => {
    await expect(service.start({ trainer: 'stand-in', recipe: { script: 'dance' } }, 'test')).rejects.toThrow(/one of: train, fail, hang/);
    await expect(service.start({ trainer: 'nobody', recipe: {} }, 'test')).rejects.toThrow(/There is no trainer "nobody"/);
  });

  it('abandons setup when another project opens before the trainer returns', async () => {
    const switched = new ProjectStore(join(dataDir, 'switch-run'));
    switched.newProject('Original', 'test');
    const original = switched.folderPath;
    let release!: () => void;
    let ready!: () => void;
    const wait = new Promise<void>((resolve) => { release = resolve; });
    const opened = new Promise<void>((resolve) => { ready = resolve; });
    const delayed = { ...standIn, open: async (job: Parameters<TrainerDriver['open']>[0]) => {
      ready();
      await wait;
      return standIn.open(job);
    } };
    const guarded = new TrainingService(switched, new ModelService(switched), new Jobs(), () => [delayed], work);
    const starting = guarded.start({ name: 'Delayed run', trainer: delayed.id, recipe: { script: 'train' } }, 'test');
    const rejected = expect(starting).rejects.toThrow(/project changed while preparing training/);
    await opened;
    switched.newProject('Replacement', 'test');
    release();
    await rejected;
    expect(switched.project.aiRuns ?? []).toEqual([]);
    expect(guarded.running).toEqual([]);
    expect(existsSync(join(original, 'ai', 'runs', 'delayed-run'))).toBe(false);
    expect(existsSync(guarded.dir('delayed-run'))).toBe(false);
  });

  it('never writes over a folder a removed run left behind', async () => {
    expect(service.remove('too-big', 'test')).toMatchObject({ folder: 'ai/runs/too-big is left on this computer' });
    expect(existsSync(service.dir('too-big'))).toBe(true);
    const again = await service.start({ name: 'Too big', trainer: 'stand-in', recipe: { script: 'fail' } }, 'test');
    expect(again.id).toBe('too-big-2');
    await ended('too-big-2');
    expect(readFileSync(join(service.dir('too-big'), 'log.txt'), 'utf8')).toContain('CUDA out of memory');
    service.remove('too-big-2', 'test', true);
    expect(existsSync(service.dir('too-big-2'))).toBe(false);
  });

  it('takes in the end of a run its record still says is running, from beside its log', () => {
    const run: TrainingRun = { id: 'cut-off', name: 'Cut off', trainer: 'stand-in', recipe: { script: 'train' }, status: 'running', startedAt: new Date().toISOString() };
    store.dispatch({ type: 'ai.run.set', run }, 'test');
    mkdirSync(service.dir('cut-off'), { recursive: true });
    writeFileSync(join(service.dir('cut-off'), 'run.json'), JSON.stringify({ ...run, status: 'finished', endedAt: new Date().toISOString(), progress: { step: 4, of: 4 } }));
    const again = new TrainingService(store, models, jobs, () => [standIn], join(dataDir, 'tools'));
    expect(runOf('cut-off')).toMatchObject({ status: 'finished', progress: { step: 4, of: 4 } });
    expect(again.running).toEqual([]);
  });
});

describe('the script trainer', { timeout: 40_000 }, () => {
  it('uses the selected Python for Python aliases and keeps an explicit executable', async () => {
    const interpreter = { path: join(work, 'python.exe'), version: '3.12.0', source: 'added' as const };
    const trainer = createScriptTrainer(() => ({ interpreter, env: { VIRTUAL_ENV: work } }));
    const job = { name: 'Script', dir: work, toolsDir: work };
    const alias = await trainer.open({ ...job, recipe: { folder: work, command: 'python3 train.py --epochs 3' } });
    expect(await alias.next()).toMatchObject({ program: interpreter.path, args: ['train.py', '--epochs', '3'], env: { VIRTUAL_ENV: work } });
    const explicit = await trainer.open({ ...job, recipe: { folder: work, command: `"${NODE}" train.mjs` } });
    expect(await explicit.next()).toMatchObject({ program: NODE, args: ['train.mjs'], env: { PYTHONUNBUFFERED: '1', PYTHONUTF8: '1' } });
  });

  it('runs a command in its folder, follows its JSON lines and brings in the file it leaves', async () => {
    await service.start({ name: 'My script', trainer: 'script', recipe: { folder: work, command: `"${NODE}" script.py.mjs`, model: 'made.onnx', task: 'vision' } }, 'test');
    await ended('my-script');
    expect(runOf('my-script')).toMatchObject({ status: 'finished', progress: { step: 2, of: 2 }, curves: { accuracy: [[1, 0.5], [2, 0.75]] }, model: 'my-script' });
    expect(store.project.aiModels!.find((m) => m.id === 'my-script')).toMatchObject({ task: 'vision' });
  });

  it('refuses a folder that is not one, a model outside its folder, and an empty command', async () => {
    await expect(service.start({ trainer: 'script', recipe: { folder: 'relative/path', command: 'python x.py' } }, 'test')).rejects.toThrow(/not a folder of this computer/);
    await expect(service.start({ trainer: 'script', recipe: { folder: work, command: 'python x.py', model: '../../secret' } }, 'test')).rejects.toThrow(/inside its folder/);
    await expect(service.start({ trainer: 'script', recipe: { folder: work, command: '""' } }, 'test')).rejects.toThrow(/Give the command/);
  });

  it('fails in words when its program is not on this computer, or leaves no model', async () => {
    await service.start({ name: 'Nothing', trainer: 'script', recipe: { folder: work, command: 'no-such-program-here --x' } }, 'test');
    await ended('nothing');
    expect(runOf('nothing').message).toMatch(/could not be started/);
    await service.start({ name: 'No model', trainer: 'script', recipe: { folder: work, command: `"${NODE}" -e "1"`, model: 'never.onnx' } }, 'test');
    await ended('no-model');
    expect(runOf('no-model')).toMatchObject({ status: 'failed' });
    expect(runOf('no-model').message).toMatch(/is not there/);
  });
});

describe('an agent training (MCP)', { timeout: 40_000 }, () => {
  const asked: { kind: string; title: string; detail: string }[] = [];
  let allow = true;
  const handlers = new Map<string, (args: Record<string, unknown>) => unknown>();
  const call = (name: string, args: Record<string, unknown> = {}) => handlers.get(name)!(args) as any;

  beforeAll(() => {
    const approvals = { require: async (kind: string, title: string, detail: string) => { asked.push({ kind, title, detail }); if (!allow) throw new Error('The person at the window said no.'); } };
    const tool: ToolRegistrar = (name, _options, handler) => { handlers.set(name, handler as (args: Record<string, unknown>) => unknown); };
    registerTrainingTools(tool, { store, approvals } as unknown as McpContext, service);
  });

  it('lists the trainers with their recipes, starts a run only after the person\'s yes, follows and removes it', async () => {
    const { trainers } = await call('list_trainers');
    expect(trainers.map((t: any) => t.id)).toEqual(['script', 'stand-in']);
    expect(trainers[0].fields.map((f: any) => f.key)).toEqual(['folder', 'command', 'model', 'task']);
    allow = false;
    await expect(call('start_training', { trainer: 'stand-in', recipe: { script: 'train' }, name: 'Agent run' })).rejects.toThrow(/said no/);
    expect(asked.at(-1)).toMatchObject({ kind: 'run', title: 'Train Agent run with Stand-in' });
    expect(store.project.aiRuns!.some((r) => r.name === 'Agent run')).toBe(false);
    allow = true;
    const { started } = await call('start_training', { trainer: 'stand-in', recipe: { script: 'train' }, name: 'Agent run' });
    expect(started).toMatchObject({ id: 'agent-run', status: 'running' });
    await ended('agent-run');
    const got = call('get_training_run', { id: 'Agent run', lines: 2 });
    expect(got).toMatchObject({ status: 'finished', progress: '4 of 4', metrics: { 'Mean reward': 2 }, headline: 'Mean reward', model: 'agent-run-policy' });
    expect(got.log).toHaveLength(2);
    expect(call('list_training_runs').runs[0]).toMatchObject({ id: 'agent-run' });
    expect(() => call('stop_training', { id: 'agent-run' })).toThrow(/is not running/);
    expect(call('remove_training_run', { id: 'agent-run' })).toMatchObject({ folder: expect.stringContaining('left on this computer') });
    expect(store.project.aiModels!.some((m) => m.id === 'agent-run-policy')).toBe(true);
  });
});
