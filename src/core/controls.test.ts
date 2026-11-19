import { describe, expect, it } from 'vitest';
import { controlName, describeConnection, describeControl, inputName } from './controls';
import { codeOf, flowLanes, liveStep, liveSteps, stepProgress } from './flow';
import { motionIssues } from './motionChecks';
import { buildArm } from './testing/arm';

/** The two-link test arm with a motion that waves it. */
function setup() {
  const arm = buildArm();
  arm.run({ type: 'motion.set', name: 'Wave', loop: true, keyframes: [{ at: 0, joints: { shoulder: 0 } }, { at: 0.5, joints: { shoulder: 40 } }, { at: 1, joints: { shoulder: 0 } }] });
  return arm;
}

/** Puts a controller beside the arm, so there is somewhere for code to be; returns its part id. */
function addBoard(arm: ReturnType<typeof buildArm>): string {
  arm.run({ type: 'module.define', module: { id: 'test.mcu', name: 'Controller', geometry: { primitives: [{ shape: { type: 'box', size: [20, 20, 2] }, position: [0, 0, 1] }] }, programmable: { platform: 'arduino-avr', logicVoltage: 5 } } });
  return arm.run({ type: 'part.add', moduleId: 'test.mcu', position: [200, 0, 0] }).id as string;
}

describe('inputs linked to what the robot does', () => {
  it('reads an input the way a person does', () => {
    expect(inputName('key:KeyW')).toBe('W');
    expect(inputName('key:Space')).toBe('Space');
    expect(inputName('key:ArrowUp')).toBe('↑');
    expect(inputName('pad:button:0')).toBe('Pad A');
    expect(inputName('pad:axis:1-')).toBe('Left stick up');
  });

  it('links a key to a motion, a motor or stop, one link per input', () => {
    const t = setup();
    expect(t.run({ type: 'control.set', input: 'key:KeyW', label: 'wave', action: { kind: 'motion', motion: 'Wave' } })).toMatchObject({ id: 'IN1', reads: 'W', does: 'plays Wave while held' });
    t.run({ type: 'control.set', input: 'key:KeyZ', action: { kind: 'joint', joint: 'elbow', step: -5 } });
    t.run({ type: 'control.set', input: 'key:Space', action: { kind: 'stop' } });
    expect(t.project.controls.map((c) => describeControl(t.project, c))).toEqual(['plays Wave while held', 'moves elbow by -5° each press', 'stops and stands']);
    // The same input again replaces its link and keeps its id.
    t.run({ type: 'control.set', input: 'key:KeyW', action: { kind: 'motion', motion: 'Wave', mode: 'once' } });
    expect(t.project.controls).toHaveLength(3);
    expect(t.project.controls[0]).toMatchObject({ id: 'IN1', action: { kind: 'motion', mode: 'once' } });
    t.run({ type: 'control.remove', control: 'key:Space' });
    expect(t.project.controls.map((c) => c.input)).toEqual(['key:KeyW', 'key:KeyZ']);
  });

  it('refuses an input it cannot read, a motion that is not there and a step that is no step', () => {
    const t = setup();
    expect(() => t.run({ type: 'control.set', input: 'W', action: { kind: 'stop' } })).toThrow(/key:<KeyboardEvent.code>/);
    expect(() => t.run({ type: 'control.set', input: 'key:KeyW', action: { kind: 'motion', motion: 'Dance' } })).toThrow(/does not exist/);
    expect(() => t.run({ type: 'control.set', input: 'key:KeyZ', action: { kind: 'joint', joint: 'elbow', step: 0 } })).toThrow(/not 0/);
  });

  it('drops a link when its motion is removed', () => {
    const t = setup();
    t.run({ type: 'control.set', input: 'key:KeyW', action: { kind: 'motion', motion: 'Wave' } });
    t.run({ type: 'control.set', input: 'key:Space', action: { kind: 'stop' } });
    t.run({ type: 'motion.remove', id: 'Wave' });
    expect(t.project.controls.map((c) => c.input)).toEqual(['key:Space']);
  });
});

