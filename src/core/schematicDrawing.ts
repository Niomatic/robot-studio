import { busEntryFor, busOf, entrySide, type BusEntry, type SchematicBus } from './schematicBuses';
import { AUTO_NET } from './commands/shared';
import { isStandardId } from './library/standard';
import { schematicPicture, schematicTitle, symbolLayout, symbolMirror, symbolTurn, type SymbolLayout } from './schematic';
import { outward, routeConnections, segmentsOf, wireGeometry, type WireLink, type WirePoint, type WireSegment } from './schematicRouting';
import { drawnAsLabels, wirePath } from './schematicWires';
import { codeEntry } from './sketch';
import type { SymbolSide } from './symbols';
import type { ModuleDef, ModuleLookup, Net, PartInstance, PinRef, Project } from './types';

/**
 * A schematic sheet as it is drawn, worked out from the project: its symbols, and each net as
 * wires (hand-drawn where somebody drew it, routed elsewhere) or as labels. The window draws it
 * and the server tells agents what it shows. Derived, never stored.
 */

export interface Sym {
  part: PartInstance;
  def: ModuleDef;
  layout: SymbolLayout;
  x: number;
  y: number;
  /** The part's picture, the square avatar at the top left of its box. */
  picture?: string;
  /** Beside the picture: its friendly title, and what it exactly is. */
  title?: string;
  detail?: string;
  /** A programmed unit: the file its code opens on, and how many source files it has (brief 124). */
  code?: { path: string; files: number };
}

/** A pin of a symbol, where a wire or a label attaches on the sheet. */
export interface End {
  x: number;
  y: number;
  side: SymbolSide;
  ref: PinRef;
}

/** One run of a net as drawn: from a pin to a pin, through its points (the pins first and last). */
export interface SheetLink { from: End; to: End; points: WirePoint[]; /** Drawn with 45° corners (brief 166, S3b). */ diagonal?: boolean }

export interface SheetNet {
  net: Net;
  ends: End[];
  /** Drawn with labels only: no wire of it on this sheet. */
  labelled: boolean;
  /** Pins that carry the net's name: all of them when it is labelled, or when hand-drawn runs leave pins the router cannot reach. */
  labelEnds: End[];
  /** The wires, merged where runs share a trunk. */
  segments: WireSegment[];
  /** The wires as SVG path data; where a wire of another net crosses, the horizontal one hops over it. */
  paths: string[];
  /** Every run, pin to pin: what dragging a wire edits. */
  links: SheetLink[];
  /** Some of its runs were drawn by hand (Project.schematicWires). */
  drawn: boolean;
  /** Where three or more branches meet: the dots. */
  junctions: WirePoint[];
  /** Where this net's horizontal wires hop over another net's. */
  hops: WirePoint[];
  /** Drawn on a bus of this page (brief 166, S3b): its entries on the bus, where its wires end and its name is written. */
  bus?: { id: string; entries: BusEntry[] };
  /** What a label at a pin says. */
  labelText: string;
  /** A supply or ground net. */
  supply: boolean;
  powerKind: 'ground' | 'rail' | null;
  powerGlyphs: string[];
  nameAt?: WirePoint & { anchor: 'start' | 'middle' | 'end' };
  /** Original net endpoints that live on another sheet. */
  offSheet: PinRef[];
  /** Drawn with labels because somebody chose it, though all of it is on this sheet and it is no supply. */
  byChoice?: boolean;
}

/** A net of supply or ground, by the pins on it: what is drawn with labels and power symbols, and what a copied part keeps. */
export function netPowerKind(project: Project, lookup: ModuleLookup, net: Net): 'ground' | 'rail' | null {
  const kinds = net.nodes.map((ref) => lookup(project.parts.find((p) => p.id === ref.partId)?.moduleId ?? '')?.pins?.find((x) => x.id === ref.pinId)?.kind);
  return kinds.includes('ground') ? 'ground' : kinds.some((kind) => kind === 'power_in' || kind === 'power_out') ? 'rail' : null;
}

interface Box { x0: number; y0: number; x1: number; y1: number }

