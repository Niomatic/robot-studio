import { useEffect, useMemo, useRef, useState } from 'react';
import { Vector3, type Matrix4 } from 'three';
import type { Pose } from '@core/joints';
import { poseMatrix } from '@core/math';
import type { PartInstance, Project } from '@core/types';
import { request } from '@/state/store';

/** The wires as they lie, by id: points of each, flat xyz, in the frame the robot is drawn in. */
export type WireShapes = Record<string, number[]>;

/** A wire as the server laid it: its points, and which of them each tie holds, with the part that tie is on. */
interface Lying {
  points: number[];
  pins: { at: number; part: string }[];
}

/** The wires as the server laid them, and what that was for: where their parts stood, and what each wire was. */
interface Settled {
  wires: Record<string, Lying>;
  poses: Map<string, Pose>;
  made: Map<string, string>;
}

const NONE: WireShapes = {};
const STILL: [number, number, number] = [0, 0, 0];
/** The pose has to be still this long before the server is asked how the wires lie in it. */
const STILL_MS = 250;

/** What a wire is, as far as its shape goes: another kind, length or route is another wire. */
const madeOf = (wire: PartInstance): string => `${wire.moduleId}|${wire.length ?? ''}|${JSON.stringify(wire.route)}`;
const same = (a: Pose, b: Pose): boolean => a.position.every((n, k) => Math.abs(n - b.position[k]) < 1e-6) && a.rotation.every((n, k) => Math.abs(n - b.rotation[k]) < 1e-6);

/**
 * How the wires lie (briefs 56, 69). The server lays them by physics, once for a state of
 * the robot and a pose, and keeps the answer; the window asks only when the robot or the
 * pose shown has been still for a moment. While a pose is changing — a joint being dragged,
 * a motion playing, the physics drive — nothing is worked out: each wire as it last lay is
 * carried along by the parts it is tied to, the stretch between two ties sharing out what
 * they moved. So a robot that stands still asks nothing, and its wires do not stir.
 */
export function useWireShapes(project: Project, values: Record<string, number> | null, preview: Map<string, Pose> | null): WireShapes {
  const [settled, setSettled] = useState<Settled | null>(null);
  const wires = useMemo(() => project.parts.filter((p) => p.route), [project]);
  const made = useMemo(() => new Map(wires.map((wire) => [wire.id, madeOf(wire)])), [wires]);
  const shown = useRef({ project, preview, made });
  shown.current = { project, preview, made };
  const asked = useRef({ sent: 0, answered: 0, alive: true });

  useEffect(() => {
    const state = asked.current;
    state.alive = true;
    return () => {
      state.alive = false;
    };
  }, []);

  useEffect(() => {
    if (!wires.length) {
      setSettled(null);
      return;
    }
    const state = asked.current;
    const timer = setTimeout(
      () => {
        const ticket = ++state.sent;
        // Where the parts stand as the question goes out: that is what the answer is for.
        const at = shown.current;
        const poses = new Map<string, Pose>();
        for (const wire of at.project.parts) {
          for (const point of wire.route ?? []) {
            const on = at.project.parts.find((p) => p.id === point.partId);
            if (on) poses.set(on.id, at.preview?.get(on.id) ?? { position: on.position, rotation: on.rotation });
          }
        }
        void request<{ wires: Record<string, Lying> }>('wires.shapes', values ? { values } : undefined).then((got) => {
          // A later question was answered first: this answer is out of date.
          if (!got || !state.alive || ticket < state.answered) return;
          state.answered = ticket;
          setSettled({ wires: got.wires, poses, made: at.made });
        });
      },
      state.sent ? STILL_MS : 0,
    );
    return () => clearTimeout(timer);
  }, [project, values, wires]);

  return useMemo(() => {
    if (!settled) return NONE;
    const out: WireShapes = {};
    const byId = new Map(project.parts.map((p) => [p.id, p]));
    // Per part: the move from where it stood when the wires were laid to where it stands now; null when it has not moved.
    const moves = new Map<string, Matrix4 | null>();
    const moveOf = (partId: string): Matrix4 | null => {
      if (moves.has(partId)) return moves.get(partId)!;
      const then = settled.poses.get(partId);
      const on = byId.get(partId);
      const now = on && (preview?.get(partId) ?? on);
      const move = then && now && !same(then, now) ? poseMatrix(now.position, now.rotation).multiply(poseMatrix(then.position, then.rotation).invert()) : null;
      moves.set(partId, move);
      return move;
    };
    const p = new Vector3();
    for (const wire of wires) {
      const lying = settled.wires[wire.id];
      // A wire that was changed since is drawn along its route until its new shape comes.
      if (!lying || settled.made.get(wire.id) !== made.get(wire.id)) continue;
      const { points, pins } = lying;
      const shifts = pins.map(({ at, part }): [number, number, number] | null => {
        const move = moveOf(part);
        if (!move) return null;
        p.set(points[at * 3], points[at * 3 + 1], points[at * 3 + 2]).applyMatrix4(move);
        return [p.x - points[at * 3], p.y - points[at * 3 + 1], p.z - points[at * 3 + 2]];
      });
      if (shifts.every((shift) => !shift)) {
        out[wire.id] = points;
        continue;
      }
      const carried = points.slice();
      for (let t = 0; t + 1 < pins.length; t++) {
        const a = pins[t].at, b = pins[t + 1].at;
        const da = shifts[t] ?? STILL, db = shifts[t + 1] ?? STILL;
        for (let i = a; i <= b; i++) {
          const u = b === a ? 0 : (i - a) / (b - a);
          for (let k = 0; k < 3; k++) carried[i * 3 + k] = points[i * 3 + k] + da[k] * (1 - u) + db[k] * u;
        }
      }
      out[wire.id] = carried;
    }
    return out;
  }, [settled, project, preview, wires, made]);
}
