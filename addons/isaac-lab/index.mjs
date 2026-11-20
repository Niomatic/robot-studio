// Isaac Lab as a trainer of Robot Studio (package AI4, host contract 3; learning tasks written from the robot, package AI5,
// host contract 4).
//
// It starts nothing itself: it names the programs of a run — Isaac Lab's own command line, through uv — and reads the
// lines they print. Robot Studio runs them, logs them, follows them and stops them. Isaac Lab is installed beside the
// add-on, as the learning spike laid it out (spikes/learning/README.md):
//
//   <home>/tools/uv/uv.exe       uv, pinned (0.13.9)
//   <home>/IsaacLab/VERSION      the Isaac Lab clone (3.0.0), its environment made
//   <home>/uv-cache, warp-cache, hf, torch, mpl   the caches, kept under it
//
// <home> is ROBOT_STUDIO_ISAACLAB, else <the studio's tools folder>/isaac-lab. Nothing here downloads: uv is told to
// stay offline, and a project whose environment is not made is refused rather than built.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, isAbsolute, join } from 'node:path';
import { writeWalkTask } from './task.mjs';

const EXE = process.platform === 'win32' ? 'uv.exe' : 'uv';
/** The extras every command names, of those the project declares: uv makes the environment exact on every `uv run`, so one set throughout. */
const EXTRAS = ['leapp', 'importers', 'video'];

function homeOf(toolsDir) {
  return process.env.ROBOT_STUDIO_ISAACLAB || join(toolsDir, 'isaac-lab');
}

/** The Python an environment was made with (its pyvenv.cfg says), so uv is never asked to fetch or rebuild one. */
function pythonOf(venv) {
  try {
    const home = /^home\s*=\s*(.+)$/m.exec(readFileSync(join(venv, 'pyvenv.cfg'), 'utf8'))?.[1]?.trim();
    if (!home) return undefined;
    const exe = join(home, process.platform === 'win32' ? 'python.exe' : 'python3');
    return existsSync(exe) ? exe : undefined;
  } catch {
    return undefined;
  }
}

/** What is there of an Isaac Lab home, and what is missing in words. */
function look(home) {
  const uv = join(home, 'tools', 'uv', EXE);
  const clone = join(home, 'IsaacLab');
  const missing = [];
  if (!existsSync(uv)) missing.push(`uv (${uv})`);
  if (!existsSync(join(clone, 'VERSION'))) missing.push(`the Isaac Lab clone (${clone})`);
  else if (!existsSync(join(clone, '.venv'))) missing.push(`Isaac Lab's environment (${join(clone, '.venv')}: "uv sync" in the clone)`);
  const version = existsSync(join(clone, 'VERSION')) ? readFileSync(join(clone, 'VERSION'), 'utf8').trim() : undefined;
  return { uv, clone, missing, version };
}

/** The environment of the commands, as the spike's env.sh sets it: caches under the home, the computer's own Python, offline. */
function environment(home, uv, python) {
  return {
    PATH: `${join(home, 'tools', 'uv')}${process.platform === 'win32' ? ';' : ':'}${process.env.PATH ?? process.env.Path ?? ''}`,
    UV_CACHE_DIR: join(home, 'uv-cache'),
    UV_PYTHON_INSTALL_DIR: join(home, 'uv-python'),
    UV_LINK_MODE: 'copy',
    UV_PYTHON_DOWNLOADS: 'never',
    UV_PYTHON_PREFERENCE: 'only-system',
    UV_OFFLINE: '1',
    ...(python ? { UV_PYTHON: python } : {}),
    WARP_CACHE_PATH: join(home, 'warp-cache'),
    HF_HOME: join(home, 'hf'),
    TORCH_HOME: join(home, 'torch'),
    MPLCONFIGDIR: join(home, 'mpl'),
    ISAACLAB: join(home, 'IsaacLab'),
    PYTHONUTF8: '1',
    PYTHONUNBUFFERED: '1',
  };
}