/** Radius of a hop where wires of two nets cross. */
export const HOP = 5;
const EPS = 1e-6;

const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
function textBounds(at: NonNullable<SheetNet['nameAt']>, text: string): Box {
  const width = text.length * 8;
  const x = at.anchor === 'start' ? at.x : at.anchor === 'middle' ? at.x - width / 2 : at.x - width;
  return { x0: x - 3, y0: at.y - 12, x1: x + width + 3, y1: at.y + 3 };
}

function wireName(net: Net, segments: WireSegment[], obstacles: Box[], foreign: WireSegment[]): SheetNet['nameAt'] {
  if (AUTO_NET.test(net.name)) return undefined;
  const width = net.name.length * 8;
  const free = (x: number, y: number, anchor: 'start' | 'middle' | 'end') => {
    const label = textBounds({ x, y, anchor }, net.name);
    return !obstacles.some((box) => overlaps(label, box)) && ![...foreign, ...segments].some(([a, b]) => a.x === b.x
      ? a.x > label.x0 && a.x < label.x1 && Math.max(a.y, b.y) > label.y0 && Math.min(a.y, b.y) < label.y1
      : a.y > label.y0 && a.y < label.y1 && Math.max(a.x, b.x) > label.x0 && Math.min(a.x, b.x) < label.x1);
  };
  const horizontal = segments.filter(([a, b]) => a.y === b.y && Math.abs(a.x - b.x) >= width + 20).sort((a, b) => Math.abs(b[1].x - b[0].x) - Math.abs(a[1].x - a[0].x));
  for (const [a, b] of horizontal) for (const y of [a.y - 7, a.y + 20]) {
    const x = (a.x + b.x) / 2;
    if (free(x, y, 'middle')) return { x, y, anchor: 'middle' };
  }
  const vertical = segments.filter(([a, b]) => a.x === b.x && Math.abs(a.y - b.y) >= 28).sort((a, b) => Math.abs(b[1].y - b[0].y) - Math.abs(a[1].y - a[0].y));
  for (const [a, b] of vertical) for (const anchor of ['start', 'end'] as const) {
    const x = a.x + (anchor === 'start' ? 10 : -10);
    const y = (a.y + b.y) / 2 + 5;
    if (free(x, y, anchor)) return { x, y, anchor };
  }
  return undefined;
}

function annotations(sym: Sym): Box[] {
  const { x, y, layout, def, part } = sym;
  const ref = { x0: x - 3, y0: y + layout.bounds.y0, x1: x + part.id.length * 10 + 4, y1: y - 4 };
  const text = layout.text;
  if (text) {
    // A standard component's small picture sits under its value: wires keep clear of it too.
    const foot = isStandardId(def.id) ? text.thumb.y1 + 3 : text.caption + 20;
    return text.anchor === 'start'
      ? [{ x0: x + 62, y0: y - 8, x1: x + layout.bounds.x1, y1: y + foot }]
      // A lying symbol is written above and below: its two pins leave between the two.
      : [{ x0: x + layout.bounds.x0, y0: y + text.ref - 14, x1: x + layout.bounds.x1, y1: y + text.ref + 4 }, { x0: x + layout.bounds.x0, y0: y + text.value - 14, x1: x + layout.bounds.x1, y1: y + foot }];
  }
  return [ref, { x0: x - 3, y0: y + layout.height + 5, x1: x + Math.max(layout.width, layout.bounds.x1), y1: y + layout.bounds.y1 }];
}

export const pinKey = (ref: PinRef): string => `${ref.partId}.${ref.pinId}`;

/** Every pin that is on a net, as "PART.PIN". */
export const wiredPins = (project: Project): Set<string> => new Set(project.nets.flatMap((n) => n.nodes.map(pinKey)));

/**
 * The symbols of the sheet. With `allPins` false a symbol shows only its connected pins,
 * which is what keeps a 40-pin board readable; a part with nothing connected shows them all.
 */
