import type { SymbolSide } from './symbols';
import type { Net, Project, Vec2 } from './types';

/**
 * Buses on a page (brief 166, S3b): several nets drawn as one thick line, each member reaching it from its pins through a
 * 45° bus entry with its name at the entry — as KiCad's and Altium's buses. Drawing only: the nets are what is connected,
 * and a bus only says how a page draws them. Kept on the page, by net id.
 */
export interface SchematicBus {
  id: string;
  /** What the bus is called: KiCad's group bus "NAME{A B C}" carries it. */
  name: string;
  /** Its members, by net id, in the order they are read. */
  nets: string[];
  /** Its line through its corners, sheet units; every segment horizontal or vertical. */
  points: Vec2[];
}

export const MAX_BUSES = 64;
export const MAX_BUS_NETS = 64;
const MAX_POINTS = 64;
const LIMIT = 1e5;
/** How far a member's wire stops short of the bus: the 45° entry spans the rest (one grid step, as KiCad's 2.54 mm). */
export const ENTRY = 20;
const NAME = /^[A-Za-z_][A-Za-z0-9_.+-]{0,39}$/;
/** A net KiCad can name inside a group bus: no space, no brace or bracket. */
export const BUS_MEMBER_NAME = /^[A-Za-z0-9_.+\-/]{1,60}$/;

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

export function busPoint(value: unknown, what: string): Vec2 {
  if (!Array.isArray(value) || value.length !== 2 || !value.every((v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= LIMIT)) throw new Error(`A bus's ${what} is [x, y] in sheet units within ±${LIMIT}.`);
  return [Math.round(value[0] * 10) / 10, Math.round(value[1] * 10) / 10];
}

/** A bus's line, checked: 2 to 64 corners, each segment horizontal or vertical and of some length. */
export function busLine(value: unknown): Vec2[] {
  if (!Array.isArray(value) || value.length < 2 || value.length > MAX_POINTS) throw new Error(`A bus's line is 2 to ${MAX_POINTS} points [x, y].`);
  const points = value.map((point, i) => busPoint(point, `point ${i + 1}`));
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    if (a[0] !== b[0] && a[1] !== b[1]) throw new Error('A bus runs horizontally or vertically: each two points in a row share x or y.');
    if (a[0] === b[0] && a[1] === b[1]) throw new Error('A bus\'s line has two points in a row at one place.');
  }
  return points;
}

export function busName(value: unknown): string {
  if (typeof value !== 'string' || !NAME.test(value.trim())) throw new Error('A bus is named with a letter first, then letters, digits, _ . + or - (at most 40): KiCad calls it so.');
  return value.trim();
}

/** The buses of a page as a file holds them, checked for shape; whether their nets exist is pruneBuses' to say. */
export function normalizeBuses(value: unknown, where: string): SchematicBus[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > MAX_BUSES) throw new Error(`The buses of ${where} are a list of at most ${MAX_BUSES}.`);
  const ids = new Set<string>(), members = new Set<string>();
  const buses = value.map((raw): SchematicBus => {
    if (!record(raw) || Object.keys(raw).some((key) => !['id', 'name', 'nets', 'points'].includes(key))) throw new Error(`A bus of ${where} holds only id, name, nets and points.`);
    if (typeof raw.id !== 'string' || !/^B\d{1,6}$/.test(raw.id) || ids.has(raw.id)) throw new Error(`A bus of ${where} has an id B1, B2 … of its own.`);
    ids.add(raw.id);
    if (!Array.isArray(raw.nets) || raw.nets.length > MAX_BUS_NETS || raw.nets.some((id) => typeof id !== 'string')) throw new Error(`A bus's members are at most ${MAX_BUS_NETS} net ids.`);
    for (const id of raw.nets as string[]) { if (members.has(id)) throw new Error(`A net is in one bus of a page at most (${id} on ${where}).`); members.add(id); }
    return { id: raw.id, name: busName(raw.name), nets: [...raw.nets as string[]], points: busLine(raw.points) };
  });
  return buses.length ? buses : undefined;
}

/** Members whose nets are gone leave their bus; a bus with none left goes. */
export function pruneBuses(project: Project): void {
  const nets = new Set(project.nets.map((net) => net.id));
  for (const board of project.boards ?? []) for (const sheet of board.sheets ?? []) {
    if (!sheet.buses) continue;
    const kept = sheet.buses.map((bus) => ({ ...bus, nets: bus.nets.filter((id) => nets.has(id)) })).filter((bus) => bus.nets.length);
    if (kept.length) sheet.buses = kept; else delete sheet.buses;
  }
}

