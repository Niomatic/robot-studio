import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ActuatorProfile } from '@core/actuators';
import { addonManifest } from '@core/addons';
import { robotBrief, type RobotBrief } from '@core/ai/robotBrief';
import { normalizeTrainerSpec, setAddonTrainers, type TrainingRun } from '@core/ai/training';
import { atRest } from '@core/drive';
import { joints } from '@core/joints';
import { buildRobotModel } from '@core/robotModel';
import type { ProjectTask, TaskWriteJob, TrainerDriver, TrainStep, WrittenTask } from '../addons/host';
import { ModelService } from '../ai/ModelService';
import { Jobs } from '../jobs/Jobs';
import type { McpContext, ToolRegistrar } from '../mcp';
import { registerTaskTools } from '../mcp/taskTools';
import { ProjectStore } from '../store';
import { TaskService } from './TaskService';
import { TrainingService } from './TrainingService';

/**
 * Learning tasks made from the robot (package AI5): the brief of the shipped Hexapod H1, the Isaac Lab add-on's writer
 * loaded by its path as the studio loads it, the service that writes a task, keeps what was edited, refuses paths that
 * leave it and knows when the design changed, a run of a task handed to its trainer, and the agent's tools.
 */

const ADDON = join(process.cwd(), 'addons', 'isaac-lab');
const MANIFEST = addonManifest(JSON.parse(readFileSync(join(ADDON, 'addon.json'), 'utf8')));
const lab = (await import(/* @vite-ignore */ pathToFileURL(join(ADDON, 'index.mjs')).href)) as { activate(host: { trainer(d: TrainerDriver): void }): void; planTaskRun(job: unknown, home: string): { steps: (() => TrainStep)[] } };
const taskMod = (await import(/* @vite-ignore */ pathToFileURL(join(ADDON, 'task.mjs')).href)) as { writeWalkTask(job: TaskWriteJob): WrittenTask };
let isaac!: TrainerDriver;
lab.activate({ trainer: (d) => (isaac = d) });

let dir: string;
let store: ProjectStore;
let tasks: TaskService;
let brief: RobotBrief;

const servo: ActuatorProfile = {
  mode: 'position', stall_Nm: 2.1, no_load_rad_s: 7, reducer_ratio: 40, rotor_inertia_kg_m2: 0.000002,
  delay_s: 0.02, kp: 24, kd: 0.6, source: { kind: 'identified', reference: 'Synthetic step response fixture' },
};

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'robot-studio-tasks-'));
  store = new ProjectStore(dir);
  store.openCopy(join(process.cwd(), 'samples', 'hexapod'), 'tasks-test');
  const rest = atRest(store.project, store.lookup);
  brief = robotBrief(buildRobotModel(rest, store.lookup), (id) => rest.parts.find((p) => p.id === id)?.moduleId);
  setAddonTrainers(MANIFEST.provides.trainers!);
  // The description without the kernel's shapes says the same names: what the tests need, without building solids.
  tasks = new TaskService(store, async (project, lookup) => buildRobotModel(project, lookup), () => [isaac]);
}, 120_000);

afterAll(() => {
  setAddonTrainers([]);
  rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});