export function sheetSymbols(project: Project, lookup: ModuleLookup, allPins: boolean, moved: Readonly<Record<string, { x: number; y: number; units?: Record<string, { dx: number; dy: number }> }>> | null): Sym[] {
  const wired = wiredPins(project);
  const list: Sym[] = [];
  for (const part of project.parts) {
    const def = lookup(part.moduleId);
    if (!def?.pins?.length) continue;
    const connected = new Set(def.pins.filter((pin) => wired.has(`${part.id}.${pin.id}`)).map((pin) => pin.id));
    const at = moved?.[part.id] ?? part.schematic ?? { x: 60, y: 40 };
    const picture = schematicPicture(project, lookup, part);
    // Where its sub-components stand (brief 166, S3g): as one of them is dragged, as the part keeps them otherwise.
    const layout = symbolLayout(def, allPins || !connected.size ? undefined : connected, !!picture, symbolTurn(part), symbolMirror(part), moved?.[part.id]?.units ?? part.schematic?.units);
    list.push({ part, def, layout, x: at.x, y: at.y, ...(picture ? { picture, ...schematicTitle(part, def) } : {}), ...(def.programmable ? { code: codeEntry(project, part.id, def) } : {}) });
  }
  return list;
}

export function endOf(symbols: Sym[], ref: PinRef): End | null {
  const sym = symbols.find((s) => s.part.id === ref.partId);
  const pin = sym?.layout.byId[ref.pinId];
  return sym && pin ? { x: sym.x + pin.x, y: sym.y + pin.y, side: pin.side, ref } : null;
}

/** The runs drawn by hand whose two pins are both on this sheet, as lines through their bend points. */
function drawnLinks(project: Project, net: Net, ends: End[]): WireLink<End>[] {
  const byKey = new Map(ends.map((end) => [pinKey(end.ref), end]));
  return (project.schematicWires?.[net.id] ?? []).flatMap((wire) => {
    const [a, b] = [byKey.get(pinKey(wire.from)), byKey.get(pinKey(wire.to))];
    return a && b ? [{ a, b, points: wirePath(a, wire.via, b, wire.diagonal), ...(wire.diagonal ? { diagonal: true } : {}) }] : [];
  });
}

/** A horizontal wire as path data, hopping over the crossings at `xs` (merged where two are closer than a hop). */
function hopped([a, b]: WireSegment, xs: number[]): string {
  const [x0, x1] = a.x < b.x ? [a.x, b.x] : [b.x, a.x];
  let d = `M${x0},${a.y}`;
  const runs: [number, number][] = [];
  for (const x of xs.sort((p, q) => p - q)) {
    const last = runs[runs.length - 1];
    if (last && x - HOP <= last[1] + 2) last[1] = x + HOP;
    else runs.push([x - HOP, x + HOP]);
  }
  for (const [s, e] of runs) d += `L${s},${a.y}A${(e - s) / 2},${HOP} 0 0 1 ${e},${a.y}`;
  return `${d}L${x1},${a.y}`;
}

/** Path data for every net, and where its horizontal wires cross another net's vertical ones. */
function crossings(views: SheetNet[]): void {
  const verticals = views.map((view) => view.segments.filter(([a, b]) => Math.abs(a.x - b.x) < EPS));
  views.forEach((view, i) => {
    view.hops = [];
    view.paths = view.segments.map((segment) => {
      const [a, b] = segment;
      if (Math.abs(a.y - b.y) >= EPS) return `M${a.x},${a.y}L${b.x},${b.y}`;
      const [x0, x1] = [Math.min(a.x, b.x), Math.max(a.x, b.x)];
      const xs = verticals.flatMap((list, j) => j === i ? [] : list.filter(([p, q]) => p.x >= x0 + HOP && p.x <= x1 - HOP && a.y > Math.min(p.y, q.y) + EPS && a.y < Math.max(p.y, q.y) - EPS).map(([p]) => p.x));
      view.hops.push(...xs.map((x) => ({ x, y: a.y })));
      return xs.length ? hopped(segment, xs) : `M${a.x},${a.y}L${b.x},${b.y}`;
    });
  });
}

/**
 * A net drawn on a bus (brief 166, S3b): from each of its pins a wire to its entry on the bus, the 45° entry, its name there.
 * The bus is the connection on the page: its pins are not routed to each other.
 */
