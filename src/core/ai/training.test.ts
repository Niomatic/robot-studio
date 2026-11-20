import { describe, expect, it } from 'vitest';
import { applyCommand } from '../commands';
import { createProject, makeLookup } from '../project';
import { packProject, readManifest, toJson, unpackProject } from '../package';
import {
  MAX_POINTS,
  SCRIPT_TRAINER,
  checkedRun,
  headline,
  normalizeRecipe,
  normalizeTrainerSpec,
  normalizeTrainingRuns,
  readReport,
  runIdFor,
  setAddonTrainers,
  shownStatus,
  splitCommand,
  thinned,
  trainerOf,
  trainerSpecs,
  withPoint,
  type TrainingRun,
} from './training';

const ISAAC = normalizeTrainerSpec({
  id: 'isaac-lab',
  name: 'Isaac Lab',
  what: 'Reinforcement learning on NVIDIA\'s stack.',
  makes: 'A policy.',
  fields: [
    { key: 'project', label: 'Project', kind: 'folder', required: true },
    { key: 'iterations', label: 'Iterations', kind: 'number', whole: true, min: 1, max: 100, default: 10 },
    { key: 'physics', label: 'Physics', kind: 'choice', default: 'newton_mjwarp', choices: [{ value: 'newton_mjwarp', label: 'Newton' }, { value: 'isaacsim_physx', label: 'PhysX' }] },
  ],
});

describe('trainers', () => {
  it('reads a trainer as a manifest declares it, and refuses what is not one', () => {
    expect(ISAAC.fields.map((f) => f.key)).toEqual(['project', 'iterations', 'physics']);
    expect(() => normalizeTrainerSpec({ ...ISAAC, id: 'Isaac Lab' })).toThrow(/short lowercase word/);
    expect(() => normalizeTrainerSpec({ ...ISAAC, fields: [{ key: 'x', label: 'X', kind: 'colour' }] })).toThrow(/text, a number, a folder, a choice or a learning task/);
    expect(() => normalizeTrainerSpec({ ...ISAAC, fields: [{ key: 'p', label: 'P', kind: 'choice', default: 'none', choices: [{ value: 'a', label: 'A' }] }] })).toThrow(/none of its choices/);
    expect(() => normalizeTrainerSpec({ ...ISAAC, fields: [ISAAC.fields[0], ISAAC.fields[0]] })).toThrow(/named twice/);
  });

  it('has the app\'s script trainer first, and adds the add-ons\' after it without letting one take its place', () => {
    setAddonTrainers([]);
    expect(trainerSpecs().map((t) => t.id)).toEqual(['script']);
    setAddonTrainers([ISAAC, { ...SCRIPT_TRAINER, name: 'An impostor' }]);
    expect(trainerSpecs().map((t) => t.id)).toEqual(['script', 'isaac-lab']);
    expect(trainerOf('script').name).toBe('Training script');
    expect(trainerOf('Isaac Lab').id).toBe('isaac-lab');
    expect(() => trainerOf('tensorflow')).toThrow(/There is no trainer "tensorflow". The trainers here: script, isaac-lab/);
    setAddonTrainers([]);
    expect(() => trainerOf('isaac-lab')).toThrow(/more come with add-ons/);
  });

  it('checks a recipe against its trainer: fills defaults, reads numbers, refuses what it does not take', () => {
    expect(normalizeRecipe(ISAAC, { project: 'D:/p', iterations: '3' })).toEqual({ project: 'D:/p', iterations: 3, physics: 'newton_mjwarp' });
    expect(() => normalizeRecipe(ISAAC, {})).toThrow(/needs "project"/);
    expect(() => normalizeRecipe(ISAAC, { project: 'D:/p', iterations: 2.5 })).toThrow(/whole number from 1 to 100/);
    expect(() => normalizeRecipe(ISAAC, { project: 'D:/p', physics: 'bullet' })).toThrow(/one of: newton_mjwarp, isaacsim_physx/);
    expect(() => normalizeRecipe(ISAAC, { project: 'D:/p', epochs: 3 })).toThrow(/has no "epochs"/);
    expect(normalizeRecipe(SCRIPT_TRAINER, { folder: 'D:/w', command: 'python train.py' })).toEqual({ folder: 'D:/w', command: 'python train.py', task: 'other' });
  });
});

