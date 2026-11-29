import { describe, expect, it } from 'vitest';
import { runChecks } from '../checks';
import { applyCommand, type Command } from '../commands';
import { makeLookup } from '../project';
import { buildRobotModel } from '../robotModel';
import { buildSketch } from '../sketch';
import { buildArm } from '../testing/arm';
import { buildLegRobot } from '../testing/legRobot';
import type { ModuleDef, ModuleLookup } from '../types';
import { kinematicChain } from './chain';
import { cFloat, ident, num, quoted, uniqueIdents } from './emit';
import { codeModel, generatedFiles, generatedNames, generatedSource, isGeneratedPath, withGenerated } from './index';
import { motionTables } from './motionsFile';

/** A microcontroller, a Linux computer, a servo driver on I²C with numbered outputs, and a servo — as small as they can be. */
const pin = (id: string, kind: string, more: Record<string, unknown> = {}) => ({ id, name: id, kind, ...more });
const box = { primitives: [{ shape: { type: 'box', size: [10, 10, 4] }, position: [0, 0, 2] }] };
const MCU = {
  id: 'test.mcu', name: 'Test MCU', category: 'controller', geometry: box, specs: {},
  programmable: { platform: 'arduino-avr', fqbn: 'arduino:avr:nano', logicVoltage: 5 },
  pins: [pin('D9', 'io', { gpio: '9', functions: ['PWM'] }), pin('SDA', 'io', { gpio: 'A4', functions: ['I2C_SDA'] }), pin('SCL', 'io', { gpio: 'A5', functions: ['I2C_SCL'] }), pin('TX', 'io', { gpio: '1', functions: ['UART_TX'] })],
};
const PI = {
  id: 'test.pi', name: 'Test Pi', category: 'controller', geometry: box, specs: {},
  programmable: { platform: 'linux', logicVoltage: 3.3 },
  pins: [pin('GPIO15', 'io', { gpio: '15', functions: ['UART_RX'] })],
};
const DRIVER = {
  id: 'test.driver', name: 'Test servo driver', category: 'driver', geometry: box, specs: { i2c_address: '0x40; A0 bridge gives 0x41' },
  pins: [pin('SDA', 'io', { functions: ['I2C_SDA'] }), pin('SCL', 'io', { functions: ['I2C_SCL'] }), pin('PWM0', 'output'), pin('PWM7', 'output')],
};
const SERVO = {
  id: 'test.servo', name: 'Test servo', category: 'motor', geometry: box, specs: { travel_deg: 180, speed_dps: 375, stall_torque_Nm: 2 },
  pins: [pin('SIG', 'input'), pin('V+', 'power_in'), pin('GND', 'ground')],
};

/** The two-link arm with a controller, a driver and a servo on each joint: the shoulder's on the driver, the elbow's on a pin. */
function robot() {
  const t = buildArm();
  for (const module of [MCU, PI, DRIVER, SERVO]) t.run({ type: 'module.define', module: module as unknown as ModuleDef });
  const add = (moduleId: string) => t.run({ type: 'part.add', moduleId, position: [0, 200, 0] }).id as string;
  const [mcu, pi, driver, s1, s2] = [add('test.mcu'), add('test.pi'), add('test.driver'), add('test.servo'), add('test.servo')];
  const wire = (name: string, ...pins: string[]) => t.run({ type: 'net.connect', name, pins: pins.map((p) => ({ partId: p.split('.')[0], pinId: p.split('.')[1] })) });
  wire('SDA', `${mcu}.SDA`, `${driver}.SDA`);
  wire('SCL', `${mcu}.SCL`, `${driver}.SCL`);
  wire('LINK', `${mcu}.TX`, `${pi}.GPIO15`);
  wire('SHOULDER', `${driver}.PWM7`, `${s1}.SIG`);
  wire('ELBOW', `${mcu}.D9`, `${s2}.SIG`);
  const [shoulder, elbow] = t.project.mates.map((m) => m.id);
  t.run({ type: 'joint.define', mateId: shoulder, joint: { name: 'shoulder', min: -90, max: 90, actuator: s1 } });
  t.run({ type: 'joint.define', mateId: elbow, joint: { name: 'elbow', min: -120, max: 120, actuator: s2 } });
  t.run({ type: 'motion.set', name: 'Reach out', loop: true, keyframes: [{ at: 0, joints: { [shoulder]: 0 } }, { at: 1.5, joints: { [shoulder]: 45, [elbow]: -30 } }, { at: 3, joints: { [shoulder]: 0 } }] });
  const lookup: ModuleLookup = (id) => t.project.customModules.find((m) => m.id === id);
  return { ...t, lookup, mcu, pi, driver, s1, s2, shoulder, elbow, get project() { return t.project; } };
}