/** When two nets become one, the one that stays takes the other's place in a bus. */
export function mergeBusMembers(project: Project, into: string, from: string): void {
  for (const board of project.boards ?? []) for (const sheet of board.sheets ?? []) for (const bus of sheet.buses ?? []) {
    if (!bus.nets.includes(from)) continue;
    bus.nets = bus.nets.includes(into) ? bus.nets.filter((id) => id !== from) : bus.nets.map((id) => (id === from ? into : id));
  }
}

/** What KiCad's group bus label says: its name and its members' names. */
export const kicadBusLabel = (bus: SchematicBus, nets: Net[]): string => `${bus.name}{${bus.nets.map((id) => nets.find((net) => net.id === id)?.name ?? id).join(' ')}}`;

export interface BusEntry {
  /** The bus runs up and down where the entry meets it (else across). */
  vertical: boolean;
  /** Where the member's wire stops: the entry's outer end. */
  at: { x: number; y: number };
  /** Where the entry meets the bus line. */
  on: { x: number; y: number };
}

/**
 * Where a member's pin meets the bus: the nearest point of the line, moved so the 45° entry (one grid step each way) lies on
 * it — on the pin's side of the bus, the outer end level with the pin where it can be.
 */
export function busEntryFor(points: Vec2[], pin: { x: number; y: number; side: SymbolSide }, taken?: Set<string>): BusEntry {
  if (taken) {
    // Another member's entry already there: the nearest free place along the bus, a grid step at a time.
    const key = (p: { x: number; y: number }) => `${p.x}:${p.y}`;
    for (let step = 0; step <= 2000; step += ENTRY) for (const shift of step ? [step, -step] : [0]) {
      const vertical = nearestStretch(points, pin).vertical;
      const entry = busEntryFor(points, vertical ? { ...pin, y: pin.y + shift } : { ...pin, x: pin.x + shift });
      if (![entry.at, entry.on].some((p) => taken.has(key(p)))) { taken.add(key(entry.at)); taken.add(key(entry.on)); return entry; }
    }
  }

  let best: { entry: BusEntry; distance: number } | null = null;
  for (let i = 1; i < points.length; i++) {
    const [[ax, ay], [bx, by]] = [points[i - 1], points[i]];
    if (ax === bx) {
      // A vertical stretch: the entry leaves it toward the pin, slanting down (up at the stretch's lower end).
      const [y0, y1] = [Math.min(ay, by), Math.max(ay, by)];
      const s = pin.x < ax ? -1 : 1;
      const y = Math.min(Math.max(pin.y, y0), y1 - ENTRY);
      const down = y + ENTRY <= y1;
      const at = { x: ax + s * ENTRY, y: down ? y : Math.max(y0 + ENTRY, Math.min(pin.y, y1)) }, on = { x: ax, y: at.y + (down ? ENTRY : -ENTRY) };
      const distance = Math.abs(pin.x - at.x) + Math.abs(pin.y - at.y);
      if (!best || distance < best.distance) best = { entry: { vertical: true, at, on }, distance };
    } else {
      const [x0, x1] = [Math.min(ax, bx), Math.max(ax, bx)];
      const s = pin.y < ay ? -1 : 1;
      const x = Math.min(Math.max(pin.x, x0), x1 - ENTRY);
      const right = x + ENTRY <= x1;
      const at = { x: right ? x : Math.max(x0 + ENTRY, Math.min(pin.x, x1)), y: ay + s * ENTRY }, on = { x: at.x + (right ? ENTRY : -ENTRY), y: ay };
      const distance = Math.abs(pin.x - at.x) + Math.abs(pin.y - at.y);
      if (!best || distance < best.distance) best = { entry: { vertical: false, at, on }, distance };
    }
  }
  return best!.entry;
}

/** The bus a net is drawn on, on this page. */
export const busOf = (buses: SchematicBus[] | undefined, netId: string): SchematicBus | undefined => buses?.find((bus) => bus.nets.includes(netId));

/** Which way a member's wire leaves the entry's outer end: away from the bus. */
export const entrySide = (entry: BusEntry): SymbolSide => entry.vertical ? (entry.at.x < entry.on.x ? 'left' : 'right') : (entry.at.y < entry.on.y ? 'top' : 'bottom');

/** Whether the stretch of the line nearest a point runs up and down. */
function nearestStretch(points: Vec2[], p: { x: number; y: number }): { vertical: boolean } {
  let best = { vertical: true, distance: Infinity };
  for (let i = 1; i < points.length; i++) {
    const [[ax, ay], [bx, by]] = [points[i - 1], points[i]];
    const qx = Math.min(Math.max(p.x, Math.min(ax, bx)), Math.max(ax, bx)), qy = Math.min(Math.max(p.y, Math.min(ay, by)), Math.max(ay, by));
    const distance = Math.abs(p.x - qx) + Math.abs(p.y - qy);
    if (distance < best.distance) best = { vertical: ax === bx, distance };
  }
  return best;
}
