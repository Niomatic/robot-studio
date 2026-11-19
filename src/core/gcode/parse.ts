import { parseDuration } from '../slicing';
import { TRAVEL, WORK, type Box3, type Toolpath, type ToolpathFeature, type ToolpathProcess } from './types';

/**
 * A G-code program interpreted as the machine runs it (brief 211): the moves of a 3D printer (Marlin, Klipper,
 * RepRapFirmware — an E axis, relative or absolute) and of a mill, router or laser (GRBL, LinuxCNC, Fanuc-like: rapids
 * and feeds, arcs in any of the three planes, inches, relative moves, drilling cycles, spindle and tools). One pass over
 * the file's bytes, then one over the moves: a file of a million lines takes about a second.
 *
 * What a slicer writes as comments is read too: the feature of each bead (";TYPE:External perimeter", "; FEATURE: Outer
 * wall"), its width and height, the filament's diameter, the slicer's own estimate of the time and its progress marks
 * (M73), by which the moves are timed as the slicer timed them.
 */

export interface ParseOptions {
  /** How fast a mill moves on G0, mm/min, where the program does not say: a hobby machine's 5000 when not given. */
  rapid_mm_min?: number;
  /** How far a straight piece of an arc may stray from the arc, mm. */
  arc_tolerance_mm?: number;
}

const DEFAULT_RAPID = 5000;
/** A feed for moves before any F is given, mm/min. */
const DEFAULT_FEED = 1500;

/** What each move was, before it is known whether the program is a printer's or a mill's. */
const RAPID = 0; // G0
const FEED = 1; // G1, G2, G3 without extrusion
const EXTRUDE = 2; // a move that pushes filament
const RETRACT = 3; // a move that pulls it back (a wipe)
const FEED_OFF = 4; // a feed with the spindle or laser known to be off

/** A growable typed array. */
class Grow<T extends Float32Array | Uint32Array | Uint8Array> {
  data: T;
  length = 0;
  constructor(private readonly make: (n: number) => T, n: number) {
    this.data = make(Math.max(16, n));
  }
  push(v: number): void {
    if (this.length === this.data.length) {
      const next = this.make(this.data.length * 2);
      next.set(this.data);
      this.data = next;
    }
    this.data[this.length++] = v;
  }
  done(): T {
    return this.data.slice(0, this.length) as T;
  }
}
const f32 = (n: number) => new Float32Array(n);
const u32 = (n: number) => new Uint32Array(n);
const u8 = (n: number) => new Uint8Array(n);

const ascii = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const PREFIX = {
  type: ascii('TYPE:'),
  feature: ascii('FEATURE:'),
  width: ascii('WIDTH:'),
  lineWidth: ascii('LINE_WIDTH:'),
  height: ascii('HEIGHT:'),
  layerHeight: ascii('LAYER_HEIGHT:'),
  estimate: ascii('estimated printing time (normal mode) ='),
  model: ascii('model printing time:'),
  totalTime: ascii('total estimated time:'),
  diameter: ascii('filament_diameter ='),
};
const decoder = new TextDecoder();

/** Where the last number read ended. */
let at = 0;
/** A G-code number at i (no exponent: "E" is an axis); NaN where there is none. */
function num(b: Uint8Array, i: number, end: number): number {
  let sign = 1;
  if (i < end && (b[i] === 45 || b[i] === 43)) {
    if (b[i] === 45) sign = -1;
    i++;
  }
  let v = 0;
  let digits = 0;
  while (i < end) {
    const c = b[i] - 48;
    if (c < 0 || c > 9) break;
    v = v * 10 + c;
    i++;
    digits++;
  }
  if (i < end && b[i] === 46) {
    i++;
    let scale = 0.1;
    while (i < end) {
      const c = b[i] - 48;
      if (c < 0 || c > 9) break;
      v += c * scale;
      scale *= 0.1;
      i++;
      digits++;
    }
  }
  at = i;
  return digits ? sign * v : NaN;
}

function startsWith(b: Uint8Array, i: number, end: number, prefix: Uint8Array): boolean {
  if (end - i < prefix.length) return false;
  for (let k = 0; k < prefix.length; k++) if (b[i + k] !== prefix[k]) return false;
  return true;
}