/** The extras the project's pyproject.toml declares, of EXTRAS. */
function extrasOf(project) {
  const text = readFileSync(join(project, 'pyproject.toml'), 'utf8');
  const section = /\[project\.optional-dependencies\]([\s\S]*?)(?:\n\[|$)/.exec(text)?.[1] ?? '';
  return EXTRAS.filter((extra) => new RegExp(`^\\s*${extra}\\s*=`, 'm').test(section));
}

/** The highest checkpoint of a run's log folder, or undefined. */
function lastCheckpoint(logDir) {
  if (!logDir || !existsSync(logDir)) return undefined;
  const best = readdirSync(logDir)
    .map((name) => ({ name, n: Number(/^model_(\d+)\.pt$/.exec(name)?.[1]) }))
    .filter((c) => Number.isInteger(c.n))
    .sort((a, b) => b.n - a.n)[0];
  return best ? join(logDir, best.name) : undefined;
}

/** A folder under `root` (up to three levels down) that holds an .onnx file: LEAPP's bundle. */
function bundleIn(root, depth = 3) {
  if (!existsSync(root)) return undefined;
  const names = readdirSync(root);
  if (names.some((n) => n.endsWith('.onnx'))) return root;
  if (!depth) return undefined;
  for (const name of names) {
    const path = join(root, name);
    if (statSync(path).isDirectory()) {
      const found = bundleIn(path, depth - 1);
      if (found) return found;
    }
  }
  return undefined;
}

const stamp = (now = new Date()) => now.toISOString().slice(0, 19).replace('T', '_').replace(/:/g, '-');

/** A number as RSL-RL prints it in its block: "Mean reward: -0.07", "Mean episode length: 10.90". */
const METRIC = /^\s*([A-Za-z][A-Za-z0-9_ /.()-]{0,70}?)\s*:\s*(-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?)\s*$/;
const ITERATION = /Learning iteration\s+(\d+)\s*\/\s*(\d+)/;
const LOG_ROOT = /Logging experiment in directory:\s*(.+?)\s*$/;
/** Lines of the block that are counts, not curves worth drawing. */
const SKIP = new Set(['Total steps']);

/** Reads RSL-RL's stdout: where it logs, each iteration's header, and the numbers of its block. Exported for its tests. */
export function rslReader() {
  const state = { root: undefined, iterating: false };
  return {
    state,
    read(line) {
      const root = LOG_ROOT.exec(line);
      if (root) {
        state.root = root[1];
        return undefined;
      }
      const it = ITERATION.exec(line);
      if (it) {
        state.iterating = true;
        // The header comes after its iteration is done: iteration k of N is k + 1 done.
        return { step: Number(it[1]) + 1, of: Number(it[2]) };
      }
      if (!state.iterating) return undefined;
      const m = METRIC.exec(line);
      if (!m || SKIP.has(m[1].trim())) return undefined;
      return { metrics: { [m[1].trim()]: Number(m[2]) } };
    },
  };
}

/** The Python of an environment: where uv made it. */
const venvPython = (venv) => join(venv, ...(process.platform === 'win32' ? ['Scripts', 'python.exe'] : ['bin', 'python']));

/** A USD file below a folder, or undefined. */
function usdIn(dir, depth = 3) {
  if (!existsSync(dir)) return undefined;
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (/\.usda?$/.test(name)) return path;
    if (depth && statSync(path).isDirectory()) {
      const found = usdIn(path, depth - 1);
      if (found) return found;
    }
  }
  return undefined;
}

/**
 * The steps of a run of a learning task of the project (host contract 4): the robot converted by Isaac Lab's own
 * convert_urdf.py when it is not yet, then training and export through the task's launcher (run_task.py), all with the
 * Python of the Isaac Lab clone — the task has no environment of its own, and uv is not asked to make or change any.
 * Exported for its tests.
 */