describe('the robot brief', () => {
  it('names Hexapod H1 as its URDF does: 18 joints, six feet, its base', () => {
    const model = buildRobotModel(atRest(store.project, store.lookup), store.lookup);
    expect(brief.joints).toHaveLength(18);
    expect(brief.joints.map((j) => j.name)).toEqual(model.joints.map((j) => j.mj));
    expect(new Set(brief.joints.map((j) => j.label))).toEqual(new Set(joints(store.project).map((m) => m.joint.name)));
    expect(brief.feet).toHaveLength(6);
    expect(brief.aboveFeet).toHaveLength(6);
    expect(brief.base).toBe(model.bodies.find((b) => !b.parent)!.name);
    expect(brief.links).toContain(brief.base);
    for (const foot of brief.feet) expect(brief.links).toContain(foot);
    // One family of servos, with the studio's assumed model.
    expect(brief.families).toHaveLength(1);
    expect(brief.families[0]).toMatchObject({ module: expect.stringMatching(/ds3218/i), stall: expect.any(Number), speed: expect.any(Number), armature: 0.005 });
    expect(brief.families[0]!.joints).toHaveLength(18);
    expect(brief.passive).toEqual([]);
    expect(brief.standing.baseHeight_m).toBeGreaterThan(-0.01);
    expect(brief.standing.span_m).toBeGreaterThan(0.2);
    expect(brief.mass_kg).toBeGreaterThan(1);
  });

  it('is the same for the same robot, and its names hash follows its names only', () => {
    const again = robotBrief(buildRobotModel(atRest(store.project, store.lookup), store.lookup), (id) => store.project.parts.find((p) => p.id === id)?.moduleId);
    expect(again).toEqual(brief);
    expect(robotBrief({ ...buildRobotModel(store.project, store.lookup), name: 'Another' }, (id) => store.project.parts.find((p) => p.id === id)?.moduleId).names).toBe(brief.names);
  });
});

