import type { Geometry, MaterialKind, MechPort, ModuleDef, PinDef, PinKind, Primitive, Vec2, Vec3 } from '../types';

export const COLOR = {
  steel: '#c2c6cc',
  darkSteel: '#6f747d',
  chrome: '#dfe3e8',
  alu: '#c9cdd3',
  black: '#1b1c20',
  brass: '#c9a24a',
  gold: '#d8b23f',
  copper: '#b87333',
  rubber: '#141416',
  pcbGreen: '#1d6b45',
  pcbBlue: '#16508f',
  pcbRed: '#9c2424',
  pcbPurple: '#4a2a7a',
  pcbBlack: '#1a1d22',
  white: '#e8e8e4',
  yellow: '#e2b21c',
  blue: '#2a63c9',
  red: '#c0392b',
  orange: '#d9742b',
  grey: '#8c9097',
  shield: '#3a3d44',
};

// ─────────────── primitive constructors ───────────────

export const box = (
  size: Vec3,
  position: Vec3 = [0, 0, 0],
  color: string = COLOR.grey,
  material: MaterialKind = 'plastic',
  rotation?: Vec3,
): Primitive => ({ shape: { type: 'box', size }, position, color, material, ...(rotation ? { rotation } : {}) });

export const cyl = (
  radius: number,
  height: number,
  position: Vec3 = [0, 0, 0],
  color: string = COLOR.steel,
  material: MaterialKind = 'metal',
  opts: { radiusTop?: number; rotation?: Vec3 } = {},
): Primitive => ({
  shape: { type: 'cylinder', radius, height, ...(opts.radiusTop !== undefined ? { radiusTop: opts.radiusTop } : {}) },
  position,
  color,
  material,
  ...(opts.rotation ? { rotation: opts.rotation } : {}),
});

export const tube = (
  outerRadius: number,
  innerRadius: number,
  height: number,
  position: Vec3 = [0, 0, 0],
  color: string = COLOR.steel,
  material: MaterialKind = 'metal',
  rotation?: Vec3,
): Primitive => ({
  shape: { type: 'tube', outerRadius, innerRadius, height },
  position,
  color,
  material,
  ...(rotation ? { rotation } : {}),
});

export const sphere = (
  radius: number,
  position: Vec3 = [0, 0, 0],
  color: string = COLOR.steel,
  material: MaterialKind = 'metal',
): Primitive => ({ shape: { type: 'sphere', radius }, position, color, material });

export const extrude = (
  points: Vec2[],
  height: number,
  position: Vec3 = [0, 0, 0],
  color: string = COLOR.alu,
  material: MaterialKind = 'metal',
  opts: { circles?: Vec3[]; holes?: Vec2[][]; rotation?: Vec3 } = {},
): Primitive => ({
  shape: {
    type: 'extrude',
    points,
    height,
    ...(opts.circles?.length ? { circles: opts.circles } : {}),
    ...(opts.holes?.length ? { holes: opts.holes } : {}),
  },
  position,
  color,
  material,
  ...(opts.rotation ? { rotation: opts.rotation } : {}),
});

// ─────────────── 2D outlines ───────────────

const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** Rectangle centred on the origin, optionally with rounded corners. */
export function rectPoints(w: number, h: number, radius = 0, segments = 6): Vec2[] {
  const hw = w / 2;
  const hh = h / 2;
  const r = Math.max(0, Math.min(radius, hw, hh));
  if (r === 0) return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
  const pts: Vec2[] = [];
  const corners: [number, number, number][] = [
    [hw - r, -hh + r, -90],
    [hw - r, hh - r, 0],
    [-hw + r, hh - r, 90],
    [-hw + r, -hh + r, 180],
  ];
  for (const [cx, cy, start] of corners) {
    for (let i = 0; i <= segments; i++) {
      const a = ((start + (90 * i) / segments) * Math.PI) / 180;
      pts.push([r3(cx + r * Math.cos(a)), r3(cy + r * Math.sin(a))]);
    }
  }
  return pts;
}

/** Regular hexagon by across-flats size. */
export function hexPoints(acrossFlats: number): Vec2[] {
  const r = acrossFlats / 2 / Math.cos(Math.PI / 6);
  const pts: Vec2[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i;
    pts.push([r3(r * Math.cos(a)), r3(r * Math.sin(a))]);
  }
  return pts;
}

export function circlePoints(radius: number, n = 32): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    const a = (2 * Math.PI * i) / n;
    pts.push([r3(radius * Math.cos(a)), r3(radius * Math.sin(a))]);
  }
  return pts;
}

// ─────────────── pins ───────────────

export type PinSeed = Omit<PinDef, 'id'> & { id?: string };
type Extra = Partial<Omit<PinDef, 'id' | 'name' | 'kind'>> & { id?: string };

const seed = (name: string, kind: PinKind, extra: Extra = {}): PinSeed => ({ name, kind, ...extra });