function busMember(net: Net, ends: End[], offSheet: PinRef[], bus: SchematicBus, obstacles: Box[], foreign: WireSegment[], taken: Set<string>): SheetNet {
  // Each pin its own place on the bus, routed round the symbols as any wire is; straight when no way round is found.
  const entries = ends.map((end) => busEntryFor(bus.points, end, taken));
  const runs = ends.map((end, i) => {
    const at: End = { ...entries[i].at, side: entrySide(entries[i]), ref: end.ref };
    return routeConnections([end, at], obstacles, [], foreign)?.links[0]?.points ?? wirePath(end, [], at);
  });
  const geometry = wireGeometry(runs.flatMap((points) => segmentsOf(points)), ends);
  return {
    net, ends, labelled: false, labelEnds: [], supply: false, powerKind: null, powerGlyphs: [], offSheet,
    segments: geometry.segments, paths: [], links: [], drawn: false, junctions: geometry.junctions, hops: [],
    labelText: `${net.name}${offSheet.length ? ' ↗' : ''}`, bus: { id: bus.id, entries },
  };
}

/** Electrical identities stay global; only their local drawing is routed here. */
export function sheetNets(project: Project, lookup: ModuleLookup, symbols: Sym[], buses: SchematicBus[] = []): SheetNet[] {
  const bodies: Box[] = symbols.map((s) => ({ x0: s.x + s.layout.body.x0, y0: s.y + s.layout.body.y0, x1: s.x + s.layout.body.x1, y1: s.y + s.layout.body.y1 }));
  const allPins = symbols.flatMap((s) => symbolLayout(s.def, undefined, !!s.picture, symbolTurn(s.part), symbolMirror(s.part)).pins.map((pin): End => ({ x: s.x + pin.x, y: s.y + pin.y, side: pin.side, ref: { partId: s.part.id, pinId: pin.pin.id } })));
  const symbolById = new Map(symbols.map((sym) => [sym.part.id, sym]));
  const pinLabels = allPins.flatMap((pin): Box[] => {
    const sym = symbolById.get(pin.ref.partId)!;
    if (sym.def.schematicSymbol || (pin.side !== 'left' && pin.side !== 'right')) return [];
    const left = sym.x + sym.layout.body.x0, right = sym.x + sym.layout.body.x1;
    const width = pin.ref.pinId.length * 9 + 4;
    return [{ x0: pin.side === 'left' ? left - 7 - width : right + 4, y0: pin.y - 18, x1: pin.side === 'left' ? left - 4 : right + 7 + width, y1: pin.y - 4 }];
  });
  const leads = allPins.map((pin) => {
    const sym = symbolById.get(pin.ref.partId)!;
    const x = pin.side === 'left' ? sym.x + sym.layout.body.x0 : pin.side === 'right' ? sym.x + sym.layout.body.x1 : pin.x;
    const y = pin.side === 'top' ? sym.y + sym.layout.body.y0 : pin.side === 'bottom' ? sym.y + sym.layout.body.y1 : pin.y;
    return { pin, box: { x0: Math.min(pin.x, x) - 4, y0: Math.min(pin.y, y) - 4, x1: Math.max(pin.x, x) + 4, y1: Math.max(pin.y, y) + 4 } };
  });
  const reserved: Box[] = symbols.flatMap(annotations);
  const nameBoxes = new Map<Net, Box>();
  const foreign: WireSegment[] = [];
  // The places on each bus its entries already take: two members never share an entry.
  const busTaken = new Map<string, Set<string>>();
  const views: SheetNet[] = project.nets.flatMap((net) => {
    const ends = net.nodes.map((ref) => endOf(symbols, ref)).filter((e): e is End => e !== null);
    if (!ends.length) return [];
    const local = new Set(ends.map((end) => pinKey(end.ref)));
    const offSheet = net.nodes.filter((ref) => !local.has(pinKey(ref)));
    const powerKind = netPowerKind(project, lookup, net);
    const bus = powerKind ? undefined : busOf(buses, net.id);
    const own = new Set(net.nodes.map(pinKey));
    const pinObstacles = leads.filter(({ pin }) => !own.has(pinKey(pin.ref))).map(({ box }) => box);
    const obstacles = [...bodies, ...reserved, ...pinObstacles];
    if (bus) {
      const member = busMember(net, ends, offSheet, bus, obstacles, foreign, busTaken.get(bus.id) ?? busTaken.set(bus.id, new Set()).get(bus.id)!);
      foreign.push(...member.segments);
      return [member];
    }
    // Supplies, nets that leave the sheet and nets somebody chose to label are drawn with labels; the rest as wires, by hand where somebody drew them.
    const byChoice = !powerKind && !offSheet.length && drawnAsLabels(project, net.id);
    const wired = !powerKind && !offSheet.length && !byChoice;
    const drawn = wired ? drawnLinks(project, net, ends) : [];
    const routed = wired ? routeConnections(ends, obstacles, [], foreign, drawn) : null;
    const geometry = routed ?? (drawn.length ? { ...wireGeometry(drawn.flatMap((link) => segmentsOf(link.points)), ends), links: drawn } : null);
    const labelEnds = routed ? [] : ends;
    const labelText = `${net.name}${offSheet.length ? ' ↗' : ''}`;
    const nameAt = geometry && !labelEnds.length ? wireName(net, geometry.segments, [...obstacles, ...pinLabels], foreign) : undefined;
    if (geometry) foreign.push(...geometry.segments);
    if (nameAt) { const box = textBounds(nameAt, net.name); reserved.push(box); nameBoxes.set(net, box); }
    const powerGlyphs = powerKind ? ends.filter((end) => {
      if (allPins.some((pin) => pinKey(pin.ref) !== pinKey(end.ref) && Math.abs(pin.x - end.x) < 18 && Math.abs(pin.y - end.y) < 18)) return false;
      const d = outward(end.side);
      const [x, y] = [end.x + d.x * 24, end.y + d.y * 24];
      return !obstacles.some((box) => x + 8 > box.x0 && x - 8 < box.x1 && y + 11 > box.y0 && y - 10 < box.y1);
    }).map((end) => pinKey(end.ref)) : [];
    for (const end of labelEnds) {
      const d = outward(end.side);
      const length = powerGlyphs.includes(pinKey(end.ref)) ? 24 : 12;
      reserved.push(textBounds({ x: end.x + d.x * length + (end.side === 'left' ? -12 : 12), y: end.y + d.y * length + 5, anchor: end.side === 'left' ? 'end' : 'start' }, labelText));
    }
    return [{
      net,
      ends,
      labelled: !geometry,
      labelEnds,
      supply: !!powerKind,
      powerKind,
      powerGlyphs,
      offSheet,
      segments: geometry?.segments ?? [],
      paths: [],
      links: geometry?.links.map((link) => ({ from: link.a, to: link.b, points: link.points, ...((link as { diagonal?: boolean }).diagonal ? { diagonal: true } : {}) })) ?? [],
      drawn: drawn.length > 0,
      junctions: geometry?.junctions ?? [],
      hops: [],
      labelText,
      ...(nameAt ? { nameAt } : {}),
      ...(byChoice ? { byChoice } : {}),
    }];
  });
  crossings(views);
  // A later off-sheet/fallback label may occupy a previously clear wire-name slot.
  return views.map((view) => {
    const own = nameBoxes.get(view.net);
    if (!own || !reserved.some((box) => box !== own && overlaps(own, box))) return view;
    return { ...view, nameAt: undefined };
  });
}

/** The rectangle that holds every symbol with its pin stubs and labels. */
export function sheetExtent(symbols: Sym[]): Box | null {
  if (!symbols.length) return null;
  return {
    x0: Math.min(...symbols.map((s) => s.x + s.layout.bounds.x0 - 80)),
    y0: Math.min(...symbols.map((s) => s.y + s.layout.bounds.y0 - 24)),
    x1: Math.max(...symbols.map((s) => s.x + s.layout.bounds.x1 + 80)),
    y1: Math.max(...symbols.map((s) => s.y + s.layout.bounds.y1 + 24)),
  };
}
