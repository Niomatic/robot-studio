import { motionDuration, valuesAt } from '@core/motion';
import type { FlowStep, Motion } from '@core/types';

/**
 * The sequencer's geometry (brief 197), pure: where a moment of the motion lies across the
 * time area, which ticks the ruler writes, where a click lands, and the curves an action
 * block draws of the joints it drives.
 */

/** The column of lane names and the start gate, px. */
export const HEAD = 184;
/** The column of the end gate, px. */
export const TAIL = 216;
/** Room before the motion's start and after the time area's end, px. */
const PAD = 14;
/** The time area runs this far past the motion's end, so a pose can be recorded after it. */
const BEYOND = 1.12;

export interface Scale {
  /** Seconds the time area spans. */
  span: number;
  /** x of the start and of the end of the time area, px from the left of the sequencer. */
  x0: number;
  x1: number;
  x(t: number): number;
  t(x: number): number;
}

/** How a sequencer `width` px wide lays out a motion of `duration` seconds. */
export function scaleOf(width: number, duration: number): Scale {
  const span = duration > 0 ? duration * BEYOND : 1;
  const x0 = HEAD + PAD;
  const x1 = Math.max(x0 + 40, width - TAIL - PAD);
  const k = (x1 - x0) / span;
  return { span, x0, x1, x: (t) => x0 + Math.min(Math.max(t, 0), span) * k, t: (x) => Math.min(span, Math.max(0, (x - x0) / k)) };
}

const STEPS = [0.01, 0.02, 0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600];
/** How many minor ticks each of those steps is cut into. */
const CUTS = [5, 4, 5, 5, 4, 5, 5, 5, 4, 5, 5, 3, 3, 6, 4, 5, 6];

/** The ruler's ticks: a label at least `room` px apart, and minor ticks between. */
export function ticks(scale: Scale, room = 64): { at: number; label?: string }[] {
  const perSecond = (scale.x1 - scale.x0) / scale.span;
  const found = STEPS.findIndex((s) => s * perSecond >= room);
  const i = found === -1 ? STEPS.length - 1 : found;
  const step = STEPS[i];
  const minor = step / CUTS[i];
  const digits = step < 0.1 ? 2 : step < 1 ? (step === 0.25 ? 2 : 1) : 0;
  const out: { at: number; label?: string }[] = [];
  for (let k = 0; k * minor <= scale.span + 1e-9; k++) {
    const at = Math.round(k * minor * 1e4) / 1e4;
    const major = Math.abs(at / step - Math.round(at / step)) < 1e-6;
    out.push(major ? { at, label: at.toFixed(digits) } : { at });
  }
  return out;
}

/** Within this many pixels a click lands on a pose or on an action's edge. */
const SNAP_PX = 7;

/** Where a click at `x` lands: on a moment worth landing on when one is that close, else on a grid that follows the zoom. */
export function landAt(x: number, scale: Scale, moments: readonly number[]): number {
  const raw = scale.t(x);
  let best: number | null = null;
  for (const m of moments) if (Math.abs(scale.x(m) - x) <= SNAP_PX && (best === null || Math.abs(m - raw) < Math.abs(best - raw))) best = m;
  if (best !== null) return best;
  const grid = scale.span <= 2 ? 0.01 : scale.span <= 20 ? 0.05 : 0.5;
  return Math.round(Math.round(raw / grid) * grid * 1000) / 1000;
}

/** The moments a click is drawn to: every pose, and where every action starts and ends. */
export function momentsOf(motion: Motion): number[] {
  const at = new Set(motion.keyframes.map((k) => k.at));
  for (const s of motion.flow?.steps ?? []) if (s.span) s.span.forEach((t) => at.add(t));
  return [...at];
}

/** How far every joint a motion moves travels in it: its lowest and highest value. */
export function jointRanges(motion: Motion): Map<string, [number, number]> {
  const ranges = new Map<string, [number, number]>();
  for (const frame of motion.keyframes)
    for (const [id, v] of Object.entries(frame.joints)) {
      const r = ranges.get(id);
      ranges.set(id, r ? [Math.min(r[0], v), Math.max(r[1], v)] : [v, v]);
    }
  return ranges;
}

/**
 * The curves an action draws of the joints it drives: each joint over the action's span, as points 0 … 1 across and
 * 0 (its lowest in the motion) … 1 (its highest) up. A joint that does not move in the motion draws a line through the middle.
 */
export function stepCurves(motion: Motion, step: FlowStep, ranges = jointRanges(motion), samples = 28): [number, number][][] {
  if (!step.span || !step.joints?.length || motionDuration(motion) <= 0) return [];
  const [from, to] = step.span;
  const values = Array.from({ length: samples + 1 }, (_, i) => valuesAt(motion, from + ((to - from) * i) / samples));
  return step.joints.flatMap((id) => {
    const r = ranges.get(id);
    if (!r) return [];
    const size = r[1] - r[0];
    return [values.map((v, i): [number, number] => [i / samples, size > 1e-6 ? ((v[id] ?? r[0]) - r[0]) / size : 0.5])];
  });
}

/** An SVG path through points 0 … 1 in a box `w` × `h` px, up being up. */
export const curvePath = (points: [number, number][], w: number, h: number, pad = 4): string =>
  points.map(([u, v], i) => `${i ? 'L' : 'M'}${(u * w).toFixed(1)} ${(h - pad - v * (h - 2 * pad)).toFixed(1)}`).join('');

/** The colour of the lane at `index`: one of the theme's lane tokens, in turn. */
export const laneColor = (index: number): string => `var(--lane-${(index % 6) + 1})`;

/** Seconds as the transport writes them. */
export const clock = (t: number): string => `${t.toFixed(2)}`;