export function planTaskRun(job, home) {
  const { uv, clone } = look(home);
  const task = job.task;
  const python = venvPython(join(clone, '.venv'));
  if (!existsSync(python)) throw new Error(`Isaac Lab's environment has no Python at ${python}: make it once in the clone (uv sync with the extras leapp and importers).`);
  const launcher = join(task.folder, 'run_task.py');
  if (!existsSync(launcher)) throw new Error(`The task has no run_task.py (${launcher}): write it again from the robot.`);
  const urdf = join(task.robot, `${task.file}.urdf`);
  if (!existsSync(urdf)) throw new Error(`The robot of the task is not written (${urdf}).`);
  const physics = String(job.recipe.physics ?? 'newton_mjwarp');
  const env = { ...environment(home, uv, pythonOf(join(clone, '.venv'))), PATH: `${join(clone, '.venv', process.platform === 'win32' ? 'Scripts' : 'bin')}${process.platform === 'win32' ? ';' : ':'}${join(home, 'tools', 'uv')}${process.platform === 'win32' ? ';' : ':'}${process.env.PATH ?? process.env.Path ?? ''}`, VIRTUAL_ENV: join(clone, '.venv') };
  const timestamp = `${stamp()}_${basename(job.dir)}`;
  const reader = rslReader();
  const exportDir = join(job.dir, 'export');
  const usdDir = join(task.robot, 'usd');
  let logDir;
  const steps = [];
  // Converted again when there is no USD, or the URDF is newer than it (Robot Studio wrote the robot again).
  const usd = usdIn(usdDir);
  if (!usd || statSync(usd).mtimeMs < statSync(urdf).mtimeMs) {
    steps.push(() => ({
      label: 'Converting the robot',
      program: python,
      args: [join(clone, 'scripts', 'tools', 'convert_urdf.py'), urdf, usdDir, '--joint_stiffness', '0.0', '--joint_damping', '0.0', '--joint_target_type', 'none'],
      cwd: clone,
      env,
    }));
  }
  steps.push(
    () => {
      if (!usdIn(usdDir)) throw new Error(`The robot was not converted: no USD in ${usdDir}.`);
      return {
        label: 'Training',
        program: python,
        args: [launcher, 'train', '--rl_library', 'rsl_rl', '--task', task.trainerName, '--num_envs', String(job.recipe.environments ?? 256), '--max_iterations', String(job.recipe.iterations ?? 10), '--run_timestamp', timestamp, `physics=${physics}`],
        cwd: job.dir,
        env,
      };
    },
    () => {
      logDir = reader.state.root ? join(reader.state.root, timestamp) : findLog(job.dir, timestamp);
      const checkpoint = lastCheckpoint(logDir);
      if (!checkpoint) throw new Error(`The training ended without a checkpoint to export${logDir ? ` in ${logDir}` : ''}.`);
      return {
        label: 'Exporting the policy',
        program: python,
        args: [launcher, 'leapp', 'export', '--rl_library', 'rsl_rl', '--task', task.trainerName, '--checkpoint', checkpoint, '--export_save_path', exportDir, `physics=${physics}`],
        cwd: job.dir,
        env,
      };
    },
  );
  return { steps, reader, exportDir, logDir: () => logDir };
}

