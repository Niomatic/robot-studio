import type { Toolpath } from './types';

/** The segment being made at time t: the first that ends at t or later (the last one past the end). */
export function segmentAt(tp: Toolpath, t: number): number {
  let lo = 0;
  let hi = tp.count - 1;
  if (hi < 0) return 0;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (tp.time[mid] < t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** When segment i starts. */
export const startOf = (tp: Toolpath, i: number): number => (i > 0 ? tp.time[i - 1] : 0);

/** Where the tool is at time t, written into `out` (x y z); the segment it is on and how far along, 0 … 1. */
export function toolAt(tp: Toolpath, t: number, out: Float32Array | number[]): { seg: number; along: number } {
  if (!tp.count) {
    out[0] = tp.points[0] ?? 0;
    out[1] = tp.points[1] ?? 0;
    out[2] = tp.points[2] ?? 0;
    return { seg: 0, along: 0 };
  }
  const seg = segmentAt(tp, t);
  const t0 = startOf(tp, seg);
  const span = tp.time[seg] - t0;
  const along = span > 0 ? Math.min(1, Math.max(0, (t - t0) / span)) : t >= tp.time[seg] ? 1 : 0;
  for (let a = 0; a < 3; a++) out[a] = tp.points[3 * seg + a] + (tp.points[3 * seg + 3 + a] - tp.points[3 * seg + a]) * along;
  return { seg, along };
}

/** When a layer is done: the end of its last segment. */
export function layerEnd(tp: Toolpath, layer: number): number {
  const last = Math.min(tp.count, tp.layerFirst[Math.min(layer + 1, tp.layerZ.length)]) - 1;
  return last >= 0 ? tp.time[last] : 0;
}

/** The layer being made at time t. */
export function layerAt(tp: Toolpath, t: number): number {
  return tp.count ? tp.layer[segmentAt(tp, t)] : 0;
}

/** The text of one line of the file, from its bytes. */
export function lineText(tp: Toolpath, bytes: Uint8Array, line: number, decoder = new TextDecoder()): string {
  if (line < 0 || line + 1 >= tp.lineStart.length) return '';
  let end = tp.lineStart[line + 1];
  while (end > tp.lineStart[line] && (bytes[end - 1] === 10 || bytes[end - 1] === 13)) end--;
  return decoder.decode(bytes.subarray(tp.lineStart[line], Math.min(end, tp.lineStart[line] + 400)));
}
