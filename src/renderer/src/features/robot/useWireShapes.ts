import { useEffect, useMemo, useRef, useState } from 'react';
import type { Pose } from '@core/joints';
import type { PartInstance, Project } from '@core/types';
import { request } from '@/state/store';
import { partsById } from '@/features/robot/partsById';
import { WireCarrier, heldAfter, type HeldWire, type Lying, type WireBody } from '@/features/robot/wireCarry';

/** The wires as they lie, by id: points of each, flat xyz, in the frame the robot is drawn in. */
export type WireShapes = Record<string, ArrayLike<number>>;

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
/** Wires that followed a pose and have not come to rest are given another round this often, until they have or the server's shape comes. */
const SETTLE_MS = 40;

/** What a wire is, as far as its shape goes: another kind, length or route is another wire. */
const madeOf = (wire: PartInstance): string => `${wire.moduleId}|${wire.length ?? ''}|${JSON.stringify(wire.route)}`;

/**
 * How the wires lie (briefs 56, 69). The server lays them by physics, once for a state of
 * the robot and a pose, and keeps the answer; the window asks only when the robot or the
 * pose shown has been still for a moment. While a pose is changing — a joint being dragged,
 * a motion playing, the physics drive — the server is not asked: each wire as it last lay
 * goes with the parts it is tied to, and follows them as a wire — a few steps of its own
 * physics in the window, without the solids (WireCarrier) — so it is pulled straight, bows
 * and hangs instead of stretching; where too many wires move at once for that, the stretch
 * between two ties shares out what they moved. So a robot that stands still asks nothing,
 * and its wires do not stir — and of a robot that moves, only the wires tied to a part that
 * moved are worked on: every other wire keeps the list of points it had, which is how its
 * drawing knows to leave it.
 *
 * `bodyOf` says what a wire is as far as its bending goes; `active` is false while no wire
 * is shown (the Wires group hidden, a view of a piece without wires): then nothing is asked,
 * nothing is carried, and nothing is held — wires that are not shown cost nothing (brief 207).
 *
 * The server never makes the window wait for all of them: it answers with the wires that are
 * laid — only those the window does not hold already — and says how many are still to come;
 * the window asks again until none is left. Until its shape comes, a wire the window has no
 * shape of is drawn along its route, and one it has keeps the shape it last had, carried by
 * its parts: a pose that comes to rest changes a wire once, when it is laid, not twice.
 */
export function useWireShapes(project: Project, values: Record<string, number> | null, preview: Map<string, Pose> | null, bodyOf: (wire: PartInstance) => WireBody | undefined, active = true): WireShapes {
  /** The wires the window holds of the server's, each with what it was laid for. */
  const [settled, setSettled] = useState<Record<string, HeldWire> | null>(null);
  const wires = useMemo(() => project.parts.filter((p) => p.route), [project]);
  const made = useMemo(() => new Map(wires.map((wire) => [wire.id, madeOf(wire)])), [wires]);
  const shown = useRef({ project, preview, made });
  shown.current = { project, preview, made };
  const asked = useRef({ sent: 0, answered: 0, alive: true });
  /** The same, to say so with the next question. */
  const held = useRef<Record<string, HeldWire>>({});
  const carrier = useMemo(() => new WireCarrier(), []);
  /** Counts the rounds the following wires were given since the pose stood still: each is a new picture of them. */
  const [round, setRound] = useState(0);

  useEffect(() => {
    const state = asked.current;
    state.alive = true;
    return () => {
      state.alive = false;
    };
  }, []);

  useEffect(() => {
    if (!wires.length || !active) {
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
      for (const id in before) if (before[id].lying.key) have[id] = before[id].lying.key!;
      void request<Answer>('wires.shapes', { ...(values ? { values } : {}), have }).then((got) => {
        // A later question was answered first: this answer is out of date.
        if (!got || !state.alive || ticket < state.answered) return;
        state.answered = ticket;
        // The wires that came, each laid for where the parts stood as the question went out; every other keeps the shape it had.
        held.current = heldAfter(held.current, got.wires, poses, at.made);
        setSettled(held.current);
        // Still this question, and not all of its wires here: asked again — at once for laid wires that did not fit into the answer, in a while for the ones still being laid.
        if ((got.more || got.pending) && current && ticket === state.sent) timer = setTimeout(ask, got.more ? 0 : AGAIN_MS);
      });
    };
    timer = setTimeout(ask, state.sent ? STILL_MS : 0);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [project, values, wires, active]);

  const shapes = useMemo(() => {
    if (!settled || !active) return NONE;
    const out: WireShapes = {};
    const parts = partsById(project.parts);
    const nowOf = (part: string) => preview?.get(part) ?? parts.get(part);
    // A wire that was changed since is drawn along its route until its new shape comes.
    const held = wires.flatMap((wire) => {
      const has = settled[wire.id];
      return has && has.made === made.get(wire.id) ? [{ wire, has }] : [];
    });
    // How much wire has a tie that moved: little enough, and those wires follow by their physics.
    let moving = 0;
    for (const { has } of held) if (has.lying.pins.some((pin) => has.poses.get(pin.part) !== nowOf(pin.part))) moving += has.lying.points.length / 3;
    carrier.begin(moving);
    for (const { wire, has } of held) out[wire.id] = carrier.carry(wire.id, has.lying, (part) => has.poses.get(part), nowOf, bodyOf(wire));
    carrier.keep(made);
    return out;
    // `round`: the wires that are coming to rest were given another round.
  }, [settled, project, preview, wires, made, carrier, bodyOf, active, round]);

  // The pose stands still and wires that followed it have not come to rest: another round, and the picture of it.
  useEffect(() => {
    if (!carrier.settling) return;
    const timer = setTimeout(() => {
      if (carrier.settle()) setRound((n) => n + 1);
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [shapes, carrier]);

  return shapes;
}