describe('source helpers', () => {
  it('writes numbers, names and strings that C and Python both read', () => {
    expect([num(1.23456789), num(-0.00001), num(40), cFloat(40), cFloat(0.5), cFloat(-0)]).toEqual(['1.2346', '0', '40', '40.0f', '0.5f', '0.0f']);
    expect([ident('L1 coxa'), ident('  pan/tilt '), ident('—')]).toEqual(['L1_COXA', 'PAN_TILT', 'X']);
    expect(uniqueIdents(['knee', 'Knee', 'hip'])).toEqual(['KNEE', 'KNEE_2', 'HIP']);
    expect(quoted('say "hi"\\now\né')).toBe('"say \\"hi\\"\\\\now??"');
  });
});

describe('the kinematic tree (package C4)', () => {
  it('says what each joint hangs on, where its axis is from its parent\'s, and where each limb ends', () => {
    const t = robot();
    const chain = kinematicChain(t.project, t.lookup);
    expect(chain.joints.map((j) => [j.name, j.parent, j.origin, j.axis])).toEqual([
      ['shoulder', -1, [0, 0, 10], [0, 0, 1]],
      // The elbow is at the tip of the upper arm: 100 mm out and 4 mm up from the shoulder.
      ['elbow', 0, [100, 0, 4], [0, 0, 1]],
    ]);
    expect(chain.limbs).toEqual([{ name: 'Limb 1', joints: [0, 1], tip: [100, 0, 2], lengths: [100, 100] }]);
    expect(chain.notes).toEqual([]);
  });

  it('is written at rest, whatever pose the robot stands in', () => {
    const t = robot();
    const before = kinematicChain(t.project, t.lookup);
    t.run({ type: 'joint.move', values: { [t.shoulder]: 60, [t.elbow]: -45 } });
    expect(kinematicChain(t.project, t.lookup)).toEqual(before);
  });

  it('is the tree of the robot description the simulators get: a joint hangs on the joint that carries its parent body (package L2)', () => {
    for (const { project, lookup } of [robot(), buildLegRobot()]) {
      const chain = kinematicChain(project, lookup);
      const model = buildRobotModel(project, lookup);
      expect(chain.joints.map((j) => j.id).sort()).toEqual(model.joints.map((j) => j.id).sort());
      const inModel = (id: string) => model.joints.find((j) => j.id === id)!;
      for (const joint of chain.joints) {
        const mine = inModel(joint.id);
        const carrier = model.joints.find((j) => j.child === mine.parent);
        expect(joint.parent < 0 ? undefined : chain.joints[joint.parent]!.id).toBe(carrier?.id);
        expect(joint.type).toBe(mine.type);
      }
    }
  });
});

describe('how a controller commands the robot (package C4)', () => {
  it('follows the wiring from the part that drives a joint to a pin of the controller or a channel of a driver it reaches', () => {
    const t = robot();
    const model = codeModel(t.project, t.lookup, t.mcu);
    expect(model.joints.map((j) => [j.ident, j.drive])).toEqual([
      ['SHOULDER', { via: 'channel', device: t.driver, pin: 'PWM7', channel: 7 }],
      ['ELBOW', { via: 'pin', pin: 'D9', define: 'PIN_ELBOW', gpio: '9' }],
    ]);
    expect(model.joints[0]).toMatchObject({ travel_deg: 180, speed_dps: 375, stall_Nm: 2, actuator: t.s1 });
    // The driver on I²C with the first address its module names, and the other computer on the serial line; a servo is not a device.
    expect(model.devices.map((d) => [d.part, d.links, d.address, d.addressNote])).toEqual([
      [t.pi, ['uart'], undefined, undefined],
      [t.driver, ['i2c'], 0x40, '0x40; A0 bridge gives 0x41'],
    ]);
    expect([model.commanded, model.driven]).toEqual([2, 2]);
  });

  it('says why a controller cannot command a joint', () => {
    const t = robot();
    const fromPi = codeModel(t.project, t.lookup, t.pi);
    expect(fromPi.joints.map((j) => j.drive)).toEqual([
      { via: 'none', why: `it is wired to ${t.driver}, which ${t.pi} does not reach` },
      { via: 'none', why: `${t.mcu} commands it: tell ${t.mcu} over the link to it` },
    ]);
    expect(fromPi.commanded).toBe(0);
    t.run({ type: 'net.disconnect', pins: [{ partId: t.s2, pinId: 'SIG' }] });
    expect(codeModel(t.project, t.lookup, t.mcu).joints[1].drive).toEqual({ via: 'none', why: `${t.s2} is not wired` });
  });

  it('lists the commands a controller handles by itself', () => {
    const t = robot();
    t.run({ type: 'control.set', label: 'Lamp on', action: { kind: 'command', controller: t.mcu, send: 'L1' } });
    expect(codeModel(t.project, t.lookup, t.mcu).commands).toEqual([{ ident: 'LAMP_ON', label: 'Lamp on', send: 'L1' }]);
    expect(codeModel(t.project, t.lookup, t.pi).commands).toEqual([]);
  });

  it('reports the driven joints no controller reaches, once there is a controller', () => {
    const t = robot();
    const found = () => runChecks(t.project, t.lookup).filter((i) => i.code === 'code.joint_unreachable');
    expect(found()).toEqual([]);
    t.run({ type: 'net.disconnect', pins: [{ partId: t.s1, pinId: 'SIG' }] });
    expect(found()).toMatchObject([{ severity: 'info', parts: [t.s1] }]);
    expect(found()[0].message).toMatch(/1 driven joint cannot be commanded by any controller yet \(shoulder\)/);
  });
});

