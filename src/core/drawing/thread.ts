/**
 * Metric threads as data: what "M3" or "M8x1" means. The coarse pitches are those of
 * ISO 261, the tap drills those of ISO 2306. A size the table does not hold needs its
 * pitch said — nothing is guessed.
 */

/** Nominal diameter, coarse pitch, tap drill — mm. */
const COARSE: [number, number, number][] = [
  [1.6, 0.35, 1.25],
  [2, 0.4, 1.6],
  [2.5, 0.45, 2.05],
  [3, 0.5, 2.5],
  [4, 0.7, 3.3],
  [5, 0.8, 4.2],
  [6, 1, 5],
  [8, 1.25, 6.8],
  [10, 1.5, 8.5],
  [12, 1.75, 10.2],
  [16, 2, 14],
  [20, 2.5, 17.5],
  [24, 3, 21],
];

/** ISO 2306:1972, Table 2. Recommended drills for cutting common fine-pitch threads (mm). */
export const FINE_TAP_DRILLS: Readonly<Record<string, number>> = {
  'M2.5x0.35': 2.15, 'M3x0.35': 2.65, 'M4x0.5': 3.5, 'M5x0.5': 4.5,
  'M6x0.75': 5.2, 'M8x1': 7, 'M10x1.25': 8.8, 'M10x1': 9,
  'M12x1.5': 10.5, 'M12x1.25': 10.8, 'M12x1': 11,
};

export interface Thread {
  /** As it is written on a drawing: "M3", "M8x1". */
  name: string;
  nominal: number;
  pitch: number;
  /** Cutting tap drill. For a custom pitch outside our tables this is an estimate. */
  tap_drill: number;
  coarse: boolean;
}

/** How a thread is written, for messages and tool descriptions. */
export const THREAD_HELP = `"M3" — a coarse thread (${COARSE.map(([d]) => `M${d}`).join(', ')}) — or with its pitch for a fine one, "M8x1"`;

export function parseThread(spec: string): Thread {
  const m = /^M(\d+(?:\.\d+)?)(?:\s*[x×]\s*(\d+(?:\.\d+)?))?$/i.exec(spec.trim());
  if (!m) throw new Error(`"${spec}" is not a metric thread. Write ${THREAD_HELP}.`);
  const nominal = Number(m[1]);
  const coarse = COARSE.find(([d]) => d === nominal);
  if (m[2] === undefined) {
    if (!coarse) throw new Error(`No coarse pitch is known for M${nominal}: give its pitch, e.g. "M${nominal}x1".`);
    return { name: `M${nominal}`, nominal, pitch: coarse[1], tap_drill: coarse[2], coarse: true };
  }
  const pitch = Number(m[2]);
  if (!(pitch > 0) || pitch >= nominal / 2) throw new Error(`A pitch of ${pitch} mm is not one an M${nominal} thread can have.`);
  if (coarse && coarse[1] === pitch) return { name: `M${nominal}`, nominal, pitch, tap_drill: coarse[2], coarse: true };
  const name = `M${nominal}x${pitch}`;
  const tap_drill = FINE_TAP_DRILLS[name] ?? Math.round((nominal - pitch) * 100) / 100;
  return { name, nominal, pitch, tap_drill, coarse: false };
}