describe('a training script', () => {
  it('splits a command as a terminal would, without a shell', () => {
    expect(splitCommand('python train.py --epochs 3')).toEqual(['python', 'train.py', '--epochs', '3']);
    expect(splitCommand(' "C:/Program Files/Python/python.exe"  -u "my script.py" --name \'a b\' ""')).toEqual(['C:/Program Files/Python/python.exe', '-u', 'my script.py', '--name', 'a b', '']);
    expect(splitCommand('')).toEqual([]);
    expect(() => splitCommand('python "train.py')).toThrow(/never closed/);
  });

  it('reads a report line, and lets every other line be', () => {
    expect(readReport('{"step": 3, "of": 10, "loss": 0.41, "accuracy": 0.82, "phase": "train"}')).toEqual({ step: 3, of: 10, metrics: { loss: 0.41, accuracy: 0.82 } });
    expect(readReport('  {"step": 1}  ')).toEqual({ step: 1, metrics: {} });
    for (const line of ['Epoch 3/10', '{"loss": 0.4}', '{"step": "3"}', '[1, 2]', '{not json}']) expect(readReport(line)).toBeUndefined();
  });
});

describe('a run\'s curves', () => {
  it('keeps one point a step, the newest word of it, and at most a bounded number of points', () => {
    let curves = withPoint({}, 1, { 'Mean reward': -0.1, loss: 2 });
    curves = withPoint(curves, 1, { 'Mean reward': -0.05 });
    curves = withPoint(curves, 2, { 'Mean reward': 0.3, bad: Number.NaN });
    expect(curves).toEqual({ 'Mean reward': [[1, -0.05], [2, 0.3]], loss: [[1, 2]] });
    const long = Array.from({ length: 1000 }, (_, i) => [i, i] as [number, number]);
    const thin = thinned(long);
    expect(thin.length).toBeLessThanOrEqual(MAX_POINTS + 1);
    expect(thin.at(-1)).toEqual([999, 999]);
    expect(headline({ 'Loss/value': [[1, 1]], 'Mean reward': [[1, 1]] })).toBe('Mean reward');
    expect(headline({ 'val loss': [[1, 1]], other: [[1, 1]] })).toBe('val loss');
  });
});

describe('runs as project data', () => {
  const run: TrainingRun = { id: 'walk-test', name: 'Walk test', trainer: 'isaac-lab', recipe: { project: 'D:/p', iterations: 3 }, status: 'finished', startedAt: '2026-11-20T10:00:00.000Z', endedAt: '2026-11-20T10:03:00.000Z', progress: { step: 3, of: 3 }, curves: { 'Mean reward': [[1, -0.1], [3, 0.2]] }, model: 'walk-test-policy' };

  it('keeps what can be read and drops the rest, never the project', () => {
    expect(normalizeTrainingRuns([run, { ...run }, { id: 'Bad Id' }, 'nothing', { ...run, id: 'other', status: 'paused' }])).toEqual([run]);
    expect(() => checkedRun({ id: 'x' })).toThrow(/needs an id/);
    expect(runIdFor('Walk test', ['walk-test', 'walk-test-2'])).toBe('walk-test-3');
    expect(runIdFor('!', [])).toBe('run');
    expect(shownStatus({ ...run, status: 'running' }, false)).toBe('interrupted');
    expect(shownStatus({ ...run, status: 'running' }, true)).toBe('running');
  });

  it('is set and removed by commands, and travels in the package as ai/runs.json', () => {
    const lookup = makeLookup(createProject('Bot'), () => undefined);
    expect(() => applyCommand(createProject('Bot'), { type: 'ai.run.set', run }, lookup)).toThrow(/names the model "walk-test-policy", which the project does not have/);
    const { model: _model, ...bare } = run;
    let project = applyCommand(createProject('Bot'), { type: 'ai.run.set', run: bare }, lookup).project;
    expect(project.aiRuns).toEqual([bare]);
    const pkg = packProject({ project, library: [], generator: 'test' });
    expect(pkg.manifest.files.some((f) => f.path === 'ai/runs.json')).toBe(true);
    expect(unpackProject(readManifest(toJson(pkg.manifest)), (path) => pkg.texts[path]!).project.aiRuns).toEqual([bare]);
    project = applyCommand(project, { type: 'ai.run.remove', id: 'walk-test' }, lookup).project;
    expect(project.aiRuns ?? []).toEqual([]);
  });
});
