import { symbolLayout, type SymbolLayout } from '@core/schematic';
import { partsForBoard, projectBoards } from '@core/boards';
import type { SymbolSide } from '@core/symbols';
import type { ModuleDef, ModuleLookup, Net, PartInstance, PinRef, Project } from '@core/types';
import { AUTO_NET } from '@/ui/netColor';
import { outward, routeConnections, type WirePoint, type WireSegment } from '@/features/wiring/schematicRouting';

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
  side: SymbolSide;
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
  junctions: WirePoint[];
  /** What the label at a pin says. */
  label(end: End): string;
  /** A supply or ground net. */
  supply: boolean;
  powerKind: 'ground' | 'rail' | null;
  powerGlyphs: string[];
  nameAt?: WirePoint & { anchor: 'start' | 'middle' | 'end' };
  /** Original net endpoints that live on another sheet. */
  offSheet: PinRef[];
}

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
function textBounds(at: NonNullable<NetView['nameAt']>, text: string): Box {
  const width = text.length * 8;
  const x = at.anchor === 'start' ? at.x : at.anchor === 'middle' ? at.x - width / 2 : at.x - width;
  return { x0: x - 3, y0: at.y - 12, x1: x + width + 3, y1: at.y + 3 };
}

function wireName(net: Net, segments: WireSegment[], obstacles: Box[], foreign: WireSegment[]): NetView['nameAt'] {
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
  if (def.schematicSymbol && !def.schematicSymbol.kind.startsWith('connector')) return [{ x0: x + 62, y0: y - 8, x1: x + layout.bounds.x1, y1: y + 65 }];
  return [ref, { x0: x - 3, y0: y + layout.height + 5, x1: x + Math.max(layout.width, layout.bounds.x1), y1: y + layout.bounds.y1 }];
}

export const pinKey = (ref: PinRef): string => `${ref.partId}.${ref.pinId}`;

export interface ConnectionEndpoint { board: string; part: string; pin: string }

/** Live agent edits can remove a board or move a part while a connection form is open. */
export function currentConnectionEndpoint(project: Project, lookup: ModuleLookup, value: ConnectionEndpoint): ConnectionEndpoint {
  const board = value.board === 'unassigned' || projectBoards(project).some((item) => item.id === value.board) ? value.board : 'unassigned';
  const parts = partsForBoard(project, board === 'unassigned' ? null : board);
  const part = board === value.board && parts.some((item) => item.id === value.part) ? value.part : '';
  const pins = lookup(parts.find((item) => item.id === part)?.moduleId ?? '')?.pins ?? [];
  const pin = pins.some((item) => item.id === value.pin) ? value.pin : '';
  return { board, part, pin };
}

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

/** Electrical identities stay global; only their local drawing is routed here. */
export function netViews(project: Project, lookup: ModuleLookup, symbols: Sym[]): NetView[] {
  const bodies: Box[] = symbols.map((s) => ({ x0: s.x + s.layout.body.x0, y0: s.y + s.layout.body.y0, x1: s.x + s.layout.body.x1, y1: s.y + s.layout.body.y1 }));
  const allPins = symbols.flatMap((s) => symbolLayout(s.def).pins.map((pin): End => ({ x: s.x + pin.x, y: s.y + pin.y, side: pin.side, ref: { partId: s.part.id, pinId: pin.pin.id } })));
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
  const kindOf = (ref: PinRef) => lookup(project.parts.find((p) => p.id === ref.partId)?.moduleId ?? '')?.pins?.find((x) => x.id === ref.pinId)?.kind;
  const views: NetView[] = project.nets.flatMap((net) => {
    const ends = net.nodes.map((ref) => endOf(symbols, ref)).filter((e): e is End => e !== null);
    if (!ends.length) return [];
    const local = new Set(ends.map((end) => pinKey(end.ref)));
    const offSheet = net.nodes.filter((ref) => !local.has(pinKey(ref)));
    const kinds = net.nodes.map(kindOf);
    const powerKind = kinds.includes('ground') ? 'ground' as const : kinds.some((kind) => kind === 'power_in' || kind === 'power_out') ? 'rail' as const : null;
    const own = new Set(net.nodes.map(pinKey));
    const pinObstacles = leads.filter(({ pin }) => !own.has(pinKey(pin.ref))).map(({ box }) => box);
    const obstacles = [...bodies, ...reserved, ...pinObstacles];
    const geometry = powerKind || offSheet.length ? null : routeConnections(ends, obstacles, [], foreign);
    const nameAt = geometry ? wireName(net, geometry.segments, [...obstacles, ...pinLabels], foreign) : undefined;
    if (geometry) foreign.push(...geometry.segments);
    if (nameAt) { const box = textBounds(nameAt, net.name); reserved.push(box); nameBoxes.set(net, box); }
    const powerGlyphs = powerKind ? ends.filter((end) => {
      if (allPins.some((pin) => pinKey(pin.ref) !== pinKey(end.ref) && Math.abs(pin.x - end.x) < 18 && Math.abs(pin.y - end.y) < 18)) return false;
      const d = outward(end.side);
      const [x, y] = [end.x + d.x * 24, end.y + d.y * 24];
      return !obstacles.some((box) => x + 8 > box.x0 && x - 8 < box.x1 && y + 11 > box.y0 && y - 10 < box.y1);
    }).map((end) => pinKey(end.ref)) : [];
    if (!geometry) for (const end of ends) {
      const d = outward(end.side);
      const length = powerGlyphs.includes(pinKey(end.ref)) ? 24 : 12;
      reserved.push(textBounds({ x: end.x + d.x * length + (end.side === 'left' ? -12 : 12), y: end.y + d.y * length + 5, anchor: end.side === 'left' ? 'end' : 'start' }, `${net.name}${offSheet.length ? ' ↗' : ''}`));
    }
    return [{
      net,
      color: powerKind ? 'var(--sch-power)' : 'var(--sch-wire)',
      ends,
      labelled: !geometry,
      supply: !!powerKind,
      powerKind,
      powerGlyphs,
      offSheet,
      paths: geometry?.segments.map(([a, b]) => `M${a.x},${a.y}L${b.x},${b.y}`) ?? [],
      junctions: geometry?.junctions ?? [],
      ...(nameAt ? { nameAt } : {}),
      label: () => `${net.name}${offSheet.length ? ' ↗' : ''}`,
    }];
  });
  // A later off-sheet/fallback label may occupy a previously clear wire-name slot.
  return views.map((view) => {
    const own = nameBoxes.get(view.net);
    if (!own || !reserved.some((box) => box !== own && overlaps(own, box))) return view;
    return { ...view, nameAt: undefined };
  });
}

/** How a net is called in a list: its name, or "A → B" for a two-pin net nobody named. */
export const netTitle = (net: Net): string => (AUTO_NET.test(net.name) && net.nodes.length === 2 ? `${pinKey(net.nodes[0])} → ${pinKey(net.nodes[1])}` : net.name);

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
