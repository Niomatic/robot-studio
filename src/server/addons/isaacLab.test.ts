import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addonManifest } from '@core/addons';
import { normalizeRecipe } from '@core/ai/training';
import type { TrainerDriver, TrainerRun, TrainStep } from './host';

/** The Isaac Lab add-on's own module, plain JavaScript loaded by its path — as the studio loads it. */
interface IsaacLab {
  activate(host: { trainer(driver: TrainerDriver): void }): void;
  rslReader(): { read(line: string): { step?: number; of?: number; metrics?: Record<string, number> } | undefined; state: { root?: string } };
}

const ADDON = join(process.cwd(), 'addons', 'isaac-lab');
const MANIFEST = addonManifest(JSON.parse(readFileSync(join(ADDON, 'addon.json'), 'utf8')));
const lab = (await import(/* @vite-ignore */ pathToFileURL(join(ADDON, 'index.mjs')).href)) as IsaacLab;
let driver!: TrainerDriver;
lab.activate({ trainer: (d) => (driver = d) });

/** What RSL-RL printed in the spike's own H1 run (D:/RS-L0/logs/h1-smoke.log), colour codes already taken out as the studio does. */
const RSL_LINES = [
  '[1/3] Launching simulation',
  '[INFO] Logging experiment in directory: D:\\RS-L0\\projects\\hexapod_h1\\logs\\rsl_rl\\hexapod_h1_walk',
  'Exact experiment name requested from command line: 2026-11-20_15-23-50',
  '\tEnvironment seed      : 42',
  '                             Learning iteration 0/5                              ',
  '                            Total steps: 12288 ',
  '                       Steps per second: 504 ',
  '                        Collection time: 24.080s ',
  '                        Mean value loss: 0.0084',
  '                            Mean reward: -0.07',
  '                    Mean episode length: 10.90',
  '    Episode_Reward/track_lin_vel_xy_exp: 0.0025',
  '    Metrics/base_velocity/error_vel_yaw: 0.7871',
  '--------------------------------------------------------------------------------',
  '                         Iteration time: 24.36s',
  '                           Time elapsed: 0:00:24',
  '                                    ETA: 0:01:37',
  '################################################################################',
  '                             Learning iteration 1/5                              ',
  '                            Mean reward: -0.12',
];

let dir: string;
let home: string;
let project: string;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'robot-studio-isaaclab-'));
  home = join(dir, 'RS-L0');
  project = join(home, 'projects', 'walker');
  for (const folder of [join(home, 'tools', 'uv'), join(home, 'IsaacLab', '.venv'), join(project, '.venv'), join(project, 'logs', 'rsl_rl', 'walker')]) mkdirSync(folder, { recursive: true });
  writeFileSync(join(home, 'tools', 'uv', process.platform === 'win32' ? 'uv.exe' : 'uv'), '');
  writeFileSync(join(home, 'IsaacLab', 'VERSION'), '3.0.0\n');
  writeFileSync(join(project, '.venv', 'pyvenv.cfg'), `home = ${dirnameOfNode()}\nversion_info = 3.12.5\n`);
  writeFileSync(join(project, 'pyproject.toml'), '[project]\nname = "walker"\n\n[project.optional-dependencies]\nall = ["x"]\nleapp = ["isaaclab-dev[leapp]"]\nvideo = ["isaaclab-dev[video]"]\n\n[tool.uv]\nprerelease = "allow"\nimporters = "not an extra"\n');
});
afterAll(() => {
  delete process.env.ROBOT_STUDIO_ISAACLAB;
  rmSync(dir, { recursive: true, force: true });
});

/** A folder holding an executable named as a Python would be, for pyvenv.cfg's home: the test's own Node stands in. */
function dirnameOfNode(): string {
  const fake = mkdtempSync(join(dir, 'py-'));
  writeFileSync(join(fake, process.platform === 'win32' ? 'python.exe' : 'python3'), '');
  return fake;
}

