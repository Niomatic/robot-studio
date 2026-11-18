import { simplifyPath, type WirePoint } from './schematicRouting';
import type { SymbolSide } from './symbols';
import type { Net, PinRef, Project, Vec2 } from './types';

/**
 * How a net is drawn on its schematic sheet, when somebody drew it (brief 114): runs from a pin
 * to a pin through bend points, in sheet units (20 = one grid step). Drawing only — what is
 * connected is the net's pins; a net nobody drew is routed automatically. Kept apart from the
 * netlist in `Project.schematicWires`, by net id. (Not the robot's physical wires: those are parts.)
 */
export interface SchematicWire {
  from: PinRef;
  to: PinRef;
  via: Vec2[];
  /** Its corners are 45° bends, as KiCad's and Altium's 45° mode draws them (brief 166, S3b); square corners when absent. */
  diagonal?: true;
}

export const MAX_SCHEMATIC_WIRES = 256;
export const MAX_SCHEMATIC_BENDS = 64;
const LIMIT = 1e6;

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const key = (ref: PinRef) => `${ref.partId}.${ref.pinId}`;
const round = (v: number) => Math.round(v * 10) / 10;

function pinOf(value: unknown, net: Net, what: string): PinRef {
  const ref = record(value) && typeof value.partId === 'string' && typeof value.pinId === 'string' ? { partId: value.partId, pinId: value.pinId } : null;
  if (!ref) throw new Error(`A schematic wire's ${what} must be a pin ({ partId, pinId }).`);
  if (!net.nodes.some((node) => key(node) === key(ref))) throw new Error(`${key(ref)} is not a pin of net ${net.name}: a schematic wire only draws a net, it never connects. Use connect_pins first.`);
  return ref;
}

/** The wires given for one net, checked: both ends pins of that net, bend points finite. Throws an actionable error. */
export function validateSchematicWires(net: Net, value: unknown): SchematicWire[] {
  if (!Array.isArray(value)) throw new Error('Schematic wires must be a list of { from, to, via }.');
  if (value.length > MAX_SCHEMATIC_WIRES) throw new Error(`A net is drawn with at most ${MAX_SCHEMATIC_WIRES} wires.`);
  return value.map((wire) => {
    if (!record(wire) || Object.keys(wire).some((k) => !['from', 'to', 'via', 'diagonal'].includes(k))) throw new Error('A schematic wire accepts only from, to, via and diagonal.');
    if (wire.diagonal !== undefined && typeof wire.diagonal !== 'boolean') throw new Error('diagonal is true (45° corners) or false.');
    const from = pinOf(wire.from, net, 'start'), to = pinOf(wire.to, net, 'end');
    if (key(from) === key(to)) throw new Error(`A schematic wire must join two different pins (${key(from)} twice).`);
    const via = wire.via ?? [];
    if (!Array.isArray(via) || via.length > MAX_SCHEMATIC_BENDS) throw new Error(`Bend points ("via") are a list of at most ${MAX_SCHEMATIC_BENDS} [x, y] pairs.`);
    return { from, to, via: via.map((point): Vec2 => {
      if (!Array.isArray(point) || point.length !== 2 || !point.every((v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= LIMIT)) throw new Error(`A bend point must be [x, y] with finite numbers within ±${LIMIT}.`);
      return [round(point[0]), round(point[1])];
    }), ...(wire.diagonal === true ? { diagonal: true as const } : {}) };
  });
}

/** Whether a net is drawn with a label at each pin by choice (brief 114's "labels by hand"), where it could have been wires. */
export const drawnAsLabels = (project: Pick<Project, 'schematicLabels'>, netId: string): boolean => !!project.schematicLabels?.includes(netId);

/** Draws a net with labels (true) or as wires again (false); its drawn wires are kept for when it is wires again. */
export function setDrawnAsLabels(project: Project, netId: string, labels: boolean): void {
  const kept = (project.schematicLabels ?? []).filter((id) => id !== netId);
  if (labels) kept.push(netId);
  if (kept.length) project.schematicLabels = kept.sort(); else delete project.schematicLabels;
}

/** Wires whose net or pins are gone go; a net left with none is drawn automatically again. A label choice goes with its net. */
export function pruneSchematicWires(project: Project): void {
  if (project.schematicLabels) {
    const nets = new Set(project.nets.map((net) => net.id));
    const kept = [...new Set(project.schematicLabels.filter((id) => typeof id === 'string' && nets.has(id)))].sort();
    if (kept.length) project.schematicLabels = kept; else delete project.schematicLabels;
  }
  const all = project.schematicWires;
  if (!all) return;
  const nets = new Map(project.nets.map((net) => [net.id, new Set(net.nodes.map(key))]));
  for (const [id, wires] of Object.entries(all)) {
    const pins = nets.get(id);
    const kept = pins ? wires.filter((wire) => pins.has(key(wire.from)) && pins.has(key(wire.to))) : [];
    if (kept.length) all[id] = kept;
    else delete all[id];
  }
  if (!Object.keys(all).length) delete project.schematicWires;
}

/** A project file's drawn wires: refused when malformed, pruned when stale. */
export function normalizeSchematicWires(project: Project): void {
  if (project.schematicLabels !== undefined && !Array.isArray(project.schematicLabels)) throw new Error('Project schematicLabels must be a list of net ids.');
  const raw = project.schematicWires as unknown;
  if (raw === undefined) { pruneSchematicWires(project); return; }
  if (!record(raw)) throw new Error('Project schematicWires must be an object of net ids.');
  const out: Record<string, SchematicWire[]> = {};
  for (const [id, wires] of Object.entries(raw)) {
    const net = project.nets.find((item) => item.id === id);
    if (!net || !Array.isArray(wires)) continue;
    // Pins may have left the net in an older file: keep what still holds, check the rest of the shape strictly.
    const pins = new Set(net.nodes.map(key));
    out[id] = validateSchematicWires(net, wires.filter((wire) => record(wire) && record(wire.from) && record(wire.to) && pins.has(key(wire.from as unknown as PinRef)) && pins.has(key(wire.to as unknown as PinRef))));
  }
  project.schematicWires = out;
  pruneSchematicWires(project);
}

/** Moves the drawing of nets that were merged into one onto the one that stays. */
export function mergeSchematicWires(project: Project, into: string, from: string): void {
  // A net that was drawn with labels keeps them once it has taken another in.
  if (drawnAsLabels(project, from)) setDrawnAsLabels(project, into, true);
  const moved = project.schematicWires?.[from];
  if (!moved) return;
  project.schematicWires![into] = [...(project.schematicWires![into] ?? []), ...moved];
  delete project.schematicWires![from];
}

const horizontal = (side: SymbolSide) => side === 'left' || side === 'right';

/**
 * The drawn line of a wire: pin, bend points, pin, made orthogonal. Two points that share no
 * axis get a corner — leaving a pin along the pin's own direction, horizontal first elsewhere —
 * which is also how a run follows a symbol that was moved after it was drawn.
 */
export function wirePath(from: WirePoint & { side: SymbolSide }, via: Vec2[], to: WirePoint & { side: SymbolSide }, diagonal = false): WirePoint[] {
  const points: WirePoint[] = [{ x: from.x, y: from.y }, ...via.map(([x, y]) => ({ x, y })), { x: to.x, y: to.y }];
  if (diagonal) return diagonalPath(points);
  const out: WirePoint[] = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const [p, q] = [points[i - 1], points[i]];
    if (p.x !== q.x && p.y !== q.y) {
      const first = i === 1, last = i === points.length - 1;
      if (first && last && horizontal(from.side) === horizontal(to.side)) {
        // Both pins face the same axis: a Z with its middle run half-way.
        if (horizontal(from.side)) { const x = Math.round((p.x + q.x) / 40) * 20; out.push({ x, y: p.y }, { x, y: q.y }); }
        else { const y = Math.round((p.y + q.y) / 40) * 20; out.push({ x: p.x, y }, { x: q.x, y }); }
      } else if (first ? horizontal(from.side) : last ? !horizontal(to.side) : true) out.push({ x: q.x, y: p.y });
      else out.push({ x: p.x, y: q.y });
    }
    out.push(q);
  }
  return simplifyPath(out);
}

