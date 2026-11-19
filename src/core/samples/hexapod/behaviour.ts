import type { ControlActionInput } from '../../commands/controls';
import { joints } from '../../joints';
import type { FlowStep, ModuleLookup, Project } from '../../types';
import type { Run } from './assembler';
import { GAIT } from './dims';
import { walkCycle, type Stride } from './gait';
import type { Leg } from './mechanics';

/** The name of the sample's walk, as the tests and the firmware notes refer to it. */
export const WALK = 'Walk forward';

const RAD = Math.PI / 180;
/** Turning on the spot: every foot steps around the middle of the body by this angle. */
const turn = (degrees: number): Stride => (rest) => [-degrees * RAD * rest.y, degrees * RAD * rest.x];

/**
 * What the robot does, beyond standing: the four motions of its tripod gait, each told
 * as a flow that points into the gait controller's code, and the keys and sticks that
 * play them (briefs 37, 38). Everything goes through the same commands an agent uses.
 */
export function buildBehaviour(run: Run, look: () => { project: Project; lookup: ModuleLookup }, legs: Leg[], controller: string): void {
  const { project, lookup } = look();
  const gaits: [string, Stride][] = [
    [WALK, () => [GAIT.demoStride, 0]],
    ['Walk backward', () => [-GAIT.demoStride, 0]],
    ['Turn left', turn(GAIT.demoTurn)],
    ['Turn right', turn(-GAIT.demoTurn)],
  ];
  const code = (path: string, find: string) => ({ partId: controller, path, find });
  const half = GAIT.period / 2;
  // One gait in the firmware walks all four: the flow is the same, only the command differs. Its two tripods are two
  // lanes (brief 197): while one carries the body on the ground, the other lifts and swings — at the same time.
  const tripod = (index: number[]) => index.map((i) => legs[i].id);
  const jointsOf = (ids: string[]) => joints(project).filter((m) => ids.some((id) => m.joint.name.startsWith(`${id} `))).map((m) => m.id);
  const [a, b] = [tripod([0, 2, 4]), tripod([1, 3, 5])];
  const laneA = `Tripod A · ${a.join(' ')}`;
  const laneB = `Tripod B · ${b.join(' ')}`;
  const carry = (lane: string, legIds: string[], span: [number, number]): FlowStep => ({ kind: 'step', lane, title: 'Carry', detail: 'Feet on the ground push the body along', span, joints: jointsOf(legIds), code: code('gait.h', 'along = 0.5f - p * 2.0f;') });
  const swing = (lane: string, legIds: string[], span: [number, number]): FlowStep => ({ kind: 'step', lane, title: 'Lift and swing', detail: 'Feet lift, swing ahead and set down', span, joints: jointsOf(legIds), code: code('gait.h', 'lift = moving ? STEP_LIFT_MM * sinf(PI * u) : 0;') });
  const flow: FlowStep[] = [
    { kind: 'start', title: 'A command arrives', detail: 'A key, a stick or the vision computer asks for a speed', code: code('main.ino', "if (text[0] == 'V') {") },
    carry(laneA, a, [0, half]),
    swing(laneA, a, [half, GAIT.period]),
    swing(laneB, b, [0, half]),
    carry(laneB, b, [half, GAIT.period]),
    { kind: 'end', title: 'No command for a second', detail: 'The robot stops and stands', code: code('main.ino', 'if (now - lastCommandAt > COMMAND_TIMEOUT_MS) gait::command = gait::Command();') },
  ];
  for (const [name, stride] of gaits) {
    run({ type: 'motion.set', name, loop: true, keyframes: walkCycle(project, lookup, legs, stride) });
    run({ type: 'motion.flow', motion: name, steps: flow });
  }

  // How commands reach the robot: both ways give the gait controller the same text lines (main.ino).
  run({ type: 'connection.set', name: 'Wi-Fi', kind: 'wifi', controller, note: 'The gait controller opens its own network; a command is one line of text on UDP port 4210, e.g. "V 40 0 0" for a body speed.' });
  run({ type: 'connection.set', name: 'Vision computer', kind: 'other', controller, note: 'The serial link from the Raspberry Pi: the same lines, from its path finding.' });
  // What the robot can be told to do. Walking arrives over Wi-Fi; a key or a stick gives each control from the window.
  const link = (input: string, label: string, action: ControlActionInput, via?: string) => run({ type: 'control.set', input, label, action, ...(via ? { via } : {}) });
  const play = (motion: string): ControlActionInput => ({ kind: 'motion', motion });
  link('key:KeyW', 'forward', play(WALK), 'Wi-Fi');
  link('key:KeyS', 'back', play('Walk backward'), 'Wi-Fi');
  link('key:KeyA', 'turn left', play('Turn left'), 'Wi-Fi');
  link('key:KeyD', 'turn right', play('Turn right'), 'Wi-Fi');
  link('key:Space', 'stop', { kind: 'stop' }, 'Wi-Fi');
  // One motor on a key: handy for checking a servo's direction on the real robot.
  link('key:KeyZ', 'coxa −5°', { kind: 'joint', joint: 'L1 coxa', step: -5 });
  link('key:KeyX', 'coxa +5°', { kind: 'joint', joint: 'L1 coxa', step: 5 });
  link('pad:axis:1-', 'forward', play(WALK), 'Wi-Fi');
  link('pad:axis:1+', 'back', play('Walk backward'), 'Wi-Fi');
  link('pad:axis:2-', 'turn left', play('Turn left'), 'Wi-Fi');
  link('pad:axis:2+', 'turn right', play('Turn right'), 'Wi-Fi');
  link('pad:button:1', 'stop', { kind: 'stop' }, 'Wi-Fi');
}
