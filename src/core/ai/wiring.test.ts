import { describe, expect, it } from 'vitest';
import type { DriveFrame, DriveMotion } from '../drive';
import { createProject } from '../project';
import { LEAPP_H1_YAML } from '../testing/leappH1';
import type { Mate, Project } from '../types';
import { normalizeAiModel } from './models';
import { NO_COMMAND, act, emptyFeedback, observe, planPolicy } from './policy';
import { jointKey, matchJoints, normalizeWiring, wiredJoints, wiringFromLeapp, wiringText, type PolicyWiring } from './wiring';
import { parseYamlLite } from './yamlLite';
import { jointModelName } from '../robotModel/names';

const LEGS = ['L1', 'L2', 'L3', 'R1', 'R2', 'R3'].flatMap((leg) => ['coxa', 'femur', 'tibia'].map((link) => `${leg}_${link}`));
const h1 = () => wiringFromLeapp(LEAPP_H1_YAML, 'HexapodH1-Walk-H1.yaml', 'HexapodH1-Walk-H1.onnx');

/** A robot with these joints (name, where it rests — a joint rests at 0, or where its travel begins), and nothing else. */
function robot(...named: [string, number, ('revolute' | 'prismatic')?][]): Project {
  const project = createProject('Bot');
  project.mates = named.map(([name, rest, type], i) => ({ id: `J${i + 1}`, a: { partId: 'A', portId: 'p' }, b: { partId: 'B', portId: 'p' }, joint: { type: type ?? 'revolute', name, min: rest > 0 ? rest : -90, max: 90, value: rest } }) as unknown as Mate);
  return project;
}
const model = (wiring: unknown) => normalizeAiModel({ id: 'walk', name: 'Walk', task: 'policy', origin: { kind: 'file' }, files: [{ path: 'walk.onnx', bytes: 10 }], main: 'walk.onnx', format: 'onnx', wiring });

describe('the YAML a program writes', () => {
  it('reads mappings, lists at their key\'s own indentation, and values in brackets over several lines', () => {
    expect(
      parseYamlLite(['models:', '  walk:', '    inputs:', '    - name: obs', '      shape: [1, 3]', '      names: [[a, b,', '          c]]', '    - name: last', '    rate: 50.0', "version: '1.3'", 'empty: {}', 'flow: {a: 1, b: [x, y]}', 'key with spaces: Windows-11-10.0', 'none:'].join('\n')),
    ).toEqual({ models: { walk: { inputs: [{ name: 'obs', shape: [1, 3], names: [['a', 'b', 'c']] }, { name: 'last' }], rate: 50 } }, version: '1.3', empty: {}, flow: { a: 1, b: ['x', 'y'] }, 'key with spaces': 'Windows-11-10.0', none: null });
    expect(parseYamlLite('- 1\n- two\n- [3]\n-\n  k: v\n')).toEqual([1, 'two', [3], { k: 'v' }]);
    expect(parseYamlLite('a/b: [c/d]\n"q": "x: y"\n')).toEqual({ 'a/b': ['c/d'], q: 'x: y' });
  });

  it('refuses what it does not read, rather than guess', () => {
    expect(() => parseYamlLite('a: &anchor 1')).toThrow(/not read/);
    expect(() => parseYamlLite('a: |\n  text')).toThrow(/not read/);
    expect(() => parseYamlLite('a: 1\n---\nb: 2')).toThrow(/more than one document/);
    expect(() => parseYamlLite('a:\n\tb: 1')).toThrow(/tabs/);
    expect(() => parseYamlLite('a: [1, 2')).toThrow(/not closed/);
    expect(() => parseYamlLite('a:\n    b: 1\n  c: 2')).toThrow(/does not line up/);
  });
});

