/**
 * What playing a policy on the simulated robot did (package AI3): how far it went and how fast against what it was
 * told, how it leaned, how hard its servos worked, whether it fell — and the path of its body. Pure: the words and
 * the checks; the engine and the runtime are the server's.
 */
import type { MotionRun } from '../drive';
import { NO_COMMAND, type PolicyCommand } from './policy';
import { durationText } from './trial';

export interface PolicyRun extends MotionRun {
  /** ISO time it was played. */
  at: string;
  model: string;
  rate_Hz: number;
  /** What it was told to do. */
  command: PolicyCommand;
  /** What it did, on average over the run: along and across its own heading, m/s, and turning, rad/s. */
  speed: PolicyCommand;
  /** How often the policy was called. */
  calls: number;
  /** What a call took on this computer, ms (the median) — the runtime's process is asked across a pipe. */
  call_ms: number;
  /** The body's path seen from above, in the robot's own directions when it started: forward and left, mm. */
  path: [number, number][];
}

export const MAX_PLAY_SECONDS = 60;
const LIMITS = { forward_m_s: 5, left_m_s: 5, turn_rad_s: 10 } as const;

/** How long and at which command a policy is played, checked. Throws, in words, what is wrong. */
export function normalizePlay(raw: unknown): { seconds: number; command: PolicyCommand } {
  const p = (raw ?? {}) as Record<string, unknown>;
  const seconds = p.seconds ?? 5;
  if (typeof seconds !== 'number' || !(seconds >= 0.5 && seconds <= MAX_PLAY_SECONDS)) throw new Error(`seconds is how long it is played: 0.5 to ${MAX_PLAY_SECONDS}.`);
  const command = { ...NO_COMMAND };
  for (const key of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) {
    const value = p[key];
    if (value === undefined) continue;
    if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) > LIMITS[key]) throw new Error(`${key} is a number between −${LIMITS[key]} and ${LIMITS[key]}.`);
    command[key] = value;
  }
  return { seconds, command };
}

/** A command or a speed in words: "0.15 m/s forward, turning 0.30 rad/s left"; "standing still". */
export function commandText(c: PolicyCommand): string {
  const parts = [
    Math.abs(c.forward_m_s) >= 0.0005 ? `${Math.abs(c.forward_m_s).toFixed(3)} m/s ${c.forward_m_s > 0 ? 'forward' : 'backward'}` : '',
    Math.abs(c.left_m_s) >= 0.0005 ? `${Math.abs(c.left_m_s).toFixed(3)} m/s to its ${c.left_m_s > 0 ? 'left' : 'right'}` : '',
    Math.abs(c.turn_rad_s) >= 0.0005 ? `turning ${Math.abs(c.turn_rad_s).toFixed(2)} rad/s ${c.turn_rad_s > 0 ? 'left' : 'right'}` : '',
  ].filter(Boolean);
  return parts.join(', ') || 'standing still';
}

/** How far the body went and turned, in words: a direction where a sign would be. With `metres`, a metre and more is told in metres. */
export function wentText(r: Pick<PolicyRun, 'forward_mm' | 'left_mm' | 'turned_deg'>, metres = false): string {
  const far = (mm: number): string => (metres && Math.abs(mm) >= 1000 ? `${(Math.abs(mm) / 1000).toFixed(2)} m` : `${Math.round(Math.abs(mm))} mm`);
  return `${far(r.forward_mm)} ${r.forward_mm < 0 ? 'backward' : 'forward'}, ${far(r.left_mm)} to its ${r.left_mm < 0 ? 'right' : 'left'}, turned ${Math.abs(r.turned_deg)}° ${r.turned_deg < 0 ? 'right' : 'left'}`;
}

/** A run as an agent reads it: every figure with its unit, and what it is held against. */
export function runWords(r: PolicyRun): Record<string, string | boolean> {
  return {
    told: commandText(r.command),
    did: `${commandText(r.speed)} on average over ${r.seconds} s`,
    went: wentText(r),
    leaned: `${r.tilt_max_deg}° at most`,
    servos: `${r.peak_load_pct} % of stall torque at most`,
    fell: r.fell,
    calls: `${r.calls} calls of the policy at ${Number(r.rate_Hz.toFixed(2))} a second, ${durationText(r.call_ms)} each here`,
  };
}