export const pin = {
  gnd: (name = 'GND', extra?: Extra) => seed(name, 'ground', extra),
  /** Supply input accepting vmin…vmax volts. */
  vin: (name: string, vmin: number, vmax: number, extra?: Extra) => seed(name, 'power_in', { vmin, vmax, ...extra }),
  /** Regulated/source output at `voltage` volts. */
  vout: (name: string, voltage: number, extra?: Extra) => seed(name, 'power_out', { voltage, ...extra }),
  io: (name: string, gpio?: string, functions?: string[], extra?: Extra) =>
    seed(name, 'io', { ...(gpio !== undefined ? { gpio } : {}), ...(functions?.length ? { functions } : {}), ...extra }),
  in: (name: string, extra?: Extra) => seed(name, 'input', extra),
  out: (name: string, extra?: Extra) => seed(name, 'output', extra),
  pas: (name: string, extra?: Extra) => seed(name, 'passive', extra),
};

/** Two vertical pin columns (DIP style). Both columns are listed top → bottom. */
export function dualRow(left: PinSeed[], right: PinSeed[], rowSpacing: number, pitch = 2.54): PinSeed[] {
  const place = (list: PinSeed[], x: number, side: 'left' | 'right') =>
    list.map((p, i) => ({ ...p, side, pos: [r3(x), r3(((list.length - 1) / 2 - i) * pitch)] as Vec2 }));
  return [...place(left, -rowSpacing / 2, 'left'), ...place(right, rowSpacing / 2, 'right')];
}

/** One pin row. Horizontal by default (left → right); vertical rows run top → bottom. */
export function singleRow(
  list: PinSeed[],
  opts: { pitch?: number; x?: number; y?: number; vertical?: boolean; side?: 'left' | 'right' } = {},
): PinSeed[] {
  const { pitch = 2.54, x = 0, y = 0, vertical = false, side = 'left' } = opts;
  return list.map((p, i) => {
    const o = (i - (list.length - 1) / 2) * pitch;
    const pos: Vec2 = vertical ? [r3(x), r3(y - o)] : [r3(x + o), r3(y)];
    return { side, ...p, pos };
  });
}

/** Assigns stable, unique pin ids derived from the pin names. */
export function pins(...groups: PinSeed[][]): PinDef[] {
  const used = new Map<string, number>();
  return groups.flat().map((p) => {
    const base = (p.id ?? p.name).replace(/[^A-Za-z0-9_+\-]/g, '_');
    const n = (used.get(base) ?? 0) + 1;
    used.set(base, n);
    return { ...p, id: n === 1 ? base : `${base}_${n}` };
  });
}

// ─────────────── PCB-style module bodies ───────────────

export const PCB_T = 1.6;

/** A component sitting on top of a module's PCB. */
export const onBoard = (size: Vec3, x: number, y: number, color: string = COLOR.black, material: MaterialKind = 'plastic'): Primitive =>
  box(size, [x, y, PCB_T + size[2] / 2], color, material);

export function boardGeometry(o: {
  w: number;
  h: number;
  color?: string;
  pins?: PinDef[];
  /** Pin headers pointing down (plugs into a carrier), up, female sockets on top, or bare pads. */
  headers?: 'down' | 'up' | 'socket' | 'none';
  extras?: Primitive[];
}): Geometry {
  const prims: Primitive[] = [box([o.w, o.h, PCB_T], [0, 0, PCB_T / 2], o.color ?? COLOR.pcbGreen, 'pcb')];
  const headers = o.headers ?? 'down';
  for (const p of o.pins ?? []) {
    if (!p.pos) continue;
    const [x, y] = p.pos;
    if (headers === 'socket') {
      prims.push(box([2.54, 2.54, 8.5], [x, y, PCB_T + 4.25], COLOR.black, 'plastic'));
    } else if (headers === 'down') {
      prims.push(box([2.54, 2.54, 2.5], [x, y, -1.25], COLOR.black, 'plastic'));
      prims.push(box([0.64, 0.64, 10.6], [x, y, -3.2], COLOR.gold, 'metal'));
    } else if (headers === 'up') {
      prims.push(box([2.54, 2.54, 2.5], [x, y, PCB_T + 1.25], COLOR.black, 'plastic'));
      prims.push(box([0.64, 0.64, 10.6], [x, y, PCB_T + 3.2], COLOR.gold, 'metal'));
    } else {
      prims.push(cyl(0.9, 0.12, [x, y, PCB_T + 0.03], COLOR.gold, 'metal'));
    }
  }
  if (o.extras) prims.push(...o.extras);
  return { primitives: prims };
}

/** The underside of a board or a pack: the face it is mounted by. */
export const SEAT: MechPort = { id: 'seat', kind: 'face', position: [0, 0, 0], axis: [0, 0, -1], note: 'Underside' };

export const builtin = (def: Omit<ModuleDef, 'source'>): ModuleDef => ({ ...def, source: 'builtin' });