const snapGrid = (v: number) => Math.round(v / 20) * 20;

/**
 * A run through its points with 45° corners (brief 166, S3b): between two points that share no axis it goes straight, then
 * slants the rest of the way at 45° (the last leg, into its pin, slants first and arrives straight), as KiCad's and Altium's
 * 45° mode draws. A pin to a pin with nothing between: straight out, the slant, straight in.
 */
function diagonalPath(points: WirePoint[]): WirePoint[] {
  const out: WirePoint[] = [points[0]];
  // The straight part runs along the axis the run is longer in (the slant takes up the other): first, or last into a pin.
  const leg = (p: WirePoint, q: WirePoint, straightFirst: boolean) => {
    const dx = q.x - p.x, dy = q.y - p.y, m = Math.min(Math.abs(dx), Math.abs(dy));
    if (!dx || !dy || Math.abs(dx) === Math.abs(dy)) return [q];
    const sx = Math.sign(dx), sy = Math.sign(dy), alongX = Math.abs(dx) > Math.abs(dy);
    const corner = straightFirst
      ? (alongX ? { x: q.x - sx * m, y: p.y } : { x: p.x, y: q.y - sy * m })
      : (alongX ? { x: p.x + sx * m, y: q.y } : { x: q.x, y: p.y + sy * m });
    return [corner, q];
  };
  const n = points.length;
  if (n === 2) {
    // Straight out of the first pin, the slant in the middle, straight into the other.
    const [p, q] = points, dx = q.x - p.x, dy = q.y - p.y, m = Math.min(Math.abs(dx), Math.abs(dy));
    if (dx && dy && Math.abs(dx) !== Math.abs(dy)) {
      if (Math.abs(dx) > Math.abs(dy)) { const run = snapGrid((Math.abs(dx) - m) / 2) * Math.sign(dx); out.push({ x: p.x + run, y: p.y }, { x: p.x + run + Math.sign(dx) * m, y: q.y }); }
      else { const run = snapGrid((Math.abs(dy) - m) / 2) * Math.sign(dy); out.push({ x: p.x, y: p.y + run }, { x: q.x, y: p.y + run + Math.sign(dy) * m }); }
    }
    out.push(q);
    return simplifyPath(out);
  }
  for (let i = 1; i < n; i++) out.push(...leg(points[i - 1], points[i], i < n - 1));
  return simplifyPath(out);
}