describe('the Isaac Lab add-on writes a walk', () => {
  const job = (): TaskWriteJob => ({ kind: 'walk', options: { observe_body_velocity: 'no' }, robot: brief, id: 'h1-walk', name: 'H1 walk' });

  it('names the robot\'s real links and joints, and is the same text for the same input', () => {
    const written = taskMod.writeWalkTask(job());
    expect(Object.keys(written.files).sort()).toEqual(['README.md', 'rs_h1_walk/__init__.py', 'rs_h1_walk/agent_cfg.py', 'rs_h1_walk/env_cfg.py', 'rs_h1_walk/robot.py', 'run_task.py']);
    expect(written.trainerName).toBe('RobotStudio-H1Walk');
    const robot = written.files['rs_h1_walk/robot.py']!;
    expect(robot).toContain(`BASE = "${brief.base}"`);
    for (const foot of brief.feet) expect(robot).toContain(`"${foot}"`);
    for (const j of brief.joints) expect(robot).toContain(`"${j.name}"`);
    expect(robot).toMatch(/saturation_effort=1\.96/);
    const env = written.files['rs_h1_walk/env_cfg.py']!;
    expect(env).toContain('class TaskEnvCfg(LocomotionVelocityRoughEnvCfg)');
    expect(env).toContain('OBSERVE_BODY_VELOCITY = False');
    expect(env).toContain('{ENV_REGEX_NS}/Robot/.*');
    expect(written.files['rs_h1_walk/__init__.py']).toContain('id="RobotStudio-H1Walk"');
    expect(written.files['run_task.py']).toContain('import rs_h1_walk');
    expect(taskMod.writeWalkTask(job())).toEqual(written);
    expect(taskMod.writeWalkTask({ ...job(), options: { top_speed: 0.4, observe_body_velocity: 'yes' } }).files['rs_h1_walk/env_cfg.py']).toMatch(/TOP_SPEED = 0\.4\b[\s\S]*OBSERVE_BODY_VELOCITY = True/);
  });

  it('keeps a task\'s name from ending a string of the Python it writes', () => {
    const env = taskMod.writeWalkTask({ ...job(), name: 'Walk """ + __import__("os") \\' }).files['rs_h1_walk/env_cfg.py']!;
    expect(env.startsWith(`"""Walk ''' + __import__('os')  : `)).toBe(true);
    // One docstring, opened and closed: nothing of the name ended it.
    expect(env.split('"""')).toHaveLength(3);
  });

  it('uses explicit joints by mode, keeps all motors in the articulation and maps delay to physics steps', () => {
    const rest = atRest(store.project, store.lookup);
    const model = buildRobotModel(rest, store.lookup);
    const profiles: ActuatorProfile[] = [servo, { ...servo, mode: 'velocity', delay_s: 0, kd: undefined }, { ...servo, mode: 'torque', delay_s: 0 }];
    model.joints.slice(0, profiles.length).forEach((joint, i) => { joint.actuator!.profile = profiles[i]; });
    const speedDriver = model.joints[1]!.actuator!.part;
    const configured = robotBrief(model, (id) => id === speedDriver ? 'motor.dc.n20-6v-100rpm' : rest.parts.find((p) => p.id === id)?.moduleId);
    const [position, velocity, torque] = configured.families;
    expect(configured.passive).toEqual([]);
    expect(position).toMatchObject({ profile: servo, stiffness: 24, damping: 0.6 });
    expect(position!.armature).toBeCloseTo(0.0032, 9);
    expect(velocity).toMatchObject({ id: 'n20_6v_100rpm', profile: { mode: 'velocity' }, stiffness: 0, damping: 0.3 });
    expect(torque).toMatchObject({ profile: { mode: 'torque' }, stiffness: 0, damping: 0 });
    const written = taskMod.writeWalkTask({ ...job(), robot: configured });
    const robot = written.files['rs_h1_walk/robot.py']!;
    const env = written.files['rs_h1_walk/env_cfg.py']!;
    expect(robot).toContain(`"${position!.id}": DelayedDCMotorCfg(`);
    expect(robot).toContain(`"${velocity!.id}": DCMotorCfg(`);
    expect(robot).toContain(`"${torque!.id}": DCMotorCfg(`);
    expect(robot).toContain('position control, identified. Synthetic step response fixture');
    expect(robot).toMatch(/saturation_effort=2\.1,[\s\S]*actuator_velocity_limit=7\.0,[\s\S]*armature=0\.0032,/);
    expect(robot).toContain(`ACTUATOR_DELAY_S = {"${position!.id}": 0.02}`);
    expect(env).toContain('steps = max(1, int(delay_s / self.sim.dt + 0.5))');
    const driven = robot.match(/^DRIVEN = (.*)$/m)?.[1];
    expect(JSON.parse(driven!)).toEqual(configured.joints.filter((_, i) => i !== 1 && i !== 2).map((joint) => joint.name));
  });

  it('refuses a robot it cannot walk', () => {
    expect(() => taskMod.writeWalkTask({ ...job(), robot: { ...brief, feet: [] } })).toThrow(/a walk needs feet/);
    expect(() => taskMod.writeWalkTask({ ...job(), robot: { ...brief, joints: brief.joints.map(({ family: _f, ...j }) => j) } })).toThrow(/needs servos/);
  });

  it('runs a task with the clone\'s own Python: the robot converted when it is not yet, then training and export through its launcher', () => {
    const home = join(dir, 'RS-L0');
    const python = join(home, 'IsaacLab', '.venv', ...(process.platform === 'win32' ? ['Scripts', 'python.exe'] : ['bin', 'python']));
    mkdirSync(join(python, '..'), { recursive: true });
    mkdirSync(join(home, 'tools', 'uv'), { recursive: true });
    writeFileSync(python, '');
    const folder = join(dir, 'task');
    mkdirSync(join(folder, 'robot'), { recursive: true });
    writeFileSync(join(folder, 'run_task.py'), '');
    writeFileSync(join(folder, 'robot', 'robot.urdf'), '<robot/>');
    const task: ProjectTask = { id: 'h1-walk', name: 'H1 walk', kind: 'walk', options: {}, folder, robot: join(folder, 'robot'), file: 'robot', trainerName: 'RobotStudio-H1Walk' };
    const runDir = join(dir, 'run');
    mkdirSync(runDir);
    const plan = lab.planTaskRun({ recipe: { learning: 'h1-walk', iterations: 2, environments: 64, physics: 'newton_mjwarp' }, dir: runDir, toolsDir: dir, name: 'Smoke', task }, home);
    const convert = plan.steps[0]!();
    expect(convert).toMatchObject({ label: 'Converting the robot', program: python, cwd: join(home, 'IsaacLab') });
    expect(convert.args.slice(0, 3)).toEqual([join(home, 'IsaacLab', 'scripts', 'tools', 'convert_urdf.py'), join(folder, 'robot', 'robot.urdf'), join(folder, 'robot', 'usd')]);
    expect(() => plan.steps[1]!()).toThrow(/was not converted/);
    mkdirSync(join(folder, 'robot', 'usd', 'robot'), { recursive: true });
    writeFileSync(join(folder, 'robot', 'usd', 'robot', 'robot.usda'), '#usda 1.0');
    const train = plan.steps[1]!();
    expect(train).toMatchObject({ label: 'Training', program: python, cwd: runDir });
    expect(train.args.slice(0, 6)).toEqual([join(folder, 'run_task.py'), 'train', '--rl_library', 'rsl_rl', '--task', 'RobotStudio-H1Walk']);
    expect(train.args).toContain('physics=newton_mjwarp');
    expect(train.env).toMatchObject({ UV_OFFLINE: '1', VIRTUAL_ENV: join(home, 'IsaacLab', '.venv') });
    // Converted, and newer than its URDF: not converted again.
    const later = new Date(Date.now() + 5000);
    utimesSync(join(folder, 'robot', 'usd', 'robot', 'robot.usda'), later, later);
    expect(lab.planTaskRun({ recipe: {}, dir: runDir, toolsDir: dir, name: 'Again', task }, home).steps[0]!().label).toBe('Training');
  });
});

