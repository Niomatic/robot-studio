import { motionDuration } from './motion';
import type { FlowStep, Motion, Project } from './types';

/**
 * A motion told as a flow (briefs 38, 197): what starts it, the actions it goes through,
 * what ends it — each action with the lane it runs on, the moment it is live and the code
 * that does it. Actions on different lanes run at the same time. Pure: the lanes, which
 * actions are live at a time, and the lines of code an action points at.
 */

export const MAX_FLOW_STEPS = 64;
export const MAX_FLOW_LANES = 12;
/** The lane of a timed step that names none. */
export const DEFAULT_LANE = 'Robot';

/** Seconds into one cycle: the very end of a repeating motion is its start again. */
const inCycle = (motion: Motion, time: number): number => {
  const end = motionDuration(motion);
  return motion.loop && end > 0 ? time % end : time;
};

const liveAt = (step: FlowStep, t: number): boolean => !!step.span && t >= step.span[0] && t < step.span[1];

/** Every step that is live `time` seconds into the motion — one on each lane at most. */
export function liveSteps(motion: Motion, time: number): number[] {
  const t = inCycle(motion, time);
  return (motion.flow?.steps ?? []).flatMap((s, i) => (liveAt(s, t) ? [i] : []));
}

/** The first step that is live `time` seconds into the motion, or −1. */
export function liveStep(motion: Motion, time: number): number {
  return liveSteps(motion, time)[0] ?? -1;
}

/** How far through its span a step is `time` seconds into the motion: 0 … 1, or null when it is not live. */
export function stepProgress(motion: Motion, step: FlowStep, time: number): number | null {
  const t = inCycle(motion, time);
  if (!step.span || !liveAt(step, t)) return null;
  return (t - step.span[0]) / (step.span[1] - step.span[0]);
}

/** A lane of a flow: its name and its steps (by their index in the flow), in order of time. */
export interface FlowLane {
  name: string;
  steps: number[];
}

/** The lanes of a flow, in the order they first appear; start and end steps are on none. */
export function flowLanes(motion: Motion): FlowLane[] {
  const lanes = new Map<string, number[]>();
  (motion.flow?.steps ?? []).forEach((step, i) => {
    if (step.kind !== 'step') return;
    const name = step.lane ?? DEFAULT_LANE;
    lanes.set(name, [...(lanes.get(name) ?? []), i]);
  });
  const steps = motion.flow?.steps ?? [];
  return [...lanes].map(([name, ids]) => ({ name, steps: ids.sort((a, b) => (steps[a].span?.[0] ?? Infinity) - (steps[b].span?.[0] ?? Infinity)) }));
}

/** Two timed steps of one lane that overlap, as a sentence; null when every lane runs one step at a time. */
export function laneOverlap(steps: FlowStep[]): string | null {
  const byLane = new Map<string, FlowStep[]>();
  for (const s of steps) if (s.kind === 'step' && s.span) byLane.set(s.lane ?? DEFAULT_LANE, [...(byLane.get(s.lane ?? DEFAULT_LANE) ?? []), s]);
  for (const [lane, list] of byLane) {
    const sorted = [...list].sort((a, b) => a.span![0] - b.span![0]);
    for (let i = 1; i < sorted.length; i++)
      if (sorted[i].span![0] < sorted[i - 1].span![1] - 1e-6)
        return `On the lane "${lane}", "${sorted[i - 1].title}" (${sorted[i - 1].span!.join(' … ')} s) and "${sorted[i].title}" (${sorted[i].span!.join(' … ')} s) overlap. One lane runs one action at a time: put actions that happen together on lanes of their own.`;
  }
  return null;
}

export interface CodeAt {
  partId: string;
  path: string;
  /** 1-based line of the text that was looked for. */
  line: number;
  /** A few lines around it. */
  lines: string[];
  /** The line number of lines[0]. */
  first: number;
}

/** The code a step points at, found in the controller's file as it is now; null when the file or the text is gone. */
export function codeOf(project: Project, step: FlowStep, around = 3): CodeAt | null {
  if (!step.code) return null;
  const { partId, path, find } = step.code;
  const file = project.firmware.find((f) => f.partId === partId && f.path === path);
  const at = file ? file.content.indexOf(find) : -1;
  if (!file || at < 0) return null;
  const all = file.content.split('\n');
  const line = file.content.slice(0, at).split('\n').length;
  const span = find.trimEnd().split('\n').length;
  const first = Math.max(1, line - around);
  return { partId, path, line, first, lines: all.slice(first - 1, Math.min(all.length, line + span - 1 + around)) };
}