/** The steps of one run, as a list the driver hands out in order. Exported for its tests. */
export function planRun(job, home) {
  if (job.task) return planTaskRun(job, home);
  const { uv } = look(home);
  const project = String(job.recipe.project ?? '');
  if (!project) throw new Error('Name a learning task of the project ("learning"), or an Isaac Lab project ("project") and its task id ("task").');
  if (!isAbsolute(project) || !existsSync(join(project, 'pyproject.toml'))) throw new Error(`"${project}" is not an Isaac Lab project: give the full path of a folder with its pyproject.toml.`);
  if (!existsSync(join(project, '.venv'))) throw new Error(`The project's environment is not made (${join(project, '.venv')}). Make it once in a terminal with uv sync and the same extras (leapp, importers, video) — a download of several GB, which Robot Studio does not start by itself.`);
  const extras = extrasOf(project);
  if (!extras.includes('leapp')) throw new Error('The project declares no "leapp" extra in its pyproject.toml: exporting the policy needs LEAPP.');
  const task = String(job.recipe.task ?? '');
  if (!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,120}$/.test(task)) throw new Error(`"${task}" is not a task id: HexapodH1-Walk-H1.`);
  const physics = String(job.recipe.physics ?? 'newton_mjwarp');
  const env = environment(home, uv, pythonOf(join(project, '.venv')));
  const uvArgs = ['run', ...extras.flatMap((extra) => ['--extra', extra]), 'isaaclab'];
  const timestamp = `${stamp()}_${basename(job.dir)}`;
  const reader = rslReader();
  const exportDir = join(job.dir, 'export');
  let logDir;
  const steps = [
    () => ({
      label: 'Training',
      program: uv,
      args: [...uvArgs, 'train', '--rl_library', 'rsl_rl', '--task', task, '--num_envs', String(job.recipe.environments ?? 256), '--max_iterations', String(job.recipe.iterations ?? 10), '--run_timestamp', timestamp, `physics=${physics}`],
      cwd: project,
      env,
    }),
    () => {
      logDir = reader.state.root ? join(reader.state.root, timestamp) : findLog(project, timestamp);
      const checkpoint = lastCheckpoint(logDir);
      if (!checkpoint) throw new Error(`The training ended without a checkpoint to export${logDir ? ` in ${logDir}` : ''}.`);
      return {
        label: 'Exporting the policy',
        program: uv,
        args: [...uvArgs, 'leapp', 'export', '--rl_library', 'rsl_rl', '--task', task, '--checkpoint', checkpoint, '--export_save_path', exportDir, `physics=${physics}`],
        cwd: project,
        env,
      };
    },
  ];
  return { steps, reader, exportDir, logDir: () => logDir };
}

/** The log folder of a run whose header was not read: logs/rsl_rl/<experiment>/<timestamp>. */
function findLog(project, timestamp) {
  const root = join(project, 'logs', 'rsl_rl');
  if (!existsSync(root)) return undefined;
  for (const experiment of readdirSync(root)) if (existsSync(join(root, experiment, timestamp))) return join(root, experiment, timestamp);
  return undefined;
}

export function activate(host) {
  host.trainer({
    id: 'isaac-lab',
    async ready({ toolsDir }) {
      const home = homeOf(toolsDir);
      const found = look(home);
      if (found.missing.length) {
        return {
          ready: false,
          problem: `Isaac Lab is not installed at ${home}: missing ${found.missing.join(', ')}. Robot Studio does not install it yet: lay it out there as the learning spike did (uv, the Isaac Lab 3.0.0 clone with its environment), or point ROBOT_STUDIO_ISAACLAB at a folder laid out so.`,
        };
      }
      return { ready: true, version: found.version };
    },
    write(job) {
      if (job.kind !== 'walk') throw new Error(`Isaac Lab writes no kind of task "${job.kind}".`);
      return writeWalkTask(job);
    },
    open(job) {
      const plan = planRun(job, homeOf(job.toolsDir));
      let next = 0;
      return {
        next: () => (next < plan.steps.length ? plan.steps[next++]() : undefined),
        read: (line) => plan.reader.read(line),
        result: () => {
          const folder = bundleIn(plan.exportDir);
          if (!folder) throw new Error(`LEAPP wrote no ONNX into ${plan.exportDir}.`);
          return { model: { folder, name: `${job.name} policy`, task: 'policy' }, note: `${job.task ? `Trained on the learning task ${job.task.name}, ` : ''}from ${plan.logDir() ?? 'its log folder'}.` };
        },
      };
    },
  });
}
