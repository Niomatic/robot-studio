import { Vector3 } from 'three';
import type { KeyframeInput } from '../../commands/motions';
import { chainTo, reach } from '../../ik';
import type { ModuleLookup, Project } from '../../types';
import type { Run } from '../hexapod/assembler';
import type { Leg } from '../hexapod/mechanics';

export interface PoseTrack { name: string; key: string; frames: KeyframeInput[] }
const TAU = Math.PI * 2;

/** All feet remain in one support triangle; these are body poses, never a two-foot walking gait. */
export function poseTracks(project: Project, lookup: ModuleLookup, legs: Leg[]): PoseTrack[] {
  const definitions = [
    { name: 'Body breathe', key: 'KeyB', seconds: 6, target: (p: Vector3, phase: number) => p.clone().add(new Vector3(0, 0, -8 * (1 - Math.cos(TAU * phase)) / 2)) },
    { name: 'Survey turn', key: 'KeyV', seconds: 8, target: (p: Vector3, phase: number) => p.clone().applyAxisAngle(new Vector3(0, 0, 1), -5 * Math.PI / 180 * Math.sin(TAU * phase)) },
    { name: 'Body lean', key: 'KeyN', seconds: 8, target: (p: Vector3, phase: number) => p.clone().sub(new Vector3(0, 0, 125)).applyAxisAngle(new Vector3(1, 0, 0), -3 * Math.PI / 180 * Math.sin(TAU * phase)).add(new Vector3(0, 0, 125)) },
  ];
  return definitions.map(({ name, key, seconds, target }) => {
    const frames: KeyframeInput[] = Array.from({ length: 17 }, (_, n) => ({ at: n * seconds / 16, joints: {} }));
    for (const leg of legs) {
      const foot = project.parts.find((part) => part.id === leg.foot)!;
      const sole = new Vector3(foot.position[0], foot.position[1], 0);
      const chain = chainTo(project, lookup, foot.id);
      let last: number[] | undefined;
      frames.forEach((frame, n) => {
        const found = reach(chain, sole, target(sole, n / 16), last);
        if (found.miss > .1) throw new Error(`${name}: ${leg.id} misses its supported foot target by ${found.miss.toFixed(2)} mm.`);
        last = found.values;
        chain.forEach((link, i) => { frame.joints[link.mate.joint.name] = found.values[i]; });
      });
    }
    frames[frames.length - 1].joints = { ...frames[0].joints };
    return { name, key, frames };
  });
}

export function buildBehaviour(run: Run, tracks: PoseTrack[], controller: string): void {
  run({ type: 'connection.set', name: 'Controller serial', kind: 'other', controller, note: 'Pi 3.3 V UART, 115200 baud. A arms after recorded calibration; M 0/1/2 selects a supported pose; S returns neutral; D disables outputs; L 0/1 switches lighting; H is a heartbeat (send within 10 s to sustain motion). Bench-supported calibration first, then enable CALIBRATED in drivers.h. Remove ESP32 before USB programming; never attach a second USB supply while installed.' });
  tracks.forEach((track, i) => {
    run({ type: 'motion.set', name: track.name, loop: true, keyframes: track.frames });
    run({ type: 'motion.flow', motion: track.name, steps: [
      { kind: 'start', title: 'A supported pose is requested', detail: 'Three feet retain contact; no leg is asked to take an unsupported walking step.', code: { partId: controller, path: 'main.ino', find: 'void handle(const char *text)' } },
      { kind: 'step', title: 'Interpolate the shared joint targets', detail: 'The firmware and studio use the same IK-generated nine-joint keyframes.', span: [0, track.frames[track.frames.length - 1].at], code: { partId: controller, path: 'poses.h', find: 'inline void samplePose(' } },
      { kind: 'end', title: 'Return to the neutral stance', detail: 'Each cycle closes at neutral. A stop command holds the three-foot stance.', code: { partId: controller, path: 'main.ino', find: 'void stopMotion()' } },
    ] });
    run({ type: 'control.set', input: `key:${track.key}`, label: track.name, action: { kind: 'motion', motion: track.name } });
    run({ type: 'control.set', label: `${track.name} · controller`, action: { kind: 'command', controller, send: `M ${i}`, file: 'main.ino', find: 'void handle(const char *text)' }, via: 'Controller serial' });
  });
  run({ type: 'control.set', input: 'key:Space', label: 'Stop pose', action: { kind: 'stop' } });
  for (const on of [true, false]) run({ type: 'control.set', label: on ? 'Lights on' : 'Lights off', action: { kind: 'command', controller, send: `L ${Number(on)}`, file: 'main.ino', find: 'lightsOn =' }, via: 'Controller serial' });
}