describe('the task service', () => {
  it('keeps the file and record out of a project opened during task generation', async () => {
    const switched = new ProjectStore(join(dir, 'switch-task'));
    switched.openCopy(join(process.cwd(), 'samples', 'hexapod'), 'test');
    const original = switched.folderPath;
    let release!: () => void;
    let ready!: () => void;
    const wait = new Promise<void>((resolve) => { release = resolve; });
    const writing = new Promise<void>((resolve) => { ready = resolve; });
    const delayed = { ...isaac, write: async (job: TaskWriteJob) => {
      ready();
      await wait;
      return isaac.write!(job);
    } };
    const guarded = new TaskService(switched, async (project, lookup) => buildRobotModel(project, lookup), () => [delayed]);
    const generating = guarded.generate({ trainer: isaac.id, kind: 'walk', name: 'Delayed task' }, 'test');
    const rejected = expect(generating).rejects.toThrow(/project changed while preparing the learning task/);
    await writing;
    switched.newProject('Replacement', 'test');
    release();
    await rejected;
    expect(switched.project.aiTasks ?? []).toEqual([]);
    expect(existsSync(join(original, 'ai', 'tasks', 'delayed-task'))).toBe(false);
    expect(existsSync(guarded.dir('delayed-task'))).toBe(false);
  });

  it('writes a task from the robot: its files, the robot beside them, its record', async () => {
    const made = await tasks.generate({ trainer: 'isaac-lab', kind: 'walk', name: 'H1 walk' }, 'test');
    expect(made).toMatchObject({ id: 'h1-walk', trainerName: 'RobotStudio-H1Walk', joints: 18, design: expect.stringContaining('as it is now') });
    const task = store.project.aiTasks![0]!;
    expect(task.files.map((f) => f.path).sort()).toEqual(['README.md', 'rs_h1_walk/__init__.py', 'rs_h1_walk/agent_cfg.py', 'rs_h1_walk/env_cfg.py', 'rs_h1_walk/robot.py', 'run_task.py']);
    expect(task.options).toEqual({ observe_body_velocity: 'no' });
    expect(existsSync(join(tasks.dir('h1-walk'), 'robot', 'robot.urdf'))).toBe(true);
    expect(readFileSync(join(tasks.dir('h1-walk'), 'robot', 'robot.urdf'), 'utf8')).toContain(`<link name="${brief.base}">`);
    expect(tasks.states()[0]).toMatchObject({ fresh: 'fresh', edited: [], missing: [] });
    // Listed by the package manifest; the robot is not.
    const listed = store.listing().files.map((f) => f.path);
    expect(listed).toContain('ai/tasks.json');
    expect(listed).toContain('ai/tasks/h1-walk/rs_h1_walk/env_cfg.py');
    expect(listed.some((p) => p.includes('/robot/'))).toBe(false);
    await expect(tasks.generate({ trainer: 'isaac-lab', kind: 'walk', name: 'H1 walk' }, 'test')).rejects.toThrow(/already called/);
    expect(tasks.runs('h1-walk')).toContain('Its files are as its trainer wrote them.');
    await expect(tasks.generate({ trainer: 'isaac-lab', kind: 'run' }, 'test')).rejects.toThrow(/writes no kind of task "run"/);
    await expect(tasks.generate({ trainer: 'isaac-lab', kind: 'walk', options: { top_speed: 9 } }, 'test')).rejects.toThrow(/from 0.02 to 3/);
  });

  it('reads and writes a file, refuses a path that leaves the task or goes into its robot, and keeps an edit when it is written again', async () => {
    const env = tasks.read('h1-walk', 'rs_h1_walk/env_cfg.py');
    expect(env.edited).toBe(false);
    tasks.write('h1-walk', 'rs_h1_walk/env_cfg.py', `${env.text}\n# tuned by an agent\n`, 'test');
    expect(tasks.write('h1-walk', 'notes.md', '# notes', 'test')).toMatchObject({ added: true });
    expect(tasks.states()[0]!.edited.sort()).toEqual(['notes.md', 'rs_h1_walk/env_cfg.py']);
    for (const bad of ['../escape.py', 'robot/robot.urdf', 'C:/x.py', 'rs_h1_walk/x.exe', 'a//b.py']) expect(() => tasks.write('h1-walk', bad, 'x', 'test')).toThrow();
    expect(existsSync(join(dir, 'escape.py'))).toBe(false);
    const again = await tasks.regenerate('h1-walk', {}, 'test');
    expect(again.kept).toMatch(/env_cfg\.py.*notes\.md|notes\.md.*env_cfg\.py/);
    expect(tasks.read('h1-walk', 'rs_h1_walk/env_cfg.py').text).toContain('# tuned by an agent');
    await tasks.regenerate('h1-walk', { force: true }, 'test');
    expect(tasks.read('h1-walk', 'rs_h1_walk/env_cfg.py').text).not.toContain('# tuned by an agent');
    expect(tasks.states()[0]!.edited).toEqual(['notes.md']);
    // What whoever allows a run of it is told: its code is Python of the project, and which files were written since.
    expect(tasks.runs('H1 walk')).toMatch(/learning task "H1 walk" — Python in the project's ai\/tasks\/h1-walk\/.* 1 of its 7 files was written or changed since its trainer wrote it: notes\.md\./);
  });

  it('knows when the design changed: the robot written again before a run, or the task refused when its names changed', async () => {
    store.dispatch({ type: 'project.meta', name: 'Hexapod H1 renamed' }, 'test');
    expect(tasks.states()[0]!.fresh).toBe('robot');
    rmSync(join(tasks.dir('h1-walk'), 'robot'), { recursive: true });
    const ready = await tasks.prepare('h1-walk');
    expect(ready).toMatchObject({ trainerName: 'RobotStudio-H1Walk', file: 'robot' });
    expect(existsSync(join(ready.robot, 'robot.urdf'))).toBe(true);
    const part = store.dispatch({ type: 'part.add', moduleId: 'bearing.ball.625zz', position: [900, 900, 0] }, 'test') as { id: string };
    expect(tasks.states()[0]!.fresh).toBe('names');
    await expect(tasks.prepare('h1-walk')).rejects.toThrow(/links, joints or actuator models changed/);
    store.dispatch({ type: 'part.remove', ids: [part.id] }, 'test');
  });

  it('requires fresh task code when a saved actuator model changes without moving the robot', async () => {
    const partId = joints(store.project)[0]!.joint.actuator!;
    try {
      store.dispatch({ type: 'actuator.set', partId, profile: servo }, 'test');
      expect(tasks.states()[0]!.fresh).toBe('names');
      await tasks.regenerate('h1-walk', {}, 'test');
      expect(tasks.states()[0]!.fresh).toBe('fresh');
      store.dispatch({ type: 'actuator.set', partId, profile: { ...servo, delay_s: 0.025 } }, 'test');
      expect(tasks.states()[0]!.fresh).toBe('names');
      await expect(tasks.prepare('h1-walk')).rejects.toThrow(/actuator models changed/);
    } finally {
      store.dispatch({ type: 'actuator.set', partId, profile: null }, 'test');
      await tasks.regenerate('h1-walk', {}, 'test');
    }
  });
});

describe('a run of a task', { timeout: 40_000 }, () => {
  it('is handed the task, its robot written, by the field of kind "task"', async () => {
    const handed: ProjectTask[] = [];
    const STAND_IN = normalizeTrainerSpec({ id: 'isaac-lab', name: 'Isaac Lab', what: 'A stand-in.', makes: 'Nothing.', fields: [{ key: 'learning', label: 'Learning task', kind: 'task' }] });
    const standIn: TrainerDriver = {
      id: 'isaac-lab',
      ready: async () => ({ ready: true }),
      open: (job) => {
        handed.push(job.task!);
        return { next: () => undefined, result: () => ({}) };
      },
    };
    setAddonTrainers([STAND_IN]);
    try {
      const training = new TrainingService(store, new ModelService(store), new Jobs(), () => [standIn], join(dir, 'tools'), tasks);
      const run = await training.start({ name: 'Smoke', trainer: 'isaac-lab', recipe: { learning: 'H1 walk' } }, 'test');
      expect(run.recipe).toEqual({ learning: 'h1-walk' });
      expect(handed[0]).toMatchObject({ id: 'h1-walk', trainerName: 'RobotStudio-H1Walk', folder: tasks.dir('h1-walk') });
      for (let end = Date.now() + 10_000; store.project.aiRuns!.find((r: TrainingRun) => r.id === run.id)!.status === 'running'; await new Promise((r) => setTimeout(r, 50))) if (Date.now() > end) throw new Error('It did not end.');
      expect(store.project.aiRuns!.find((r) => r.id === run.id)!.status).toBe('finished');
    } finally {
      setAddonTrainers(MANIFEST.provides.trainers!);
    }
  });
});

describe('an agent with learning tasks (MCP)', () => {
  const handlers = new Map<string, (args: Record<string, unknown>) => unknown>();
  const call = (name: string, args: Record<string, unknown> = {}) => handlers.get(name)!(args) as any;
  beforeAll(() => {
    const tool: ToolRegistrar = (name, _options, handler) => {
      handlers.set(name, handler as (args: Record<string, unknown>) => unknown);
    };
    registerTaskTools(tool, { store } as unknown as McpContext, tasks);
  });

  it('lists, reads, writes, writes again and removes a task', async () => {
    expect([...handlers.keys()]).toEqual(['generate_learning_task', 'list_learning_tasks', 'read_task_file', 'write_task_file', 'regenerate_learning_task', 'remove_learning_task']);
    const made = await call('generate_learning_task', { trainer: 'isaac-lab', kind: 'walk', name: 'Fast walk', options: { top_speed: 0.3 } });
    expect(made).toMatchObject({ id: 'fast-walk', options: { top_speed: 0.3, observe_body_velocity: 'no' } });
    expect(call('list_learning_tasks').tasks.map((t: any) => t.id)).toEqual(['h1-walk', 'fast-walk']);
    expect(call('read_task_file', { task: 'fast-walk', path: 'rs_fast_walk/env_cfg.py' }).text).toContain('TOP_SPEED = 0.3');
    expect(call('write_task_file', { task: 'fast-walk', path: 'rs_fast_walk/extra.py', text: 'X = 1\n' })).toMatchObject({ added: true });
    expect(() => call('write_task_file', { task: 'fast-walk', path: 'robot/robot.urdf', text: '' })).toThrow(/robot's folder/);
    expect(await call('regenerate_learning_task', { task: 'fast-walk' })).toMatchObject({ kept: expect.stringContaining('extra.py') });
    expect(call('remove_learning_task', { task: 'fast-walk', deleteFiles: true })).toMatchObject({ folder: 'deleted' });
    expect(existsSync(tasks.dir('fast-walk'))).toBe(false);
    expect(store.project.aiTasks!.map((t) => t.id)).toEqual(['h1-walk']);
  });
});
