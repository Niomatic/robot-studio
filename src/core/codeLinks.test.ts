import { describe, expect, it } from 'vitest';
import { fileLinks } from './codeLinks';
import { buildArm } from './testing/arm';

const code = '#include "pins.h"\nvoid wave() {\n  digitalWrite(PIN_LAMP, HIGH);\n  shoulder.write(40);\n}\nvoid lampOn() { digitalWrite(PIN_LAMP, HIGH); }\n';

/** The test arm with a controller whose pin 3 drives a lamp, its code, a motion that points into it and two controls. */
function setup() {
  const arm = buildArm();
  arm.run({ type: 'module.define', module: { id: 'test.mcu', name: 'Controller', geometry: { primitives: [{ shape: { type: 'box', size: [20, 20, 2] }, position: [0, 0, 1] }] }, programmable: { platform: 'arduino-avr', logicVoltage: 5 }, pins: [{ id: 'D3', name: 'D3', kind: 'io', gpio: '3', position: [0, 0, 0] }] } });
  arm.run({ type: 'module.define', module: { id: 'test.lamp', name: 'Lamp', geometry: { primitives: [{ shape: { type: 'box', size: [5, 5, 5] }, position: [0, 0, 2] }] }, pins: [{ id: 'A', name: 'A', kind: 'passive', position: [0, 0, 0] }] } });
  const board = arm.run({ type: 'part.add', moduleId: 'test.mcu', position: [200, 0, 0] }).id as string;
  const lamp = arm.run({ type: 'part.add', moduleId: 'test.lamp', position: [240, 0, 0] }).id as string;
  arm.run({ type: 'net.connect', name: 'LAMP', pins: [{ partId: board, pinId: 'D3' }, { partId: lamp, pinId: 'A' }] });
  arm.run({ type: 'firmware.write', partId: board, path: 'main.ino', content: code });
  arm.run({ type: 'motion.set', name: 'Wave', loop: true, keyframes: [{ at: 0, joints: { shoulder: 0 } }, { at: 1, joints: { shoulder: 40 } }] });
  arm.run({ type: 'motion.flow', motion: 'Wave', steps: [{ kind: 'step', title: 'Arm goes up', span: [0, 1], code: { partId: board, path: 'main.ino', find: 'shoulder.write(40);' } }] });
  arm.run({ type: 'connection.set', name: 'Wi-Fi', kind: 'wifi', controller: 'Controller' });
  arm.run({ type: 'control.set', input: 'key:KeyW', action: { kind: 'motion', motion: 'Wave' }, via: 'Wi-Fi' });
  arm.run({ type: 'control.set', label: 'Lamp on', action: { kind: 'command', controller: 'Controller', send: 'lamp on', file: 'main.ino', find: 'lampOn()' } });
  return { arm, board, lamp };
}

describe('what a source file is to the robot', () => {
  it('finds the pins it names, the motion steps that point into it and the controls that reach its board', () => {
    const { arm, board, lamp } = setup();
    const links = fileLinks(arm.project, arm.lookup, board, 'main.ino', code);
    expect(links.pins).toEqual([expect.objectContaining({ define: 'PIN_LAMP', gpio: '3', net: 'LAMP', peers: [`${lamp}.A`], line: 3 })]);
    expect(links.motions).toEqual([{ motionId: arm.project.motions[0].id, motion: 'Wave', step: 'Arm goes up', line: 4 }]);
    expect(links.controls).toEqual([
      expect.objectContaining({ name: 'Wave', input: 'key:KeyW', via: 'Wi-Fi' }),
      expect.objectContaining({ name: 'Lamp on', line: 6 }),
    ]);
  });

  it('says nothing of another file of the same board', () => {
    const { arm, board } = setup();
    const links = fileLinks(arm.project, arm.lookup, board, 'other.h', '// nothing here\n');
    expect(links.pins).toEqual([]);
    expect(links.motions).toEqual([]);
    expect(links.controls.map((c) => c.line)).toEqual([undefined, undefined]);
  });
});