/** Letters as indexes 0 … 25. */
const L = (c: string) => c.charCodeAt(0) - 65;
const [X, Y, Z, E, F, I, J, K, R, S, P, T, Q] = ['X', 'Y', 'Z', 'E', 'F', 'I', 'J', 'K', 'R', 'S', 'P', 'T', 'Q'].map(L);

export function parseGcode(source: Uint8Array | string, opts: ParseOptions = {}): Toolpath {
  const b = typeof source === 'string' ? new TextEncoder().encode(source) : source;
  const n = b.length;
  const tol = opts.arc_tolerance_mm ?? 0.02;
  const guess = Math.max(64, Math.round(n / 24));

  // The moves.
  const pts = new Grow(f32, guess * 3);
  const cls = new Grow(u8, guess);
  const pf = new Grow(u8, guess); // the slicer's feature of a bead, by index into printFeatures
  const toolOf = new Grow(u8, guess);
  const wOf = new Grow(f32, guess);
  const hOf = new Grow(f32, guess);
  const deOf = new Grow(f32, guess);
  const feedOf = new Grow(f32, guess);
  const preOf = new Grow(f32, guess); // seconds spent before the move: retractions, dwells
  const lineOf = new Grow(u32, guess);
  const lineStart = new Grow(u32, guess);
  const printFeatures: string[] = [];
  const printFeatureIds = new Map<string, number>();
  const anchors: { seg: number; p: number }[] = [];
  const toolDiameters: Record<number, number> = {};
  const notes = new Set<string>();

  // The machine.
  let x = 0;
  let y = 0;
  let z = 0;
  let eLogical = 0;
  const off = [0, 0, 0]; // G92 shifts: machine = program + shift
  let units = 1; // 25.4 in inches
  let absXYZ = true;
  let absE = true;
  let absIJK = false;
  let plane = 17;
  let motion = -1; // the modal motion: 0 1 2 3, or a drilling cycle 81 …
  let feed = 0; // mm/min
  let inverseTime = false;
  let tool = 0;
  let spindle = 0; // 0 not said, 1 on, 2 off
  let spindleS = NaN;
  let sawE = false;
  let ended = false;
  const maxFeed = [Infinity, Infinity, Infinity, Infinity]; // mm/s per axis, from M203
  let feature = -1;
  let width = NaN;
  let height = NaN;
  let filamentDiameter = 1.75;
  let slicerTotal: number | undefined;
  let pending = 0;
  let netE = 0;
  // A drilling cycle's own values: its retract plane, its depth, where it began, whether it goes back up there (G98).
  let cycleR = 0;
  let cycleZ = 0;
  let cycleStart = 0;
  let cycleBack = true;
  let line = 0;

  const val = new Float64Array(26);
  let has = 0;
  const gs: number[] = [];
  const ms: number[] = [];
  const got = (k: number) => (has & (1 << k)) !== 0;

  pts.push(0);
  pts.push(0);
  pts.push(0);

  /** One straight move to (nx, ny, nz). */
  const move = (nx: number, ny: number, nz: number, kind: number, de: number) => {
    const dx = nx - x;
    const dy = ny - y;
    const dz = nz - z;
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (len < 1e-9) {
      // Nothing moves in space: a retraction or a push of filament alone, which takes its time all the same.
      if (de !== 0) pending += Math.abs(de) / (Math.min(feed / 60 || DEFAULT_FEED / 60, maxFeed[3]) || 1);
      return;
    }
    // The feed, capped by what each axis may do (M203), and in inverse-time mode as long as the move is to take.
    let v = (inverseTime ? len * feed : feed || DEFAULT_FEED) / 60;
    if (dx) v = Math.min(v, (maxFeed[0] * len) / Math.abs(dx));
    if (dy) v = Math.min(v, (maxFeed[1] * len) / Math.abs(dy));
    if (dz) v = Math.min(v, (maxFeed[2] * len) / Math.abs(dz));
    if (de) v = Math.min(v, (maxFeed[3] * len) / Math.abs(de));
    pts.push(nx);
    pts.push(ny);
    pts.push(nz);
    cls.push(kind);
    pf.push(feature < 0 ? 255 : feature);
    toolOf.push(tool);
    wOf.push(width);
    hOf.push(height);
    deOf.push(de);
    feedOf.push(v * 60);
    preOf.push(pending);
    lineOf.push(line);
    pending = 0;
    x = nx;
    y = ny;
    z = nz;
  };

  /** What a feed move is: a bead, a pull-back while moving, a cut — or a move with the tool off. */
  const feedKind = (de: number) => (de > 1e-9 ? EXTRUDE : de < -1e-9 ? RETRACT : spindle === 2 || (spindle === 1 && spindleS === 0) ? FEED_OFF : FEED);

  /** Where a coordinate word sends an axis: absolute in program units with the G92 shift, or relative. */
  const target = (axis: number, k: number, now: number) => (got(k) ? (absXYZ ? val[k] * units + off[axis] : now + val[k] * units) : now);

  /** The E a move pushes: absolute or relative. */
  const extrusion = (): number => {
    if (!got(E)) return 0;
    sawE = true;
    const v = val[E];
    if (absE) {
      const de = v - eLogical;
      eLogical = v;
      return de;
    }
    eLogical += v;
    return v;
  };

  const linear = (kind: 0 | 1) => {
    const de = extrusion();
    netE += de;
    move(target(0, X, x), target(1, Y, y), target(2, Z, z), kind === 0 ? (de > 1e-9 ? EXTRUDE : RAPID) : feedKind(de), de);
  };

  const arc = (clockwise: boolean) => {
    const de = extrusion();
    netE += de;
    const end = [target(0, X, x), target(1, Y, y), target(2, Z, z)];
    const start = [x, y, z];
    // The plane's two axes and the one across it, as a right-handed set, and which offset words name its centre.
    const [a, c, l, oa, oc] = plane === 18 ? [2, 0, 1, K, I] : plane === 19 ? [1, 2, 0, J, K] : [0, 1, 2, I, J];
    const s0 = start[a];
    const s1 = start[c];
    const e0 = end[a];
    const e1 = end[c];
    let c0: number;
    let c1: number;
    if (got(R)) {
      const r = val[R] * units;
      const mx = (s0 + e0) / 2;
      const my = (s1 + e1) / 2;
      const dx = e0 - s0;
      const dy = e1 - s1;
      const d = Math.hypot(dx, dy);
      if (d < 1e-9) {
        notes.add('An arc given by R that starts where it ends was drawn as a straight move: a full circle needs I, J or K.');
        move(end[0], end[1], end[2], feedKind(de), de);
        return;
      }
      const h = Math.sqrt(Math.max(0, r * r - (d / 2) * (d / 2)));
      // Clockwise with a positive R: the shorter arc, its centre to the right of the chord.
      const side = (clockwise ? 1 : -1) * (r >= 0 ? 1 : -1);
      c0 = mx + (side * h * dy) / d;
      c1 = my - (side * h * dx) / d;
    } else {
      const ia = got(oa) ? val[oa] * units : 0;
      const ic = got(oc) ? val[oc] * units : 0;
      c0 = absIJK ? ia + off[a] : s0 + ia;
      c1 = absIJK ? ic + off[c] : s1 + ic;
    }
    const r0 = Math.hypot(s0 - c0, s1 - c1);
    const r1 = Math.hypot(e0 - c0, e1 - c1);
    const t0 = Math.atan2(s1 - c1, s0 - c0);
    const t1 = Math.atan2(e1 - c1, e0 - c0);
    let sweep = clockwise ? t0 - t1 : t1 - t0;
    if (Math.hypot(e0 - s0, e1 - s1) < 1e-6) sweep = 2 * Math.PI;
    else if (sweep <= 0) sweep += 2 * Math.PI;
    const r = Math.max(r0, r1);
    const step = r > tol ? Math.min(2 * Math.acos(Math.max(-1, 1 - tol / r)), 0.26) : 0.26;
    const pieces = Math.min(720, Math.max(1, Math.ceil(sweep / step)));
    const kind = feedKind(de);
    for (let k = 1; k <= pieces; k++) {
      const f = k / pieces;
      const t = t0 + (clockwise ? -1 : 1) * sweep * f;
      const rr = r0 + (r1 - r0) * f;
      const p = [0, 0, 0];
      p[a] = k === pieces ? e0 : c0 + rr * Math.cos(t);
      p[c] = k === pieces ? e1 : c1 + rr * Math.sin(t);
      p[l] = start[l] + (end[l] - start[l]) * f;
      move(p[0], p[1], p[2], kind, de / pieces);
    }
  };

  /** A drilling cycle at the hole the line names: over it, down to R, fed to the depth, back up. */
  const drill = () => {
    if (got(R)) cycleR = val[R] * units + (absXYZ ? off[2] : z);
    if (got(Z)) cycleZ = absXYZ ? val[Z] * units + off[2] : cycleR + val[Z] * units;
    const hx = target(0, X, x);
    const hy = target(1, Y, y);
    move(hx, hy, z, RAPID, 0);
    move(hx, hy, cycleR, RAPID, 0);
    move(hx, hy, cycleZ, feedKind(0), 0);
    move(hx, hy, cycleBack ? Math.max(cycleStart, cycleR) : cycleR, RAPID, 0);
  };

  const comment = (i: number, end: number) => {
    while (i < end && (b[i] === 32 || b[i] === 9)) i++;
    const text = (k: number) => decoder.decode(b.subarray(k, end)).trim();
    if (startsWith(b, i, end, PREFIX.type) || startsWith(b, i, end, PREFIX.feature)) {
      const name = text(i + (b[i] === 84 ? PREFIX.type.length : PREFIX.feature.length)).slice(0, 60) || 'Extrusion';
      let id = printFeatureIds.get(name);
      if (id === undefined && printFeatures.length < 250) {
        id = printFeatures.length;
        printFeatures.push(name);
        printFeatureIds.set(name, id);
      }
      feature = id ?? 250;
    } else if (startsWith(b, i, end, PREFIX.width)) width = num(b, i + PREFIX.width.length, end);
    else if (startsWith(b, i, end, PREFIX.lineWidth)) width = num(b, skipSpace(b, i + PREFIX.lineWidth.length, end), end);
    else if (startsWith(b, i, end, PREFIX.height)) height = num(b, i + PREFIX.height.length, end);
    else if (startsWith(b, i, end, PREFIX.layerHeight)) height = num(b, skipSpace(b, i + PREFIX.layerHeight.length, end), end);
    else if (startsWith(b, i, end, PREFIX.estimate)) slicerTotal = parseDuration(text(i + PREFIX.estimate.length)) ?? slicerTotal;
    else if (startsWith(b, i, end, PREFIX.model) || startsWith(b, i, end, PREFIX.totalTime)) {
      const m = /total estimated time:\s*([^;]+)/.exec(text(i));
      if (m) slicerTotal = parseDuration(m[1]) ?? slicerTotal;
    } else if (startsWith(b, i, end, PREFIX.diameter)) {
      const d = num(b, skipSpace(b, i + PREFIX.diameter.length, end), end);
      if (d > 0.5 && d < 5) filamentDiameter = d;
    }
  };

  /** A comment in parentheses (a mill's): a cutter's diameter, as CAM programs write it ("T1 D=6. CR=0. …"). */
  const paren = (i: number, end: number) => {
    if (end - i > 300) return;
    const m = /\bT(\d+)\b.*?\bD\s*=?\s*(\d+(?:\.\d*)?)/i.exec(decoder.decode(b.subarray(i, end)));
    if (m) toolDiameters[Number(m[1])] = Number(m[2]) * units;
  };

  for (let s = 0; s < n && !ended; line++) {
    let e = b.indexOf(10, s);
    if (e < 0) e = n;
    lineStart.push(s);
    // The words of the line.
    has = 0;
    gs.length = 0;
    ms.length = 0;
    let words = false;
    let i = s;
    while (i < e) {
      const c = b[i];
      if (c === 32 || c === 9 || c === 13) {
        i++;
        continue;
      }
      if (c === 59) {
        if (!words) comment(i + 1, e);
        break;
      }
      if (c === 40) {
        const close = b.indexOf(41, i);
        const stop = close < 0 || close > e ? e : close;
        paren(i + 1, stop);
        i = stop + 1;
        continue;
      }
      if (c === 42) break; // a checksum
      if (c === 34) {
        const q = b.indexOf(34, i + 1);
        i = q < 0 || q > e ? e : q + 1;
        continue;
      }
      const k = (c | 0x20) - 97;
      if (k >= 0 && k < 26) {
        const v = num(b, i + 1, e);
        if (Number.isNaN(v)) {
          // A word without a number (M486 Apart.stl, M117's text): passed over.
          i++;
          while (i < e && b[i] !== 32 && b[i] !== 9) i++;
          continue;
        }
        i = at;
        words = true;
        if (k === 6) gs.push(v);
        else if (k === 12) ms.push(v);
        else if (k !== 13) {
          val[k] = v;
          has |= 1 << k;
        }
        continue;
      }
      i++;
    }
    s = e + 1;
    if (!words) continue;

    // A line with a printer's M word of settings (M104 T0 S175, M862.1 … F0) names a heater or a check, not a feed or a tool.
    const settings = ms.some((m) => m >= 100);
    const spindleWord = ms.some((m) => m === 3 || m === 4 || m === 5);
    if (!settings) {
      if (got(F)) feed = val[F] * (inverseTime ? 1 : units);
      if (got(T)) tool = Math.max(0, Math.min(255, Math.round(val[T])));
      if (got(S) && (spindleWord || (!ms.length && !gs.some((g) => Math.round(g * 10) === 40)))) spindleS = val[S];
    }

    // The machine's state, set by M words; a line with an M word of settings moves nothing.
    for (const m of ms) {
      const code = Math.round(m * 10);
      if (code === 820) absE = true;
      else if (code === 830) absE = false;
      else if (code === 30 || code === 40) spindle = 1;
      else if (code === 50) spindle = 2;
      else if (code === 730 && got(P) && !got(Q) && !got(S)) anchors.push({ seg: cls.length, p: val[P] });
      else if (code === 2030) [X, Y, Z, E].forEach((k, axis) => got(k) && val[k] > 0 && (maxFeed[axis] = val[k]));
      else if (code === 20 || code === 300) ended = true;
    }
    if (settings || ended) continue;

    let consumed = false;
    for (const g of gs) {
      const code = Math.round(g * 10);
      if (code === 0 || code === 10 || code === 20 || code === 30 || code === 382 || code === 383 || code === 384 || code === 385) motion = code === 0 ? 0 : code === 10 || code >= 382 ? 1 : code === 20 ? 2 : 3;
      else if (code === 170 || code === 180 || code === 190) plane = code / 10;
      else if (code === 200) units = 25.4;
      else if (code === 210) units = 1;
      else if (code === 900) {
        absXYZ = true;
        absE = true;
      } else if (code === 910) {
        absXYZ = false;
        absE = false;
      } else if (code === 901) absIJK = true;
      else if (code === 911) absIJK = false;
      else if (code === 930) {
        inverseTime = true;
        notes.add('Feeds in inverse-time mode (G93) are timed as the program says each move is to take.');
      } else if (code === 940 || code === 950) inverseTime = false;
      else if (code === 920) {
        // A new origin: the machine stays where it is.
        [X, Y, Z].forEach((k, axis) => {
          if (got(k)) off[axis] = [x, y, z][axis] - val[k] * units;
        });
        if (got(E)) eLogical = val[E];
        if (!got(X) && !got(Y) && !got(Z) && !got(E)) off.fill(0);
        consumed = true;
      } else if (code === 921) {
        off.fill(0);
        consumed = true;
      } else if (code === 280) {
        // Home: to the machine's zero, of the axes named or of all.
        const all = !got(X) && !got(Y) && !got(Z);
        move(all || got(X) ? 0 : x, all || got(Y) ? 0 : y, all || got(Z) ? 0 : z, RAPID, 0);
        [X, Y, Z].forEach((k, axis) => (all || got(k)) && (off[axis] = 0));
        consumed = true;
      } else if (code === 40) {
        pending += got(P) ? val[P] / 1000 : got(S) ? val[S] : 0;
        consumed = true;
      } else if (code === 100 || code === 110) {
        // Firmware retraction: the filament moves, the head does not.
        pending += 0.05;
        consumed = true;
      } else if (code === 800) motion = -1;
      else if (code === 810 || code === 820 || code === 830 || code === 730 || code === 850 || code === 860 || code === 890) {
        if (motion < 81) cycleStart = z;
        motion = code / 10;
      } else if (code === 980) cycleBack = true;
      else if (code === 990) cycleBack = false;
      else if (code === 50 || code === 51) notes.add('Spline moves (G5) were drawn as straight moves to where they end.');
      // Bed levelling, probing and a second home take X and Y as their own settings.
      else if (code === 290 || code === 300 || code === 310) consumed = true;
    }
    if (consumed) continue;
    const moves = got(X) || got(Y) || got(Z) || got(E) || got(I) || got(J) || got(K) || got(R);
    // An M word's own letters (M73 P1 R79) are no move; a coordinate beside a spindle or coolant word (G1 Z-1 M8) is.
    if (!moves || motion < 0 || (ms.length && !got(X) && !got(Y) && !got(Z))) continue;
    if (motion === 0 || motion === 1) linear(motion);
    else if (motion === 2 || motion === 3) arc(motion === 2);
    else if (got(X) || got(Y) || gs.length) drill();
  }
  // Every line has a start, and the file an end.
  lineStart.push(n);

  return finish({ pts, cls, pf, toolOf, wOf, hOf, deOf, feedOf, preOf, lineOf, lineStart, printFeatures, anchors, toolDiameters, notes, slicerTotal, filamentDiameter, netE, sawE, rapid: opts.rapid_mm_min ?? DEFAULT_RAPID, lines: line });
}