describe('the Isaac Lab add-on', () => {
  it('declares its trainer as data, and the walk it writes from the robot, for host contract 4', () => {
    expect(MANIFEST).toMatchObject({ id: 'robotstudio.isaac-lab', host: 4, main: 'index.mjs' });
    const spec = MANIFEST.provides.trainers![0]!;
    expect(spec.id).toBe('isaac-lab');
    expect(spec.fields.map((f) => f.key)).toEqual(['learning', 'project', 'task', 'iterations', 'environments', 'physics']);
    expect(spec.fields[0]!.kind).toBe('task');
    expect(spec.kinds!.map((k) => [k.id, k.fields.map((f) => f.key)])).toEqual([['walk', ['top_speed', 'observe_body_velocity']]]);
    expect(spec.fields.find((f) => f.key === 'physics')!.choices!.map((c) => c.value)).toEqual(['newton_mjwarp', 'isaacsim_physx']);
    expect(normalizeRecipe(spec, { project, task: 'HexapodH1-Walk-H1' })).toEqual({ project, task: 'HexapodH1-Walk-H1', iterations: 10, environments: 256, physics: 'newton_mjwarp' });
  });

  it('says what is missing when Isaac Lab is not installed, and its version when it is', async () => {
    process.env.ROBOT_STUDIO_ISAACLAB = join(dir, 'nowhere');
    const missing = await driver.ready({ toolsDir: join(dir, 'tools') });
    expect(missing.ready).toBe(false);
    expect(missing.problem).toMatch(/not installed at .*nowhere: missing uv .*the Isaac Lab clone/);
    delete process.env.ROBOT_STUDIO_ISAACLAB;
    expect(await driver.ready({ toolsDir: join(dir, 'tools') })).toMatchObject({ ready: false, problem: expect.stringContaining(join(dir, 'tools', 'isaac-lab')) });
    process.env.ROBOT_STUDIO_ISAACLAB = home;
    expect(await driver.ready({ toolsDir: join(dir, 'tools') })).toEqual({ ready: true, version: '3.0.0' });
  });

  it('names the training, then the export of its last checkpoint, with one set of extras and uv kept offline', async () => {
    process.env.ROBOT_STUDIO_ISAACLAB = home;
    const runDir = join(dir, 'run-1');
    mkdirSync(runDir);
    const run = (await driver.open({ recipe: { project, task: 'HexapodH1-Walk-H1', iterations: 3, environments: 64, physics: 'newton_mjwarp' }, dir: runDir, toolsDir: join(dir, 'tools'), name: 'Smoke' })) as TrainerRun;
    const train = (await run.next()) as TrainStep;
    expect(train.label).toBe('Training');
    expect(train.program).toBe(join(home, 'tools', 'uv', process.platform === 'win32' ? 'uv.exe' : 'uv'));
    expect(train.cwd).toBe(project);
    expect(train.args.slice(0, 6)).toEqual(['run', '--extra', 'leapp', '--extra', 'video', 'isaaclab']);
    expect(train.args.slice(6)).toEqual(['train', '--rl_library', 'rsl_rl', '--task', 'HexapodH1-Walk-H1', '--num_envs', '64', '--max_iterations', '3', '--run_timestamp', expect.stringMatching(/^\d{4}-\d\d-\d\d_\d\d-\d\d-\d\d_run-1$/), 'physics=newton_mjwarp']);
    expect(train.env).toMatchObject({ UV_OFFLINE: '1', UV_PYTHON_PREFERENCE: 'only-system', UV_PYTHON_DOWNLOADS: 'never', UV_CACHE_DIR: join(home, 'uv-cache'), WARP_CACHE_PATH: join(home, 'warp-cache'), PYTHONUTF8: '1' });
    expect(train.env!.UV_PYTHON).toMatch(/python(3|\.exe)$/);
    // Where it logs is read from what it prints; its checkpoints are written there.
    const stamp = train.args[train.args.indexOf('--run_timestamp') + 1]!;
    const logDir = join(project, 'logs', 'rsl_rl', 'walker', stamp);
    mkdirSync(logDir, { recursive: true });
    for (const n of [0, 2, 10]) writeFileSync(join(logDir, `model_${n}.pt`), '');
    run.read!(`[INFO] Logging experiment in directory: ${join(project, 'logs', 'rsl_rl', 'walker')}`);
    const exp = (await run.next()) as TrainStep;
    expect(exp.label).toBe('Exporting the policy');
    expect(exp.args).toEqual(['run', '--extra', 'leapp', '--extra', 'video', 'isaaclab', 'leapp', 'export', '--rl_library', 'rsl_rl', '--task', 'HexapodH1-Walk-H1', '--checkpoint', join(logDir, 'model_10.pt'), '--export_save_path', join(runDir, 'export'), 'physics=newton_mjwarp']);
    expect(await run.next()).toBeUndefined();
    // LEAPP's bundle: the folder that holds the ONNX, with its YAML beside it.
    expect(() => run.result()).toThrow(/LEAPP wrote no ONNX/);
    mkdirSync(join(runDir, 'export', 'HexapodH1-Walk-H1'), { recursive: true });
    writeFileSync(join(runDir, 'export', 'HexapodH1-Walk-H1', 'HexapodH1-Walk-H1.onnx'), '');
    expect(await run.result()).toMatchObject({ model: { folder: join(runDir, 'export', 'HexapodH1-Walk-H1'), name: 'Smoke policy', task: 'policy' } });
  });

  it('refuses a project that is not one, whose environment is not made, or that cannot export', async () => {
    process.env.ROBOT_STUDIO_ISAACLAB = home;
    const open = (recipe: Record<string, string | number>) => driver.open({ recipe, dir: join(dir, 'run-x'), toolsDir: dir, name: 'x' });
    expect(() => open({})).toThrow(/Name a learning task of the project/);
    expect(() => open({ project: 'relative', task: 'T' })).toThrow(/is not an Isaac Lab project/);
    const bare = join(dir, 'bare');
    mkdirSync(bare);
    writeFileSync(join(bare, 'pyproject.toml'), '[project]\nname = "bare"\n');
    expect(() => open({ project: bare, task: 'T' })).toThrow(/environment is not made.*Robot Studio does not start by itself/);
    mkdirSync(join(bare, '.venv'));
    expect(() => open({ project: bare, task: 'T' })).toThrow(/no "leapp" extra/);
    expect(() => open({ project, task: 'rm -rf /' })).toThrow(/is not a task id/);
  });

  it('reads RSL-RL as it prints: each iteration done of how many, and the numbers of its block', () => {
    const reader = lab.rslReader();
    const events = RSL_LINES.map((line) => reader.read(line)).filter(Boolean);
    expect(reader.state.root).toBe('D:\\RS-L0\\projects\\hexapod_h1\\logs\\rsl_rl\\hexapod_h1_walk');
    expect(events).toEqual([
      { step: 1, of: 5 },
      { metrics: { 'Steps per second': 504 } },
      { metrics: { 'Mean value loss': 0.0084 } },
      { metrics: { 'Mean reward': -0.07 } },
      { metrics: { 'Mean episode length': 10.9 } },
      { metrics: { 'Episode_Reward/track_lin_vel_xy_exp': 0.0025 } },
      { metrics: { 'Metrics/base_velocity/error_vel_yaw': 0.7871 } },
      { step: 2, of: 5 },
      { metrics: { 'Mean reward': -0.12 } },
    ]);
  });
});