describe('the generated files (package C4)', () => {
  it('are named by the controller\'s language and cannot be written by hand', () => {
    const t = robot();
    const names = (id: string) => generatedNames(t.lookup(t.project.parts.find((p) => p.id === id)!.moduleId)!).map((g) => g.path);
    expect(names(t.mcu)).toEqual(['pins.h', 'robot_model.h', 'robot_motions.h', 'robot_ai.h']);
    expect(names(t.pi)).toEqual(['pins.py', 'robot_model.py', 'robot_motions.py', 'robot_ai.py']);
    expect(isGeneratedPath(t.lookup('test.mcu'), 'robot_model.h')).toBe(true);
    expect(isGeneratedPath(t.lookup('test.mcu'), 'robot_model.py')).toBe(false);
    expect(isGeneratedPath(t.lookup('test.servo'), 'pins.h')).toBe(false);
    for (const path of ['pins.h', 'robot_model.h', 'robot_motions.h', 'robot_ai.h']) {
      expect(() => t.run({ type: 'firmware.write', partId: t.mcu, path, content: 'x' })).toThrow(/is generated from .* and cannot be written/);
    }
    // A name that is natural for a file of one's own stays free.
    expect(t.run({ type: 'firmware.write', partId: t.mcu, path: 'robot.h', content: '// mine' })).toMatchObject({ created: true });
    expect(generatedSource(t.project, t.lookup, t.mcu, 'robot.h')).toBeNull();
    expect(generatedSource(t.project, t.lookup, t.s1, 'pins.h')).toBeNull();
  });

  it('write the robot model as C that an Arduino sketch includes', () => {
    const t = robot();
    const text = generatedSource(t.project, t.lookup, t.mcu, 'robot_model.h')!;
    expect(text).toContain('#pragma once');
    expect(text).toContain('#include "pins.h"');
    expect(text).toContain('#define ROBOT_JOINT_COUNT 2');
    expect(text).toContain('#define JOINT_SHOULDER 0');
    expect(text).toContain('#define JOINT_ELBOW 1');
    expect(text).toContain(`#define DEVICE_${t.driver} 1`);
    expect(text).toContain(`{"${t.driver}", "Test servo driver", 0x40},  // i2c — the module says: 0x40; A0 bridge gives 0x41`);
    expect(text).toContain(`{"shoulder", ROBOT_REVOLUTE, -90.0f, 90.0f, 0.0f, -1, {0.0f, 0.0f, 10.0f}, {0.0f, 0.0f, 1.0f}, ROBOT_DRIVE_CHANNEL, DEVICE_${t.driver}, 7, 180.0f, 375.0f, 0.0f},  // ${t.s1} · ${t.driver}.PWM7`);
    expect(text).toContain(`{"elbow", ROBOT_REVOLUTE, -120.0f, 120.0f, 0.0f, 0, {100.0f, 0.0f, 4.0f}, {0.0f, 0.0f, 1.0f}, ROBOT_DRIVE_PIN, -1, PIN_ELBOW, 180.0f, 375.0f, 0.0f},  // ${t.s2} · pin D9`);
    expect(text).toContain('{"Limb 1", 2, {0, 1}, {100.0f, 100.0f}, {100.0f, 0.0f, 2.0f}},');
    // Braces and parentheses balance, and outside its comments the file is printable ASCII: nothing a name could do breaks it.
    for (const [open, close] of [['{', '}'], ['(', ')'], ['[', ']']]) expect(text.split(open).length).toBe(text.split(close).length);
    const code = text.split('\n').map((line) => line.replace(/\s*\/\/.*$/, '')).join('\n');
    expect(/^[\x20-\x7e\n]*$/.test(code)).toBe(true);
  });

  it('write the same model as a Python module for a Linux computer', () => {
    const t = robot();
    const text = generatedSource(t.project, t.lookup, t.pi, 'robot_model.py')!;
    expect(text).toContain('import pins');
    expect(text).toContain('ROBOT_NAME = "arm"');
    expect(text).toContain('JOINT = {"shoulder": 0, "elbow": 1}');
    expect(text).toContain('{"name": "shoulder", "type": "revolute", "min": -90.0, "max": 90.0, "rest": 0.0, "parent": -1, "origin": (0.0, 0.0, 10.0), "axis": (0.0, 0.0, 1.0), "drive": None, "travel": 180.0, "speed": 375.0, "per_rev": None},');
    expect(text).toContain('{"name": "Limb 1", "joints": (0, 1), "lengths": (100.0, 100.0), "tip": (100.0, 0.0, 2.0)},');
    expect(generatedSource(t.project, t.lookup, t.mcu, 'robot_model.py')).toBeNull();
  });

  it('tabulate every motion: each joint at each keyframe, at rest where the motion leaves it alone', () => {
    const t = robot();
    expect(motionTables(t.project)).toEqual([{ ident: 'REACH_OUT', name: 'Reach out', loop: true, duration: 3, times: [0, 1.5, 3], rows: [[0, -30], [45, -30], [0, -30]] }]);
    const c = generatedSource(t.project, t.lookup, t.mcu, 'robot_motions.h')!;
    expect(c).toContain('#define ROBOT_MOTION_JOINTS 2');
    expect(c).toContain('static const float MOTION_REACH_OUT_T[3] = {0.0f, 1.5f, 3.0f};');
    expect(c).toContain('  {45.0f, -30.0f},');
    expect(c).toContain('{"Reach out", 3, 3.0f, 1, MOTION_REACH_OUT_T, &MOTION_REACH_OUT_Q[0][0]},');
    const py = generatedSource(t.project, t.lookup, t.pi, 'robot_motions.py')!;
    expect(py).toContain('"Reach out": {');
    expect(py).toContain('            (45.0, -30.0),');
  });

  it('say so when there is nothing to tabulate, without leaving an empty array a compiler refuses', () => {
    const t = buildArm();
    t.run({ type: 'module.define', module: MCU as unknown as ModuleDef });
    const mcu = t.run({ type: 'part.add', moduleId: 'test.mcu' }).id as string;
    const lookup: ModuleLookup = (id) => t.project.customModules.find((m) => m.id === id);
    const motions = generatedSource(t.project, lookup, mcu, 'robot_motions.h')!;
    expect(motions).toContain('#define ROBOT_MOTION_COUNT 0');
    expect(motions).not.toContain('ROBOT_MOTIONS[');
    const model = generatedSource(t.project, lookup, mcu, 'robot_model.h')!;
    expect(model).toContain('#define ROBOT_DEVICE_COUNT 0');
    expect(model).not.toContain('ROBOT_DEVICES[');
  });

  it('go into the sketch with the controller\'s own files, and follow the design', () => {
    const t = robot();
    t.run({ type: 'firmware.write', partId: t.mcu, path: 'main.ino', content: '#include "robot_model.h"\nvoid setup() {}\nvoid loop() {}\n' });
    expect(buildSketch(t.project, t.lookup, t.mcu).files.map((f) => f.path)).toEqual(['main.ino', 'pins.h', 'robot_model.h', 'robot_motions.h', 'robot_ai.h']);
    expect(withGenerated(t.project, t.lookup, t.mcu, [{ path: 'pins.h', content: '// an older project\'s own' }]).map((f) => [f.path, f.content.length < 40])).toEqual([['pins.h', true], ['robot_model.h', false], ['robot_motions.h', false], ['robot_ai.h', false]]);
    // The same project gives the same text without working it out again; a changed design gives a new one.
    const first = generatedFiles(t.project, t.lookup, t.mcu);
    expect(generatedFiles(t.project, t.lookup, t.mcu)[1].content).toBe(first[1].content);
    t.run({ type: 'joint.define', mateId: t.elbow, joint: { name: 'elbow', min: -100, max: 100, actuator: t.s2 } });
    expect(generatedSource(t.project, t.lookup, t.mcu, 'robot_model.h')).toContain('{"elbow", ROBOT_REVOLUTE, -100.0f, 100.0f,');
  });

  it('resolve standard parts through the project\'s own lookup', () => {
    const t = robot();
    const lookup = makeLookup(t.project, () => undefined);
    expect(codeModel(t.project, lookup, t.mcu).commanded).toBe(2);
    const moved = applyCommand(t.project, { type: 'joint.move', values: { [t.shoulder]: 30 } } as Command, lookup).project;
    expect(generatedSource(moved, lookup, t.mcu, 'robot_model.h')).toBe(generatedSource(t.project, lookup, t.mcu, 'robot_model.h'));
  });
});
