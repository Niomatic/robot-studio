import { symbolLayout, type SymbolLayout } from '@core/schematic';
import type { ModuleDef, ModuleLookup, Net, PartInstance, PinRef, Project } from '@core/types';
import { AUTO_NET, netColor } from '@/ui/netColor';

/** What the wiring sheet draws, worked out from the project: symbols, and each net as wires or as labels. */

export interface Sym {
  part: PartInstance;
  def: ModuleDef;
  layout: SymbolLayout;
  x: number;
  y: number;
}

/** A pin of a symbol, where a wire or a label attaches on the sheet. */
export interface End {
  x: number;
  y: number;
  side: 'left' | 'right';
  ref: PinRef;
}

export interface NetView {
  net: Net;
  color: string;
  ends: End[];
  /** True: drawn as a label on every pin. False: drawn as wires. */
  labelled: boolean;
  /** Wire paths (SVG path data), when drawn as wires. */
  paths: string[];
  /** Pins a wire passes through on its way (three or more pins on one wire). */
  junctions: End[];
  /** What the label at a pin says. */
  label(end: End): string;
  /** A supply or ground net. */
  supply: boolean;
}

type Point = [number, number];
interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export const pinKey = (ref: PinRef): string => `${ref.partId}.${ref.pinId}`;

/** Every pin that is on a net, as "PART.PIN". */
export const wiredPins = (project: Project): Set<string> => new Set(project.nets.flatMap((n) => n.nodes.map(pinKey)));

/**
 * The symbols of the sheet. With `allPins` false a symbol shows only its connected pins,
 * which is what keeps a 40-pin board readable; a part with nothing connected shows them all.
 */
export function sheetSymbols(project: Project, lookup: ModuleLookup, allPins: boolean, moved: { id: string; x: number; y: number } | null): Sym[] {
  const wired = wiredPins(project);
  const list: Sym[] = [];
  for (const part of project.parts) {
    const def = lookup(part.moduleId);
    if (!def?.pins?.length) continue;
    const connected = new Set(def.pins.filter((pin) => wired.has(`${part.id}.${pin.id}`)).map((pin) => pin.id));
    const at = moved?.id === part.id ? moved : (part.schematic ?? { x: 60, y: 40 });
    list.push({ part, def, layout: allPins || !connected.size ? symbolLayout(def) : symbolLayout(def, connected), x: at.x, y: at.y });
  }
  return list;
}

export function endOf(symbols: Sym[], ref: PinRef): End | null {
  const sym = symbols.find((s) => s.part.id === ref.partId);
  const pin = sym?.layout.byId[ref.pinId];
  return sym && pin ? { x: sym.x + pin.x, y: sym.y + pin.y, side: pin.side, ref } : null;
}

/** An orthogonal wire between two pins, leaving each in the direction it points. */
function wire(a: End, b: End, lane: number): Point[] {
  const out = (e: End) => e.x + (e.side === 'left' ? -12 : 12);
  const [ax, bx] = [out(a), out(b)];
  const mid = a.side === b.side ? (a.side === 'right' ? Math.max(ax, bx) + 14 + lane : Math.min(ax, bx) - 14 - lane) : (ax + bx) / 2 + lane;
  return [[a.x, a.y], [ax, a.y], [mid, a.y], [mid, b.y], [bx, b.y], [b.x, b.y]];
}

/** True when a segment of the polyline passes through one of the boxes. */
function crosses(points: Point[], boxes: Box[]): boolean {
  for (let i = 1; i < points.length; i++) {
    const [x0, x1] = [Math.min(points[i - 1][0], points[i][0]), Math.max(points[i - 1][0], points[i][0])];
    const [y0, y1] = [Math.min(points[i - 1][1], points[i][1]), Math.max(points[i - 1][1], points[i][1])];
    if (boxes.some((r) => x0 < r.x1 && x1 > r.x0 && y0 < r.y1 && y1 > r.y0)) return true;
  }
  return false;
}

const path = (points: Point[]): string => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x},${y}`).join(' ');

/**
 * Each net as it is drawn. A short signal between two or three pins is a wire. Supplies,
 * grounds, nets of many pins and any net whose wire would cut through a symbol are a
 * coloured label on every pin instead — the sheet stays readable and the name says the rest.
 */
export function netViews(project: Project, lookup: ModuleLookup, symbols: Sym[]): NetView[] {
  const bodies: Box[] = symbols.map((s) => ({ x0: s.x - 4, y0: s.y - 4, x1: s.x + s.layout.width + 4, y1: s.y + s.layout.height + 4 }));
  const kindOf = (ref: PinRef) => lookup(project.parts.find((p) => p.id === ref.partId)?.moduleId ?? '')?.pins?.find((x) => x.id === ref.pinId)?.kind;
  return project.nets.map((net, index) => {
    const ends = net.nodes.map((ref) => endOf(symbols, ref)).filter((e): e is End => e !== null);
    const supply = net.nodes.some((ref) => ['ground', 'power_in', 'power_out'].includes(kindOf(ref) ?? ''));
    const sorted = [...ends].sort((a, b) => a.x - b.x || a.y - b.y);
    const wires = sorted.slice(1).map((end, i) => wire(sorted[i], end, (index % 5) * 6));
    const labelled = supply || ends.length > 3 || wires.some((w) => crosses(w, bodies));
    return {
      net,
      color: netColor(net.name),
      ends,
      labelled,
      supply,
      paths: labelled ? [] : wires.map(path),
      junctions: labelled ? [] : sorted.slice(1, -1),
      // A two-pin net nobody named is labelled with where it goes.
      label: (end) => (AUTO_NET.test(net.name) && ends.length === 2 ? pinKey(ends.find((o) => o !== end)!.ref) : net.name),
    };
  });
}

/** How a net is called in a list: its name, or "A → B" for a two-pin net nobody named. */
export const netTitle = (net: Net): string => (AUTO_NET.test(net.name) && net.nodes.length === 2 ? `${pinKey(net.nodes[0])} → ${pinKey(net.nodes[1])}` : net.name);

/** The rectangle that holds every symbol with its pin stubs and labels. */
export function sheetExtent(symbols: Sym[]): Box | null {
  if (!symbols.length) return null;
  return {
    x0: Math.min(...symbols.map((s) => s.x - 110)),
    y0: Math.min(...symbols.map((s) => s.y - 40)),
    x1: Math.max(...symbols.map((s) => s.x + s.layout.width + 110)),
    y1: Math.max(...symbols.map((s) => s.y + s.layout.height + 30)),
  };
}