function skipSpace(b: Uint8Array, i: number, end: number): number {
  while (i < end && (b[i] === 32 || b[i] === 9)) i++;
  return i;
}

interface Raw {
  pts: Grow<Float32Array>;
  cls: Grow<Uint8Array>;
  pf: Grow<Uint8Array>;
  toolOf: Grow<Uint8Array>;
  wOf: Grow<Float32Array>;
  hOf: Grow<Float32Array>;
  deOf: Grow<Float32Array>;
  feedOf: Grow<Float32Array>;
  preOf: Grow<Float32Array>;
  lineOf: Grow<Uint32Array>;
  lineStart: Grow<Uint32Array>;
  printFeatures: string[];
  anchors: { seg: number; p: number }[];
  toolDiameters: Record<number, number>;
  notes: Set<string>;
  slicerTotal?: number;
  filamentDiameter: number;
  netE: number;
  sawE: boolean;
  rapid: number;
  lines: number;
}

/** The moves told as what they are, once it is known whose program it is: kinds, features, times, layers, sizes. */
function finish(raw: Raw): Toolpath {
  const count = raw.cls.length;
  const points = raw.pts.done();
  const c = raw.cls.data;
  let extrudes = 0;
  let feeds = 0;
  for (let i = 0; i < count; i++) {
    if (c[i] === EXTRUDE) extrudes++;
    else if (c[i] === FEED) feeds++;
  }
  const process: ToolpathProcess = extrudes ? 'additive' : feeds ? 'subtractive' : 'unknown';
  const kind = new Uint8Array(count);
  const feature = new Uint8Array(count);
  const width = new Float32Array(count);
  const height = new Float32Array(count);
  const time = new Float32Array(count);
  const layer = new Uint32Array(count);
  const features: ToolpathFeature[] = [];
  const featureIds = new Map<string, number>();
  const featureOf = (name: string, work: boolean): number => {
    let id = featureIds.get(name);
    if (id === undefined) {
      id = Math.min(255, features.length);
      if (features.length < 256) features.push({ name, work, segments: 0, length_mm: 0, time_s: 0 });
      featureIds.set(name, id);
    }
    return id;
  };
  const len = (i: number) => Math.hypot(points[3 * i + 3] - points[3 * i], points[3 * i + 4] - points[3 * i + 1], points[3 * i + 5] - points[3 * i + 2]);

  // The tools that do the work: named on the cuts only when there is more than one.
  const workTools = new Set<number>();
  for (let i = 0; i < count; i++) if (process === 'subtractive' ? c[i] === FEED : c[i] === EXTRUDE) workTools.add(raw.toolOf.data[i]);
  const named = workTools.size > 1;

  for (let i = 0; i < count; i++) {
    const k = c[i];
    let work = false;
    let name: string;
    if (process === 'additive') {
      work = k === EXTRUDE;
      const pfi = raw.pf.data[i];
      name = work ? (pfi < raw.printFeatures.length ? raw.printFeatures[pfi] : 'Extrusion') : 'Travel';
    } else if (process === 'subtractive') {
      work = k === FEED;
      const plunge = Math.abs(points[3 * i + 3] - points[3 * i]) < 1e-6 && Math.abs(points[3 * i + 4] - points[3 * i + 1]) < 1e-6 && points[3 * i + 5] < points[3 * i + 2];
      // With several tools each is a feature of its own, plunges and all; with one, its plunges apart from its cuts.
      name = work ? (named ? `Tool ${raw.toolOf.data[i]}` : plunge ? 'Plunge' : 'Cut') : k === FEED_OFF ? 'Spindle off' : 'Rapid';
    } else name = 'Move';
    kind[i] = work ? WORK : TRAVEL;
    feature[i] = featureOf(name, work);
  }

  // Times: at the commanded feeds; a mill's rapids at its rapid rate; a printer's G0 at its modal feed, as Marlin moves it.
  const feedTime = new Float64Array(count);
  let t = 0;
  for (let i = 0; i < count; i++) {
    const v = process === 'subtractive' && c[i] === RAPID ? raw.rapid : raw.feedOf.data[i] || DEFAULT_FEED;
    t += raw.preOf.data[i] + len(i) / (v / 60);
    feedTime[i] = t;
  }
  const feedTotal = t;
  // The slicer's own estimate, spread over the moves by its progress marks: P percent of its total at each mark.
  const total = raw.slicerTotal;
  const marks = total ? slicerMarks(raw.anchors, feedTime, total, count) : [];
  const timeSource = marks.length >= 2 ? 'slicer' : 'feed';
  if (timeSource === 'slicer') {
    let m = 0;
    for (let i = 0; i < count; i++) {
      while (m < marks.length - 2 && feedTime[i] > marks[m + 1].feed) m++;
      const a = marks[m];
      const b = marks[m + 1];
      const span = b.feed - a.feed;
      time[i] = a.time + (span > 0 ? ((feedTime[i] - a.feed) / span) * (b.time - a.time) : 0);
    }
    // Never backwards: a mark the moves outran keeps the time where it was.
    for (let i = 1; i < count; i++) if (time[i] < time[i - 1]) time[i] = time[i - 1];
  } else for (let i = 0; i < count; i++) time[i] = feedTime[i];

  // Layers: a printer's start where a bead is laid higher than the last; a mill's depth levels where a cut changes height.
  // The moves through the air before a layer's first bead belong to it.
  const layerZ: number[] = [];
  const layerFirst: number[] = [];
  let lastWork = -1;
  let current = 0;
  for (let i = 0; i < count; i++) {
    if (kind[i] === WORK) {
      const zEnd = points[3 * i + 5];
      const now = layerZ.length ? layerZ[layerZ.length - 1] : NaN;
      const fresh = !layerZ.length || (process === 'additive' ? zEnd > now + 0.01 : Math.abs(zEnd - now) > 0.01 && points[3 * i + 2] === zEnd);
      if (fresh) {
        layerZ.push(zEnd);
        layerFirst.push(lastWork + 1);
        current = layerZ.length - 1;
        for (let j = lastWork + 1; j < i; j++) layer[j] = current;
      }
      lastWork = i;
    }
    layer[i] = current;
  }
  if (!layerZ.length) {
    layerZ.push(0);
    layerFirst.push(0);
  }
  layerFirst.push(count);

  // A bead's size: as the slicer says it, else from the filament it pushes over its length and the layer's height.
  if (process === 'additive') {
    const area = Math.PI * (raw.filamentDiameter / 2) ** 2;
    for (let i = 0; i < count; i++) {
      if (kind[i] !== WORK) continue;
      const li = layer[i];
      const fromLayers = li > 0 ? layerZ[li] - layerZ[li - 1] : layerZ[li];
      const h = raw.hOf.data[i] > 0 ? raw.hOf.data[i] : fromLayers > 0.02 && fromLayers < 2 ? fromLayers : 0.2;
      const l = len(i);
      const w = raw.wOf.data[i] > 0 ? raw.wOf.data[i] : l > 0 ? (raw.deOf.data[i] * area) / (l * h) : h * 2;
      height[i] = h;
      width[i] = Math.min(Math.max(w, 0.05), 4);
    }
  }

  // What each feature takes, and where everything is.
  const work = box();
  const part = box();
  const all = box();
  // What a slicer writes as its printer's own start and end code (";TYPE:Custom"): not the part.
  const startCode = features.map((f) => /^(custom|start|end)\b/i.test(f.name));
  let workMm = 0;
  let travelMm = 0;
  for (let i = 0; i < count; i++) {
    const l = len(i);
    const f = features[feature[i]];
    f.segments++;
    f.length_mm += l;
    f.time_s += time[i] - (i ? time[i - 1] : 0);
    if (kind[i] === WORK) {
      workMm += l;
      grow(work, points, i);
      grow(work, points, i + 1);
      // A printer's part is its beads but the start code's; a mill's, where its cuts reach — not the safe height a plunge starts from.
      if (process === 'subtractive') grow(part, points, i + 1);
      else if (!startCode[feature[i]]) {
        grow(part, points, i);
        grow(part, points, i + 1);
      }
    } else travelMm += l;
    grow(all, points, i);
    grow(all, points, i + 1);
  }

  return {
    process,
    count,
    points,
    kind,
    feature,
    layer,
    width,
    height,
    time,
    tool: raw.toolOf.done(),
    line: raw.lineOf.done(),
    lineStart: raw.lineStart.done(),
    features,
    layerZ: Float32Array.from(layerZ),
    layerFirst: Uint32Array.from(layerFirst),
    bounds: { work: done(work), part: done(part) ?? done(work), all: done(all) },
    tools: [...workTools].sort((a, b) => a - b),
    toolDiameters: raw.toolDiameters,
    totals: {
      lines: raw.lines,
      time_s: count ? time[count - 1] : 0,
      feed_time_s: feedTotal,
      ...(total ? { slicer_time_s: total } : {}),
      filament_mm: raw.sawE ? raw.netE : 0,
      work_mm: workMm,
      travel_mm: travelMm,
    },
    timeSource,
    notes: [...raw.notes],
  };
}

