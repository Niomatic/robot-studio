import { motionDuration } from './motion';
import type { FlowStep, Motion, Project } from './types';

/**
 * A motion told as a flow (brief 38): what starts it, the steps it goes through, what
 * ends it — each step with the moment it is live and the code that does it. Pure: which
 * step is live at a time, and the lines of code a step points at.
 */

export const MAX_FLOW_STEPS = 16;

/** The step that is live `time` seconds into the motion, or −1. */
export function liveStep(motion: Motion, time: number): number {
  const steps = motion.flow?.steps ?? [];
  const end = motionDuration(motion);
  // The very end of a repeating motion is its start again.
  const t = motion.loop && end > 0 ? time % end : time;
  return steps.findIndex((s) => s.span && t >= s.span[0] && t < s.span[1]);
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