describe("a policy's wiring, as LEAPP writes it for Isaac Lab", () => {
  it('reads what every input and output is, the joints in their order, the rate and what is fed back', () => {
    const wiring = h1();
    expect(wiring).toMatchObject({ source: 'leapp', writer: 'LEAPP 0.7.2', file: 'HexapodH1-Walk-H1.yaml', rate_Hz: 50, initial: 'HexapodH1-Walk-H1_initial_values.safetensors', sha256: 'b9b40813c2d0b9b48bd698ea54a2e713fd52399bc2d6c15252816229e7919dde' });
    expect(wiring.inputs.map((t) => [t.name, t.role])).toEqual([
      ['robot_root_lin_vel_b', 'base_linear_velocity'],
      ['robot_root_ang_vel_b', 'base_angular_velocity'],
      ['robot_root_quat_w', 'base_rotation'],
      ['base_velocity', 'command_velocity'],
      ['robot_joint_pos', 'joint_position'],
      ['robot_joint_vel', 'joint_velocity'],
      ['last_action_in', 'feedback'],
    ]);
    expect(wiring.outputs.map((t) => [t.name, t.role])).toEqual([['joint_pos', 'joint_position_target'], ['last_action_out', 'feedback'], ['joint_pos_kp_gains', 'stiffness'], ['joint_pos_kd_gains', 'damping']]);
    expect(wiring.inputs[2]!.elements).toEqual(['qx', 'qy', 'qz', 'qw']);
    expect(wiring.inputs[4]!.elements).toEqual(LEGS); // written over three lines in the file
    expect(wiring.feedback).toEqual([{ from: 'last_action_out', to: 'last_action_in' }]);
    expect(wiredJoints(wiring)).toEqual(LEGS);
    expect(wiringText(wiring)).toBe("Called 50 times a second. It reads the body's velocity, in its own frame, the body's turn rate, in its own frame, the body's orientation, the velocity it is told to walk at, 18 joints' positions, 18 joints' speeds, its own last action; it gives where 18 joints should go, the stiffness of every joint drive, the damping of every joint drive.");
    expect(normalizeWiring(JSON.parse(JSON.stringify(wiring)))).toEqual(wiring);
    expect(model(wiring).wiring).toEqual(wiring);
  });

  it('says why a text is not the wiring of this model', () => {
    expect(() => wiringFromLeapp(LEAPP_H1_YAML, 'x.yaml', 'other.onnx')).toThrow(/describes HexapodH1-Walk-H1, none of which is other.onnx/);
    expect(() => wiringFromLeapp('joint_order: [hip, knee]\n', 'policy.yaml', 'policy.onnx')).toThrow(/not a policy description as LEAPP writes it/);
    expect(() => wiringFromLeapp(LEAPP_H1_YAML.replace('frequency: 50.0', 'frequency: 0'), 'x.yaml', 'HexapodH1-Walk-H1.onnx')).toThrow(/how often the policy is called/);
    expect(normalizeWiring({ source: 'leapp', file: 'x', rate_Hz: 50, inputs: [{ name: 'a', role: 'nonsense' }], outputs: [] })).toBeUndefined();
    expect(model({ source: 'other' }).wiring).toBeUndefined(); // the model is kept
  });

  it('finds the robot\'s joints by their names, however an exporter spelled them', () => {
    expect(jointKey(' L1 coxa ')).toBe('l1_coxa');
    const project = robot(['L1 coxa', 0], ['L1-Femur', 0], ['Gripper (left)', 0]);
    expect(matchJoints(project, ['L1_coxa', 'l1_femur', 'gripper_left', 'J3', 'tail'])).toEqual({ joints: { L1_coxa: 'J1', l1_femur: 'J2', gripper_left: 'J3', J3: 'J3' }, missing: ['tail'] });
    // A policy trained on the description Robot Studio writes names a joint as that file does: its mate id, then its name.
    const named = [jointModelName('J1', 'L1 coxa'), jointModelName('J3', 'Gripper (left)')];
    expect(named).toEqual(['J1_L1_coxa', 'J3_Gripper_left_']);
    expect(matchJoints(project, named)).toEqual({ joints: { J1_L1_coxa: 'J1', J3_Gripper_left_: 'J3' }, missing: [] });
  });
});