describe('a motion told as a flow', () => {
  const code = 'void wave() {\n  shoulder.write(40);\n  delay(500);\n  shoulder.write(0);\n}\n';

  it('keeps steps with their moment and the code behind them, and finds the live step and its lines', () => {
    const t = setup();
    const partId = addBoard(t);
    t.run({ type: 'firmware.write', partId, path: 'wave.ino', content: code });
    t.run({
      type: 'motion.flow',
      motion: 'Wave',
      steps: [
        { kind: 'start', title: 'When W is held' },
        { kind: 'step', title: 'Arm goes up', span: [0, 0.5], code: { partId, path: 'wave.ino', find: 'shoulder.write(40);' } },
        { kind: 'step', title: 'Arm comes down', span: [0.5, 1], code: { partId, path: 'wave.ino', find: 'shoulder.write(0);' } },
      ],
    });
    const motion = t.project.motions[0];
    expect(motion.flow!.steps).toHaveLength(3);
    expect(liveStep(motion, 0.2)).toBe(1);
    expect(liveStep(motion, 0.7)).toBe(2);
    // The motion repeats: 1.2 s is 0.2 s again.
    expect(liveStep(motion, 1.2)).toBe(1);
    expect(codeOf(t.project, motion.flow!.steps[1], 1)).toMatchObject({ path: 'wave.ino', line: 2, first: 1, lines: ['void wave() {', '  shoulder.write(40);', '  delay(500);'] });
    expect(motionIssues(t.project, t.lookup).filter((i) => i.code === 'motion.flow_code')).toEqual([]);
  });

  it('refuses code that is not in the file, and warns when the code is rewritten later', () => {
    const t = setup();
    const partId = addBoard(t);
    t.run({ type: 'firmware.write', partId, path: 'wave.ino', content: code });
    const step = { kind: 'step' as const, title: 'Arm goes up', span: [0, 0.5] as [number, number], code: { partId, path: 'wave.ino', find: 'shoulder.write(40);' } };
    expect(() => t.run({ type: 'motion.flow', motion: 'Wave', steps: [{ ...step, code: { ...step.code, find: 'elbow.write(1);' } }] })).toThrow(/is not in/);
    expect(() => t.run({ type: 'motion.flow', motion: 'Wave', steps: [{ ...step, span: [0.5, 3] }] })).toThrow(/inside the motion/);
    t.run({ type: 'motion.flow', motion: 'Wave', steps: [step] });
    t.run({ type: 'firmware.write', partId, path: 'wave.ino', content: code.replace('40', '45') });
    expect(motionIssues(t.project, t.lookup).filter((i) => i.code === 'motion.flow_code')).toHaveLength(1);
    t.run({ type: 'motion.flow', motion: 'Wave', steps: null });
    expect(t.project.motions[0].flow).toBeUndefined();
  });
});

describe('actions on lanes run at the same time (brief 197)', () => {
  it('keeps the lane and the joints of each action, lights one action on every lane, and says how far through it is', () => {
    const t = setup();
    t.run({
      type: 'motion.flow',
      motion: 'Wave',
      steps: [
        { kind: 'start', title: 'When W is held' },
        { kind: 'step', lane: 'Shoulder', title: 'Up', span: [0, 0.5], joints: ['shoulder'] },
        { kind: 'step', lane: 'Elbow', title: 'Bend', span: [0.25, 1], joints: ['elbow'] },
        { kind: 'step', lane: 'Shoulder', title: 'Down', span: [0.5, 1] },
        { kind: 'end', title: 'W is let go' },
      ],
    });
    const motion = t.project.motions[0];
    const shoulder = t.project.mates.find((m) => m.joint?.name === 'shoulder')!.id;
    expect(motion.flow!.steps[1]).toMatchObject({ lane: 'Shoulder', joints: [shoulder] });
    expect(flowLanes(motion)).toEqual([
      { name: 'Shoulder', steps: [1, 3] },
      { name: 'Elbow', steps: [2] },
    ]);
    expect(liveSteps(motion, 0.3)).toEqual([1, 2]);
    expect(liveSteps(motion, 0.1)).toEqual([1]);
    expect(stepProgress(motion, motion.flow!.steps[2], 0.625)).toBeCloseTo(0.5);
    expect(stepProgress(motion, motion.flow!.steps[2], 0.1)).toBeNull();
  });

  it('refuses two actions of one lane at once, and a lane on a start', () => {
    const t = setup();
    const up = { kind: 'step' as const, lane: 'Arm', title: 'Up', span: [0, 0.6] as [number, number] };
    expect(() => t.run({ type: 'motion.flow', motion: 'Wave', steps: [up, { ...up, title: 'Down', span: [0.5, 1] }] })).toThrow(/overlap/);
    expect(() => t.run({ type: 'motion.flow', motion: 'Wave', steps: [{ kind: 'start', title: 'Go', lane: 'Arm' }] })).toThrow(/only a "step"/);
    expect(() => t.run({ type: 'motion.flow', motion: 'Wave', steps: [{ ...up, joints: ['knee'] }] })).toThrow();
    // On lanes of their own they may overlap.
    t.run({ type: 'motion.flow', motion: 'Wave', steps: [up, { ...up, lane: 'Hand', title: 'Open', span: [0.5, 1] }] });
    expect(flowLanes(t.project.motions[0]).map((l) => l.name)).toEqual(['Arm', 'Hand']);
  });
});

