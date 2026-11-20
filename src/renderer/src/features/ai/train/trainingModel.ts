import { STATUS_WORDS, headline, shownStatus, type Curve, type LiveRun, type TrainingRun } from '@core/ai/training';

/**
 * Training runs as the window needs them worked out (package AI4), pure: a run with what is live laid over its record,
 * its line in a list, its curves in order, and a chart's scale and ticks.
 */

export type Shown = ReturnType<typeof shownStatus>;

/** A run as it stands now: its record, with the progress and curves of its live state laid over it. */
export function withLive(run: TrainingRun, live: LiveRun | undefined): TrainingRun {
  return live ? { ...run, ...(live.progress ? { progress: live.progress } : {}), curves: live.curves } : run;
}

/** How far a run is, 0–1, or null when its trainer does not say how many steps there are. */
export const share = (run: TrainingRun): number | null => (run.progress?.of ? Math.max(0, Math.min(1, run.progress.step / run.progress.of)) : null);

/** A run in a line of a list: "Isaac Lab · 2 of 3 · Running". */
export function runLine(run: TrainingRun, live: boolean, trainerName: string): string {
  const status = shownStatus(run, live);
  const where = run.progress ? (run.progress.of ? `${run.progress.step} of ${run.progress.of}` : `step ${run.progress.step}`) : '';
  return [trainerName, where, status === 'interrupted' ? 'Cut off' : STATUS_WORDS[status]].filter(Boolean).join(' · ');
}

/** The curves in the order they are shown: the headline first, then as the trainer reported them. */
export function orderedCurves(curves: Record<string, Curve> | undefined): [string, Curve][] {
  const all = Object.entries(curves ?? {}).filter(([, curve]) => curve.length > 0);
  const top = headline(curves);
  return [...all.filter(([name]) => name === top), ...all.filter(([name]) => name !== top)];
}

/** A number as a chart's axis or readout writes it: few digits, no trailing zeros. */
export function numberText(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const a = Math.abs(value);
  if (a !== 0 && (a >= 1e6 || a < 1e-3)) return value.toExponential(2).replace(/\.?0+e/, 'e');
  const digits = a >= 100 ? 0 : a >= 10 ? 1 : a >= 1 ? 2 : 3;
  return value.toFixed(digits).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
}

/** "Nice" ticks across [lo, hi]: about `count`, at 1, 2 or 5 times a power of ten. */
export function ticks(lo: number, hi: number, count = 4): number[] {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [];
  if (hi === lo) return [lo];
  const raw = (hi - lo) / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw)!;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : Number(v.toPrecision(12)));
  return out;
}

/** The range a curve is drawn over: its values, a little room above and below, and a flat curve given some height. */
export function valueRange(curve: Curve): [number, number] {
  let [lo, hi] = [Infinity, -Infinity];
  for (const [, v] of curve) [lo, hi] = [Math.min(lo, v), Math.max(hi, v)];
  if (lo === hi) return [lo - (Math.abs(lo) || 1) * 0.1, hi + (Math.abs(hi) || 1) * 0.1];
  const pad = (hi - lo) * 0.08;
  return [lo - pad, hi + pad];
}

/** The point of a curve nearest a step: what the crosshair snaps to. */
export function nearest(curve: Curve, step: number): [number, number] | undefined {
  let best: [number, number] | undefined;
  for (const point of curve) if (!best || Math.abs(point[0] - step) < Math.abs(best[0] - step)) best = point;
  return best;
}
