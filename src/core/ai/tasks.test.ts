import { describe, expect, it } from 'vitest';
import { applyCommand } from '../commands';
import { scopeOfCommand } from '../history';
import { packProject, readManifest, toJson, unpackProject } from '../package';
import { createProject } from '../project';
import { buildRobotModel } from '../robotModel';
import { buildLegRobot } from '../testing/legRobot';
import { robotBrief } from './robotBrief';
import { checkedTask, designHash, normalizeLearningTasks, taskFilePath, taskIdFor, taskRequest, type LearningTask } from './tasks';
import { normalizeTrainerSpec, setAddonTrainers } from './training';

const TASK: LearningTask = {
  id: 'leg-walk',
  name: 'Leg walk',
  trainer: 'isaac-lab',
  kind: 'walk',
  options: { observe_body_velocity: 'no' },
  files: [{ path: 'rs_leg_walk/env_cfg.py', generated: 'a'.repeat(64) }, { path: 'notes.md', generated: '' }],
  madeFrom: { hash: '1-abc', names: 'def', robot: 'Leg', at: '2026-11-20T12:00:00Z' },
  trainerName: 'RobotStudio-LegWalk',
};

describe('learning tasks', () => {
  it('keeps a task as it may be kept, and drops what cannot be read', () => {
    expect(checkedTask(TASK)).toEqual(TASK);
    expect(normalizeLearningTasks([TASK, { ...TASK }, { id: 'Bad Id' }, { ...TASK, id: 'other', files: [{ path: '../x.py' }, { path: 'robot/a.py' }, { path: 'ok.py' }] }])).toEqual([TASK, { ...TASK, id: 'other', files: [{ path: 'ok.py', generated: '' }] }]);
    expect(() => checkedTask({ ...TASK, madeFrom: {} })).toThrow(/made from/);
  });

  it('takes a path inside the task, of text, never into its robot', () => {
    expect(taskFilePath('rs_walk\\env_cfg.py')).toBe('rs_walk/env_cfg.py');
    for (const bad of ['', '/abs.py', 'C:/x.py', '../up.py', 'a/../b.py', 'a//b.py', 'robot/robot.urdf', 'Robot/x.py', 'x.exe', 'sp ace.py']) expect(() => taskFilePath(bad)).toThrow();
  });

  it('checks a task\'s options against the kind its trainer declares', () => {
    setAddonTrainers([normalizeTrainerSpec({ id: 'isaac-lab', name: 'Isaac Lab', what: 'x', makes: 'y', fields: [], kinds: [{ id: 'walk', name: 'Walk', what: 'Walking.', fields: [{ key: 'top_speed', label: 'Top speed', kind: 'number', min: 0.02, max: 3 }] }] })]);
    try {
      expect(taskRequest('isaac-lab', 'walk', { top_speed: '0.3' }).options).toEqual({ top_speed: 0.3 });
      expect(() => taskRequest('isaac-lab', 'run', {})).toThrow(/writes no kind of task "run"/);
      expect(() => taskRequest('isaac-lab', 'walk', { speed: 1 })).toThrow(/has no "speed"/);
      expect(() => normalizeTrainerSpec({ id: 'x-y', name: 'X', what: 'x', makes: 'y', fields: [], kinds: [{ id: 'Walk!', name: 'W', what: 'w', fields: [] }] })).toThrow(/short lowercase id/);
    } finally {
      setAddonTrainers([]);
    }
  });

  it('is kept in ai/tasks.json, its files listed, its record in no place\'s Undo', () => {
    const { project } = applyCommand(createProject('Leg'), { type: 'ai.task.set', task: TASK }, () => undefined);
    expect(scopeOfCommand({ type: 'ai.task.set', task: TASK })).toBe('ai');
    const pkg = packProject({ project, library: [], generator: 'test' });
    expect(pkg.manifest.files.map((f) => f.path)).toEqual(expect.arrayContaining(['ai/tasks.json', 'ai/tasks/leg-walk/rs_leg_walk/env_cfg.py', 'ai/tasks/leg-walk/notes.md']));
    const back = unpackProject(readManifest(toJson(pkg.manifest)), (path) => pkg.texts[path]!);
    expect(back.project.aiTasks).toEqual([TASK]);
    expect(applyCommand(project, { type: 'ai.task.remove', id: 'leg-walk' }, () => undefined).project.aiTasks).toBeUndefined();
  });

  it('hashes the design: the same robot the same, a moved part another', () => {
    const { project } = buildLegRobot();
    expect(designHash(project)).toBe(designHash(structuredClone(project)));
    const moved = structuredClone(project);
    moved.parts[0]!.position = [moved.parts[0]!.position[0] + 1, moved.parts[0]!.position[1], moved.parts[0]!.position[2]];
    expect(designHash(moved)).not.toBe(designHash(project));
    expect(taskIdFor('Leg walk', ['leg-walk'])).toBe('leg-walk-2');
    // A long name is cut at a word; one long word, where it must be.
    expect(taskIdFor('Hexapod H1 walk at a commanded velocity', [])).toBe('hexapod-h1-walk-at-a-commanded');
    expect(taskIdFor('Supercalifragilisticexpialidocious walking', [])).toBe('supercalifragilisticexpialidocio');
  });

  it('briefs a robot by the names of its description', () => {
    const { project, lookup } = buildLegRobot();
    const model = buildRobotModel(project, lookup);
    const brief = robotBrief(model);
    expect(brief.links).toEqual(model.bodies.map((b) => b.name));
    expect(brief.joints.map((j) => j.name)).toEqual(model.joints.map((j) => j.mj));
    expect(brief.base).toBe(model.bodies[0]!.name);
    expect(brief.file).toBe('robot');
  });
});