describe('controls are more general than motions, and commands reach the robot by connections', () => {
  it('makes a control that is a command a board handles by itself, with or without a key', () => {
    const t = setup();
    const board = addBoard(t);
    t.run({ type: 'firmware.write', partId: board, path: 'lamp.ino', content: 'void lampOn() { digitalWrite(LAMP, HIGH); }' });
    // No key: it is given over a connection only.
    const made = t.run({ type: 'control.set', label: 'Lamp on', action: { kind: 'command', controller: 'Controller', send: 'lamp on', file: 'lamp.ino', find: 'lampOn()' } });
    expect(made).toMatchObject({ name: 'Lamp on', does: `sends "lamp on" to Controller, which handles it in lamp.ino` });
    expect(made.input).toBeUndefined();
    const lamp = t.project.controls[0];
    expect(lamp.action).toEqual({ kind: 'command', controller: board, send: 'lamp on', file: 'lamp.ino', find: 'lampOn()' });
    // Changed by its id: now a key gives it too.
    t.run({ type: 'control.set', control: lamp.id, input: 'key:KeyL', action: { kind: 'command', controller: board, send: 'lamp on' } });
    expect(t.project.controls).toHaveLength(1);
    expect(t.project.controls[0].input).toBe('key:KeyL');
    // A second control is made beside it; a key gives one control only.
    t.run({ type: 'control.set', action: { kind: 'motion', motion: 'Wave' } });
    expect(t.project.controls.map((c) => controlName(t.project, c))).toEqual(['Lamp on', 'Wave']);
    expect(() => t.run({ type: 'control.set', control: t.project.controls[1].id, input: 'key:KeyL', action: { kind: 'stop' } })).toThrow(/already gives Lamp on/);
    expect(() => t.run({ type: 'control.set', action: { kind: 'command', controller: board, send: 'x', file: 'none.ino' } })).toThrow(/has no file/);
    expect(() => t.run({ type: 'control.set', action: { kind: 'command', controller: board, send: 'x', file: 'lamp.ino', find: 'buzzer' } })).toThrow(/is not in lamp.ino/);
    expect(() => t.run({ type: 'control.set', action: { kind: 'command', controller: t.project.parts[0].id, send: 'x' } })).toThrow(/runs no program/);
  });

  it('keeps the ways commands reach the robot, and lets a control say which it comes by', () => {
    const t = setup();
    const board = addBoard(t);
    const wifi = t.run({ type: 'connection.set', name: 'Wi-Fi', kind: 'wifi', controller: 'Controller', note: 'UDP port 4210' });
    expect(wifi).toMatchObject({ id: 'CN1', kind: 'wifi', controller: board, reads: 'Wi-Fi to Controller' });
    // The same name again changes it.
    t.run({ type: 'connection.set', name: 'Wi-Fi', kind: 'wifi', controller: null });
    expect(t.project.connections).toEqual([{ id: 'CN1', name: 'Wi-Fi', kind: 'wifi', note: 'UDP port 4210' }]);
    expect(describeConnection(t.project, t.project.connections![0])).toBe('Wi-Fi');
    t.run({ type: 'control.set', input: 'key:KeyW', action: { kind: 'motion', motion: 'Wave' }, via: 'Wi-Fi' });
    expect(t.project.controls[0].via).toBe('CN1');
    expect(() => t.run({ type: 'control.set', input: 'key:KeyS', action: { kind: 'stop' }, via: 'Bluetooth' })).toThrow(/does not exist/);
    expect(() => t.run({ type: 'connection.set', name: 'Cloud', kind: 'telepathy' as never })).toThrow(/kind is one of/);
    // A connection that goes takes nothing with it but its name on the controls.
    t.run({ type: 'connection.remove', connection: 'Wi-Fi' });
    expect(t.project.connections).toEqual([]);
    expect(t.project.controls[0].via).toBeUndefined();
  });

  it('lets a command go with its board, and a connection forget a board that is gone', () => {
    const t = setup();
    const board = addBoard(t);
    t.run({ type: 'connection.set', name: 'Cable', kind: 'usb', controller: board });
    t.run({ type: 'control.set', label: 'Beep', action: { kind: 'command', controller: board, send: 'beep' } });
    t.run({ type: 'control.set', input: 'key:Space', action: { kind: 'stop' } });
    t.run({ type: 'part.remove', ids: [board] });
    expect(t.project.controls.map((c) => c.action.kind)).toEqual(['stop']);
    expect(t.project.connections).toEqual([{ id: 'CN1', name: 'Cable', kind: 'usb' }]);
  });
});
