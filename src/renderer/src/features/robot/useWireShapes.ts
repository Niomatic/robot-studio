import { useEffect, useMemo, useRef, useState } from 'react';
import type { Pose } from '@core/joints';
import { shared } from '@core/share';
import type { PartInstance, Project } from '@core/types';
import { request } from '@/state/store';
import { partsById } from '@/features/robot/partsById';
import { WireCarrier, type Lying } from '@/features/robot/wireCarry';

/** The wires as they lie, by id: points of each, flat xyz, in the frame the robot is drawn in. */
export type WireShapes = Record<string, number[]>;

/** The wires as the server laid them, and what that was for: where their parts stood, and what each wire was. */
interface Settled {
  wires: Record<string, Lying>;
  poses: Map<string, Pose>;
  made: Map<string, string>;
}

/** What the server answers: the wires that are laid and are not as the window has them, the ones that are (`same`), how many are still being laid (`pending`), and how many laid ones did not fit into this answer (`more`). */
interface Answer {
  wires: Record<string, Lying>;
  same?: string[];
  pending?: number;
  more?: number;
}

const NONE: WireShapes = {};
/** The pose has to be still this long before the server is asked how the wires lie in it. */
const STILL_MS = 250;
/** While wires are still being laid — a robot of hundreds takes a while — the server is asked again this often for the ones that have come. */
const AGAIN_MS = 700;

/** What a wire is, as far as its shape goes: another kind, length or route is another wire. */
const madeOf = (wire: PartInstance): string => `${wire.moduleId}|${wire.length ?? ''}|${JSON.stringify(wire.route)}`;

/**
 * How the wires lie (briefs 56, 69). The server lays them by physics, once for a state of
 * the robot and a pose, and keeps the answer; the window asks only when the robot or the
 * pose shown has been still for a moment. While a pose is changing — a joint being dragged,
 * a motion playing, the physics drive — nothing is worked out: each wire as it last lay is
 * carried along by the parts it is tied to, the stretch between two ties sharing out what
 * they moved. So a robot that stands still asks nothing, and its wires do not stir — and of
 * a robot that moves, only the wires tied to a part that moved are carried again: every
 * other wire keeps the list of points it had, which is how its drawing knows to leave it.
 *
 * The server never makes the window wait for all of them: it answers with the wires that are
 * laid — only those the window does not hold already — and says how many are still to come;
 * the window draws the rest along their routes and asks again until none is left.
 */
export function useWireShapes(project: Project, values: Record<string, number> | null, preview: Map<string, Pose> | null): WireShapes {
  const [settled, setSettled] = useState<Settled | null>(null);
  const wires = useMemo(() => project.parts.filter((p) => p.route), [project]);
  const made = useMemo(() => new Map(wires.map((wire) => [wire.id, madeOf(wire)])), [wires]);
  const shown = useRef({ project, preview, made });
  shown.current = { project, preview, made };
  const asked = useRef({ sent: 0, answered: 0, alive: true });
  /** What the window holds of the server's wires, to say so with the next question. */
  const held = useRef<Record<string, Lying>>({});
  const carrier = useMemo(() => new WireCarrier(), []);

  useEffect(() => {
    const state = asked.current;
    state.alive = true;
    return () => {
      state.alive = false;
    };
  }, []);

  useEffect(() => {
    if (!wires.length) {
      held.current = {};
      setSettled(null);
      return;
    }
    const state = asked.current;
    let timer: ReturnType<typeof setTimeout>;
    // Until the robot or the pose is another: then the next question is that one's.
    let current = true;
    const ask = () => {
      const ticket = ++state.sent;
      // Where the parts stand as the question goes out: that is what the answer is for.
      const at = shown.current;
      const parts = partsById(at.project.parts);
      const poses = new Map<string, Pose>();
      for (const wire of at.project.parts) {
        for (const point of wire.route ?? []) {
          const on = parts.get(point.partId);
          // The part itself where the pose leaves it alone: a wire whose parts are still these objects has not moved.
          if (on) poses.set(on.id, at.preview?.get(on.id) ?? on);
        }
      }
      const before = held.current;
      const have: Record<string, string> = {};
      for (const id in before) if (before[id].key) have[id] = before[id].key!;
      void request<Answer>('wires.shapes', { ...(values ? { values } : {}), have }).then((got) => {
        // A later question was answered first: this answer is out of date.
        if (!got || !state.alive || ticket < state.answered) return;
        state.answered = ticket;
        // The wires that lie as the window has them, and the ones that came; a wire not laid yet is in neither.
        const now: Record<string, Lying> = { ...got.wires };
        for (const id of got.same ?? []) if (before[id]) now[id] = before[id];
        // A wire that was laid as it lay keeps its object: it is not carried or drawn again for the answer.
        held.current = shared(held.current, now);
        setSettled({ wires: held.current, poses, made: at.made });
        // Still this question, and not all of its wires here: asked again — at once for laid wires that did not fit into the answer, in a while for the ones still being laid.
        if ((got.more || got.pending) && current && ticket === state.sent) timer = setTimeout(ask, got.more ? 0 : AGAIN_MS);
      });
    };
    timer = setTimeout(ask, state.sent ? STILL_MS : 0);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [project, values, wires]);

  return useMemo(() => {
    if (!settled) return NONE;
    const out: WireShapes = {};
    const parts = partsById(project.parts);
    const thenOf = (part: string) => settled.poses.get(part);
    const nowOf = (part: string) => preview?.get(part) ?? parts.get(part);
    for (const wire of wires) {
      const lying = settled.wires[wire.id];
      // A wire that was changed since is drawn along its route until its new shape comes.
      if (lying && settled.made.get(wire.id) === made.get(wire.id)) out[wire.id] = carrier.carry(wire.id, lying, thenOf, nowOf);
    }
    carrier.keep(made);
    return out;
  }, [settled, project, preview, wires, made, carrier]);
}
