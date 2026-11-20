import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import type { Command } from '@core/commands';
import type { McpContext, ToolRegistrar } from '../mcp';
import { ProjectStore } from '../store';
import { registerFirmwareFileTools } from './firmwareFileTools';

it('gives an agent the robot as a controller\'s program needs it, and the files generated from it (package C4)', () => {
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-code-model-')));
  const run = (cmd: Command) => store.dispatch(cmd, 'test');
  const handlers = new Map<string, (args: Record<string, unknown>) => unknown>();
  const tool: ToolRegistrar = (name, _options, handler) => { handlers.set(name, handler as (args: Record<string, unknown>) => unknown); };
  registerFirmwareFileTools(tool, { store } as McpContext, run);
  const call = (name: string, args: Record<string, unknown> = {}) => handlers.get(name)!(args) as any;

  // A pan servo on a bracket, wired straight to a pin of an ESP32; its joint is driven by that servo.
  const add = (moduleId: string) => String(run({ type: 'part.add', moduleId, position: [0, 0, 0] }).id);
  const [mcu, servo, horn] = [add('controller.esp32-devkit-v1'), add('motor.servo.sg90'), add('motor.servo.sg90')];
  const servoPort = store.lookup('motor.servo.sg90')!.ports!;
  const mate = String(run({ type: 'mate.create', a: { partId: servo, portId: servoPort[0].id }, b: { partId: horn, portId: servoPort[0].id } }).id);
  run({ type: 'joint.define', mateId: mate, joint: { name: 'Pan', min: -80, max: 80, actuator: servo } });
  const signal = store.lookup('motor.servo.sg90')!.pins!.find((p) => p.kind === 'input')!.id;
  run({ type: 'net.connect', name: 'PAN', pins: [{ partId: mcu, pinId: 'D13' }, { partId: servo, pinId: signal }] });

  const listed = call('list_firmware').find((c: any) => c.partId === mcu);
  expect(listed.generated).toBe('pins.h');
  expect(listed.generatedFiles.map((g: any) => g.path)).toEqual(['pins.h', 'robot_model.h', 'robot_motions.h', 'robot_ai.h']);

  const model = call('get_code_model', { partId: mcu });
  expect(model.files.map((f: any) => f.path)).toEqual(['pins.h', 'robot_model.h', 'robot_motions.h', 'robot_ai.h']);
  expect(model.joints).toEqual([expect.objectContaining({ index: 0, name: 'Pan', ident: 'PAN', min: -80, max: 80, parent: -1, actuator: servo, drive: { via: 'pin', pin: 'D13', define: 'PIN_PAN', gpio: '13' }, travel_deg: 180 })]);
  expect([model.commanded, model.driven]).toEqual([1, 1]);
  expect(() => call('get_code_model', { partId: servo })).toThrow(/not a programmable controller/);

  // The generated files are read like any file of the controller, and follow the design.
  const read = (path: string): string => call('read_firmware', { partId: mcu, path }).content[0].text;
  expect(read('robot_model.h')).toContain('#define JOINT_PAN 0');
  expect(read('robot_model.h')).toContain('ROBOT_DRIVE_PIN, -1, PIN_PAN,');
  expect(read('robot_motions.h')).toContain('#define ROBOT_MOTION_COUNT 0');
  run({ type: 'net.disconnect', pins: [{ partId: servo, pinId: signal }] });
  expect(read('robot_model.h')).toContain(`ROBOT_DRIVE_NONE, -1, -1, 180.0f,`);
  expect(call('get_code_model', { partId: mcu }).joints[0].drive).toEqual({ via: 'none', why: `${servo} is not wired` });
  // … and cannot be written by hand.
  expect(() => call('write_firmware', { partId: mcu, path: 'robot_model.h', content: 'x' })).toThrow(/generated from the robot and its wiring/);
});