describe('playing a policy on the robot', () => {
  const wiring: PolicyWiring = {
    source: 'leapp',
    file: 'p.yaml',
    rate_Hz: 50,
    inputs: [
      { name: 'vel', role: 'base_linear_velocity', elements: ['x', 'y', 'z'] },
      { name: 'gyro', role: 'base_angular_velocity', elements: ['x', 'y', 'z'] },
      { name: 'quat', role: 'base_rotation', elements: ['qw', 'qx', 'qy', 'qz'] },
      { name: 'cmd', role: 'command_velocity', elements: ['lin_vel_x', 'lin_vel_y', 'ang_vel_z'] },
      { name: 'q', role: 'joint_position', elements: ['knee', 'hip', 'slider'] },
      { name: 'qd', role: 'joint_velocity', elements: ['knee', 'hip', 'slider'] },
      { name: 'last', role: 'feedback' },
    ],
    outputs: [{ name: 'target', role: 'joint_position_target', elements: ['hip', 'knee', 'slider'] }, { name: 'raw', role: 'feedback' }],
    feedback: [{ from: 'raw', to: 'last' }],
  };
  // The hip rests at 10°: that is the policy's zero. The slider moves in millimetres, the policy in metres.
  const project = robot(['Hip', 10], ['Knee', 0], ['Slider', 0, 'prismatic']);
  const frame: DriveFrame = { t: 1, position: [0, 0, 0], quaternion: [0.1, 0.2, 0.3, 0.9], joints: { J1: 10 + 90, J2: -45, J3: 250 }, tilt: 0, load: 0, fell: false };
  const motion: DriveMotion = { linear: [0.1, 0.2, 0.3], angular: [1, 2, 3], joints: { J1: 180, J2: -90, J3: 500 } };

  it('feeds it the robot in its own units and order, and sends the joints where it answers', () => {
    const plan = planPolicy(project, model(wiring));
    expect(plan.step_s).toBeCloseTo(0.02);
    const fed = emptyFeedback(plan, { last: 3 });
    expect(fed).toEqual({ last: [0, 0, 0] });
    const obs = observe(plan, frame, motion, { forward_m_s: 0.15, left_m_s: -0.05, turn_rad_s: 0.3 }, fed);
    expect(obs.vel).toEqual([0.1, 0.2, 0.3]);
    expect(obs.gyro).toEqual([1, 2, 3]);
    expect(obs.quat).toEqual([0.9, 0.1, 0.2, 0.3]); // in the order the wiring names
    expect(obs.cmd).toEqual([0.15, -0.05, 0.3]);
    expect(obs.q![0]).toBeCloseTo(-Math.PI / 4); // the knee, first in this input
    expect(obs.q![1]).toBeCloseTo(Math.PI / 2); // the hip, 90° from where it rests
    expect(obs.q![2]).toBeCloseTo(0.25); // metres
    expect(obs.qd![0]).toBeCloseTo(-Math.PI / 2);
    expect(obs.qd![1]).toBeCloseTo(Math.PI);
    expect(obs.qd![2]).toBeCloseTo(0.5);
    expect(obs.last).toEqual([0, 0, 0]);
    expect(Object.keys(obs)).toEqual(wiring.inputs.map((t) => t.name));

    const { targets, fed: next } = act(plan, { target: [Math.PI / 6, -Math.PI / 2, 0.1], raw: [1, 2, 3] });
    expect(targets.J1).toBeCloseTo(10 + 30);
    expect(targets.J2).toBeCloseTo(-90);
    expect(targets.J3).toBeCloseTo(100);
    expect(next).toEqual({ last: [1, 2, 3] });
    expect(() => act(plan, { target: [0, NaN, 0] })).toThrow(/is not 3 numbers/);
    expect(observe(plan, frame, motion, NO_COMMAND, next).last).toEqual([1, 2, 3]);
  });

  it('holds the real wiring to a robot with H1\'s joints', () => {
    const hexapod = robot(...LEGS.map((name): [string, number] => [name.replace('_', ' '), 0]));
    const plan = planPolicy(hexapod, model(h1()));
    expect(Object.keys(plan.joints)).toEqual(LEGS);
    expect(plan.joints.R3_tibia).toMatchObject({ id: 'J18', rest: 0 });
    expect(plan.target.name).toBe('joint_pos');
  });

  it('says why a policy cannot be played on this robot', () => {
    expect(() => planPolicy(project, model(undefined))).toThrow(/has no wiring.*bring the whole folder in/);
    expect(() => planPolicy(robot(['Hip', 0]), model(wiring))).toThrow(/moves 3 joints, 2 of which are no joint of this robot: knee, slider\. This robot's joints: Hip/);
    expect(() => planPolicy(project, model({ ...wiring, inputs: [...wiring.inputs, { name: 'camera', role: 'unknown', kind: 'sensor/camera' }] }))).toThrow(/reads "camera" \(sensor\/camera\), which Robot Studio cannot give it/);
    expect(() => planPolicy(project, model({ ...wiring, outputs: [{ name: 'raw', role: 'feedback' }] }))).toThrow(/no output that says where the joints should go/);
    expect(() => planPolicy(project, model({ ...wiring, feedback: [] }))).toThrow(/which output "last" is fed back from/);
  });
});
