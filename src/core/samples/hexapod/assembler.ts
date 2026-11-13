import type { Matrix4 } from 'three';
import type { Command } from '../../commands';
import { poseMatrix } from '../../math';
import type { JointType, Vec3 } from '../../types';
import { poseOf } from './kit';

export type Run = (cmd: Command) => Record<string, unknown>;

const M3_NUT = 'fastener.nut.hex-m3';

/**
 * Puts a robot together through commands, the way an agent would — and checks its own
 * work: a part placed at a computed pose and then mated must not be moved by the mate,
 * otherwise a port or a dimension is wrong and the build stops with the part's name.
 */
export class Assembler {
  constructor(private run: Run) {}

  group(name: string, parentId?: string): string {
    return this.run({ type: 'assembly.create', name, ...(parentId ? { parentId } : {}) }).id as string;
  }

  /** Adds a part; with `pose` it is placed there, without it it waits at the origin for a mate to place it. */
  add(moduleId: string, group: string, name?: string, pose?: Matrix4, rotation?: Vec3): string {
    const placed = pose ? poseOf(pose) : { position: [0, 0, 0] as Vec3, rotation: rotation ?? ([0, 0, 0] as Vec3) };
    return this.run({ type: 'part.add', moduleId, assemblyId: group, ...(name ? { name } : {}), ...placed }).id as string;
  }

  /** Mates port `b` ("PART.port") onto port `a`. `expect` is where part b was meant to be already. */
  mate(a: string, b: string, opts: { offset?: number; angle?: number; expect?: Matrix4 } = {}): string {
    const ref = (text: string) => ({ partId: text.slice(0, text.indexOf('.')), portId: text.slice(text.indexOf('.') + 1) });
    const out = this.run({ type: 'mate.create', a: ref(a), b: ref(b), offset: opts.offset, angle: opts.angle });
    if (opts.expect) {
      const got = poseMatrix(out.position as Vec3, out.rotation as Vec3).elements;
      const want = opts.expect.elements;
      const off = Math.max(...got.map((v, i) => Math.abs(v - want[i]) * (i >= 12 ? 1 : 50)));
      if (off > 0.02) throw new Error(`Sample build: mating ${b} onto ${a} moved the part by ${off.toFixed(3)} (mm, or 1/50 of a direction) — a port or a dimension is wrong.`);
    }
    return out.id as string;
  }

  /** A part placed at `pose` and held there by a mate that must agree with it. */
  fixed(moduleId: string, group: string, name: string, pose: Matrix4, a: string, bPort: string, offset = 0): string {
    const id = this.add(moduleId, group, name, pose);
    this.mate(a, `${id}.${bPort}`, { offset, expect: pose });
    return id;
  }

  /** A socket-head screw driven into the seat port `seat`. Returns its id so a nut can go on it. */
  screw(size: string, seat: string, group: string): string {
    const id = this.add(`fastener.screw.shcs-${size}`, group);
    this.mate(seat, `${id}.shank`);
    return id;
  }

  /** A nut on a screw, `offset` mm from under the screw head to the middle of the nut. `yaw` and `angle` line a captive nut up with its pocket. */
  nut(screw: string, offset: number, group: string, opts: { module?: string; yaw?: number; angle?: number } = {}): string {
    const id = this.add(opts.module ?? M3_NUT, group, undefined, undefined, [0, 0, opts.yaw ?? 0]);
    this.mate(`${screw}.shank`, `${id}.bore`, { offset, angle: opts.angle });
    return id;
  }

  /** Turns a mate into a joint driven by `actuator`. */
  joint(mateId: string, name: string, travel: readonly [number, number], actuator: string, type: JointType = 'revolute'): void {
    this.run({ type: 'joint.define', mateId, joint: { type, name, min: travel[0], max: travel[1], actuator } });
  }
}