/** The progress marks a slicer wrote (M73 P…), each as the feed time it was reached at and the slicer's time it stands for. */
function slicerMarks(anchors: { seg: number; p: number }[], feedTime: Float64Array, total: number, count: number): { feed: number; time: number }[] {
  const marks: { feed: number; time: number }[] = [{ feed: 0, time: 0 }];
  let lastP = 0;
  for (const a of anchors) {
    if (a.p <= lastP || a.p > 100) continue;
    const feed = a.seg > 0 ? feedTime[Math.min(a.seg, count) - 1] : 0;
    if (feed <= marks[marks.length - 1].feed) continue;
    marks.push({ feed, time: (a.p / 100) * total });
    lastP = a.p;
  }
  const end = count ? feedTime[count - 1] : 0;
  if (marks.length < 3) return [];
  if (end > marks[marks.length - 1].feed) marks.push({ feed: end, time: total });
  return marks;
}

type Bounds = { min: number[]; max: number[]; any: boolean };
const box = (): Bounds => ({ min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity], any: false });
function grow(b: Bounds, p: Float32Array, i: number) {
  for (let a = 0; a < 3; a++) {
    const v = p[3 * i + a];
    if (v < b.min[a]) b.min[a] = v;
    if (v > b.max[a]) b.max[a] = v;
  }
  b.any = true;
}
const done = (b: Bounds): Box3 | null => (b.any ? { min: [b.min[0], b.min[1], b.min[2]], max: [b.max[0], b.max[1], b.max[2]] } : null);
