import type { PrintDown, PrintPattern, PrintSettings, PrintSupports } from './types';

/**
 * A printed part's settings as numbers (brief 174): which face lies on the bed, layers, walls, infill, supports.
 * What a slicer is told, what the Make sheet says, and what decides whether the part fits its printer as it is
 * printed. Pure: the shape of the settings, their words, and the part turned onto the bed.
 */

/** Each face that can lie on the bed, in the words a person reads. */
export const PRINT_DOWN: Record<PrintDown, string> = {
  '-z': 'as modelled, its −Z face on the bed',
  '+z': 'upside down, its +Z face on the bed',
  '-x': 'on its −X face',
  '+x': 'on its +X face',
  '-y': 'on its −Y face',
  '+y': 'on its +Y face',
};
export const PRINT_DOWNS = Object.keys(PRINT_DOWN) as PrintDown[];
export const PRINT_SUPPORTS: PrintSupports[] = ['none', 'bed', 'everywhere'];
export const PRINT_PATTERNS: PrintPattern[] = ['gyroid', 'grid', 'cubic', 'honeycomb', 'rectilinear', 'triangles', 'lightning'];

const SUPPORT_TEXT: Record<PrintSupports, string> = { none: 'no supports', bed: 'supports from the bed', everywhere: 'supports everywhere' };

const within = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;

/** Print settings from untrusted input (MCP, project files), validated as a whole: absent fields stay absent. */
export function normalizePrint(raw: any): PrintSettings {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('print is an object: { down, layer_mm, walls, infill, pattern, supports, brim_mm } — each may be left out.');
  const known = ['down', 'layer_mm', 'walls', 'infill', 'pattern', 'supports', 'brim_mm'];
  const extra = Object.keys(raw).filter((k) => !known.includes(k));
  if (extra.length) throw new Error(`print does not take "${extra[0]}": it takes ${known.join(', ')}.`);
  const out: PrintSettings = {};
  const given = (k: string) => raw[k] !== undefined && raw[k] !== null;
  if (given('down')) {
    if (!(raw.down in PRINT_DOWN)) throw new Error(`print.down is the direction of the part's own frame that faces the bed: one of ${PRINT_DOWNS.join(', ')} ("-z" is as modelled).`);
    out.down = raw.down;
  }
  if (given('layer_mm')) {
    if (!within(raw.layer_mm, 0.04, 1)) throw new Error('print.layer_mm is the layer height in mm, e.g. 0.2.');
    out.layer_mm = raw.layer_mm;
  }
  if (given('walls')) {
    if (!Number.isInteger(raw.walls) || !within(raw.walls, 1, 20)) throw new Error('print.walls is how many perimeters go round every layer: a whole number, e.g. 3.');
    out.walls = raw.walls;
  }
  if (given('infill')) {
    if (!within(raw.infill, 0, 1)) throw new Error('print.infill is the infill density from 0 to 1: 0.4 is 40 %.');
    out.infill = raw.infill;
  }
  if (given('pattern')) {
    if (!PRINT_PATTERNS.includes(raw.pattern)) throw new Error(`print.pattern is one of ${PRINT_PATTERNS.join(', ')}.`);
    out.pattern = raw.pattern;
  }
  if (given('supports')) {
    if (!PRINT_SUPPORTS.includes(raw.supports)) throw new Error('print.supports is "none", "bed" (only where an overhang is above the bed) or "everywhere".');
    out.supports = raw.supports;
  }
  if (given('brim_mm')) {
    if (!within(raw.brim_mm, 0, 30)) throw new Error('print.brim_mm is the width of a brim round the first layer in mm (0 for none).');
    out.brim_mm = raw.brim_mm;
  }
  return out;
}

const pct = (n: number) => `${Math.round(n * 100)} %`;

/** The settings as chips, in the order a person sets a slicer up: "0.2 mm layers", "4 walls", "40 % gyroid infill", "no supports". */
export function printFacts(print: PrintSettings): string[] {
  return [
    ...(print.layer_mm !== undefined ? [`${print.layer_mm} mm layers`] : []),
    ...(print.walls !== undefined ? [`${print.walls} ${print.walls === 1 ? 'wall' : 'walls'}`] : []),
    ...(print.infill !== undefined ? [`${pct(print.infill)}${print.pattern ? ` ${print.pattern}` : ''} infill`] : print.pattern ? [`${print.pattern} infill`] : []),
    ...(print.supports ? [SUPPORT_TEXT[print.supports]] : []),
    ...(print.brim_mm ? [`${print.brim_mm} mm brim`] : []),
  ];
}

/** The settings in one line, the face on the bed first. */
export const printText = (print: PrintSettings): string => [...(print.down ? [PRINT_DOWN[print.down]] : []), ...printFacts(print)].join(' · ');

const AXIS: Record<string, 0 | 1 | 2> = { x: 0, y: 1, z: 2 };

/** A part's box as it stands on the bed: its two sides on the bed, then its height. */
export function onBed(size: readonly number[], down: PrintDown = '-z'): [number, number, number] {
  const up = AXIS[down[1]];
  const [a, b] = [0, 1, 2].filter((i) => i !== up);
  return [size[a], size[b], size[up]];
}

/**
 * A point of the part's own frame as it is on the bed: turned so that `down` points to −Z. A quarter turn about
 * one axis (a half turn for "+z"), so lengths and handedness are kept.
 */
export function toBed(p: readonly number[], down: PrintDown = '-z'): [number, number, number] {
  const [x, y, z] = p;
  switch (down) {
    case '-z':
      return [x, y, z];
    case '+z':
      return [x, -y, -z]; // half a turn about X
    case '-x':
      return [-z, y, x]; // −X to −Z: a quarter turn about Y
    case '+x':
      return [z, y, -x];
    case '-y':
      return [x, -z, y]; // −Y to −Z: a quarter turn about X
    case '+y':
      return [x, z, -y];
  }
}

/** A binary STL turned onto the bed (`down` to −Z) and set down on z = 0, its middle over the origin. The bytes are a new buffer. */
export function stlOnBed(stl: Uint8Array, down: PrintDown = '-z'): Uint8Array {
  const out = new Uint8Array(stl);
  const view = new DataView(out.buffer);
  const triangles = out.byteLength >= 84 ? view.getUint32(80, true) : -1;
  if (triangles < 0 || out.byteLength < 84 + triangles * 50) throw new Error('Not a binary STL.');
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  const each = (visit: (at: number, isNormal: boolean) => void) => {
    for (let t = 0; t < triangles; t++) for (let v = 0; v < 4; v++) visit(84 + t * 50 + v * 12, v === 0);
  };
  const read = (at: number) => [view.getFloat32(at, true), view.getFloat32(at + 4, true), view.getFloat32(at + 8, true)];
  const write = (at: number, p: number[]) => p.forEach((n, i) => view.setFloat32(at + i * 4, n, true));
  each((at, isNormal) => {
    const p = toBed(read(at), down);
    write(at, p);
    if (!isNormal) p.forEach((n, i) => ((min[i] = Math.min(min[i], n)), (max[i] = Math.max(max[i], n))));
  });
  const shift = [-(min[0] + max[0]) / 2, -(min[1] + max[1]) / 2, -min[2]];
  each((at, isNormal) => {
    if (!isNormal) write(at, read(at).map((n, i) => n + shift[i]));
  });
  return out;
}
