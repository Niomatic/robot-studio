import { projectBoards } from '@core/boards';
import { partSymbolLayout } from '@core/schematic';
import { pinKey, sheetNets, sheetSymbols, type SheetNet } from '@core/schematicDrawing';
import type { WirePoint, WireSegment } from '@core/schematicRouting';
import { projectForSchematicScope } from '@core/schematicScope';
import { boardSheets } from '@core/schematicSheets';
import type { SymbolSide } from '@core/symbols';
import type { ModuleLookup, PartInstance, PinRef, Project } from '@core/types';
import { entrySide, type BusEntry } from '@core/schematicBuses';

/** A net that a board page draws with wires, as KiCad holds it. */
export interface PageWires {
  /** Straight wires that meet only at their ends: KiCad joins wires end to end, never part-way along. */
  segments: WireSegment[];
  /** Where three or more wires (or a pin) meet. */
  junctions: WirePoint[];
  /** A global label on the wires that keeps the net's own name; absent when labels at pins name it already. */
  name?: { at: WirePoint; side: SymbolSide };
  /** Pins that keep their label too: runs drawn by hand that the router could not complete. */
  labelled: PinRef[];
  /** A bus member (brief 166, S3b): its entries on its bus, and a label of its name at each, which joins its pieces in KiCad. */
  entries?: BusEntry[];
  names?: { at: WirePoint; side: SymbolSide }[];
}

const EPS = 1e-6;
const same = (a: WirePoint, b: WirePoint) => Math.abs(a.x - b.x) < EPS && Math.abs(a.y - b.y) < EPS;
const key = (p: WirePoint) => `${p.x}:${p.y}`;

/** p lies on the closed segment ab. */
function onSegment(p: WirePoint, [a, b]: WireSegment): boolean {
  const cross = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
  return Math.abs(cross) < EPS && p.x >= Math.min(a.x, b.x) - EPS && p.x <= Math.max(a.x, b.x) + EPS && p.y >= Math.min(a.y, b.y) - EPS && p.y <= Math.max(a.y, b.y) + EPS;
}

/** Wires of two nets touch — KiCad would join them — unless they only cross each other's middles (the sheet hops those). */
const touches = (s: WireSegment, t: WireSegment) => s.some((p) => onSegment(p, t)) || t.some((p) => onSegment(p, s));

interface Box { x0: number; y0: number; x1: number; y1: number }
const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
const crosses = (box: Box, [a, b]: WireSegment) => Math.max(a.x, b.x) >= box.x0 && Math.min(a.x, b.x) <= box.x1 && Math.max(a.y, b.y) >= box.y0 && Math.min(a.y, b.y) <= box.y1;
const opposite: Record<SymbolSide, SymbolSide> = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' };

/**
 * The room a KiCad global label takes, in sheet units: from its anchor away from the side the anchor
 * is on, 1.27 mm text (10 units a letter, with its arrow) about 2.54 mm thick. It leaves the anchor
 * itself free, so the wire it sits on is not in its way.
 */
function labelBox(at: WirePoint, side: SymbolSide, text: string): Box {
  const length = text.length * 10 + 20, half = 10, gap = 2;
  if (side === 'left') return { x0: at.x + gap, x1: at.x + length, y0: at.y - half, y1: at.y + half };
  if (side === 'right') return { x0: at.x - length, x1: at.x - gap, y0: at.y - half, y1: at.y + half };
  if (side === 'top') return { x0: at.x - half, x1: at.x + half, y0: at.y + gap, y1: at.y + length };
  return { x0: at.x - half, x1: at.x + half, y0: at.y - length, y1: at.y - gap };
}

/** The net's wires cut at every point where something joins them, so each joint is an end in KiCad. */
function split(view: SheetNet): WireSegment[] {
  const points = new Map<string, WirePoint>();
  const add = (p: WirePoint) => points.set(key(p), p);
  view.segments.forEach((segment) => segment.forEach(add));
  view.ends.forEach(add);
  // The sheet joins a net's own wires where they cross (wireGeometry does); so does a junction in KiCad.
  for (const s of view.segments) for (const t of view.segments) {
    if (Math.abs(s[0].x - s[1].x) > EPS || Math.abs(t[0].y - t[1].y) > EPS) continue;
    const p = { x: s[0].x, y: t[0].y };
    if (onSegment(p, s) && onSegment(p, t)) add(p);
  }
  const out = new Map<string, WireSegment>();
  for (const [a, b] of view.segments) {
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const cuts = [...points.values()].filter((p) => onSegment(p, [a, b])).map((p) => ({ p, t: Math.hypot(p.x - a.x, p.y - a.y) / length })).sort((u, v) => u.t - v.t);
    for (let i = 1; i < cuts.length; i++) {
      const [p, q] = [cuts[i - 1].p, cuts[i].p];
      if (same(p, q)) continue;
      const segment: WireSegment = key(p) < key(q) ? [p, q] : [q, p];
      out.set(`${key(segment[0])}|${key(segment[1])}`, segment);
    }
  }
  return [...out.values()];
}

function junctionsOf(segments: WireSegment[], view: SheetNet): WirePoint[] {
  const degree = new Map<string, { p: WirePoint; n: number }>();
  const count = (p: WirePoint) => { const entry = degree.get(key(p)) ?? { p, n: 0 }; entry.n++; degree.set(key(p), entry); };
  segments.forEach((segment) => segment.forEach(count));
  view.ends.forEach(count);
  return [...degree.values()].filter((entry) => entry.n >= 3).map((entry) => entry.p);
}


type Name = NonNullable<PageWires['name']>;

/** What else is on a KiCad page: every pin (with the side it leaves its symbol by), the room of every symbol, and the wires kept so far. */
interface Page { pins: { at: WirePoint; pin: string; side: SymbolSide }[]; symbols: Box[]; segments: WireSegment[] }

/**
 * Where the label that names a net goes. First a corner or free end of its own wires, its body
 * pointing where nothing is — no wire (its own included), symbol, other label — horizontally if it can,
 * nearest to where the sheet writes the name: the way a KiCad drawing names a wire. Failing that,
 * where the sheet writes the name, then the middle of each wire, standing off it.
 */
function nameOf(view: SheetNet, segments: WireSegment[], page: Page, taken: Box[]): Name | undefined {
  const text = view.net.name;
  const pins = new Set(view.ends.map(key));
  const corners = new Map<string, WirePoint>();
  for (const segment of segments) for (const p of segment) if (!pins.has(key(p))) corners.set(key(p), p);
  const near = view.nameAt ?? { x: 0, y: 0 };
  const distance = (p: WirePoint) => Math.hypot(p.x - near.x, p.y - near.y);
  for (const at of [...corners.values()].sort((p, q) => distance(p) - distance(q))) {
    for (const side of ['right', 'left', 'top', 'bottom'] as const) {
      const box = labelBox(at, side, text);
      if (!page.segments.some((s) => crosses(box, s)) && !page.symbols.some((o) => overlaps(box, o)) && !taken.some((o) => overlaps(box, o))) return { at, side };
    }
  }
  // A label joins whatever wire runs through its anchor: keep it off every other net's wires.
  const others = page.segments.filter((s) => !segments.includes(s));
  return wireSpots(view, segments).find((spot) => !others.some((t) => onSegment(spot.at, t)));
}

/** On the wires themselves: where the sheet writes the name, then the middle of each wire, longest first; the body stands off the wire. */
function wireSpots(view: SheetNet, segments: WireSegment[]): Name[] {
  const spots: Name[] = [];
  const at = view.nameAt;
  if (at?.anchor === 'middle') {
    // wireName writes it centred 7 above or 20 below a horizontal wire…
    const wire = view.segments.find(([a, b]) => Math.abs(a.y - b.y) < EPS && (Math.abs(a.y - 7 - at.y) < EPS || Math.abs(a.y + 20 - at.y) < EPS) && Math.abs((a.x + b.x) / 2 - at.x) < EPS);
    if (wire) spots.push({ at: { x: at.x, y: wire[0].y }, side: at.y > wire[0].y ? 'top' : 'bottom' });
  } else if (at) {
    // …or beside a vertical wire, 10 to its right ('start') or left ('end'), 5 below its middle.
    const x = at.x + (at.anchor === 'start' ? -10 : 10);
    if (view.segments.some(([a, b]) => Math.abs(a.x - x) < EPS && Math.abs(b.x - x) < EPS && Math.abs((a.y + b.y) / 2 + 5 - at.y) < EPS)) spots.push({ at: { x, y: at.y - 5 }, side: at.anchor === 'start' ? 'left' : 'right' });
  }
  const length = ([a, b]: WireSegment) => Math.hypot(b.x - a.x, b.y - a.y);
  for (const [a, b] of [...segments].sort((s, t) => length(t) - length(s))) spots.push({ at: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, side: Math.abs(a.y - b.y) < EPS ? 'top' : 'left' });
  return spots;
}

/**
 * The nets the board pages draw with wires, by net id, in sheet units — what the KiCad export writes
 * as wires instead of a label at every pin. `at` is where the export puts each symbol and `pageOf`
 * the KiCad page it lands on. A net whose wires would touch a pin or a wire of something else on that
 * page (which KiCad would join) keeps its labels, and is named in the warnings.
 */
export function pageWires(project: Project, lookup: ModuleLookup, at: (part: PartInstance) => WirePoint, pageOf: (partId: string) => string): { nets: Map<string, PageWires>; warnings: string[] } {
  const placed: Project = { ...project, parts: project.parts.map((part) => ({ ...part, schematic: at(part) })) };
  const warnings: string[] = [];
  const pages = new Map<string, Page>();
  const pageFor = (id: string) => pages.get(id) ?? pages.set(id, { pins: [], symbols: [], segments: [] }).get(id)!;
  for (const part of placed.parts) {
    const layout = partSymbolLayout(placed, lookup, part);
    if (!layout) continue;
    const { x, y } = part.schematic!, page = pageFor(pageOf(part.id));
    page.symbols.push({ x0: x + layout.bounds.x0, y0: y + layout.bounds.y0, x1: x + layout.bounds.x1, y1: y + layout.bounds.y1 });
    page.pins.push(...layout.pins.map((pin) => ({ at: { x: x + pin.x, y: y + pin.y }, pin: `${part.id}.${pin.pin.id}`, side: pin.side })));
  }
  const accepted: { view: SheetNet; page: Page; where: string; segments: WireSegment[] }[] = [];
  for (const board of projectBoards(placed)) for (const sheet of boardSheets(placed, board.id)) {
    const symbols = sheetSymbols(projectForSchematicScope(placed, lookup, { kind: 'board', boardId: board.id, sheetId: sheet.id }), lookup, true, null);
    if (!symbols.length) continue;
    const page = pageFor(pageOf(symbols[0].part.id)), where = `${board.id}/${sheet.id}`;
    for (const view of sheetNets(placed, lookup, symbols, sheet.buses)) {
      if (!view.segments.length) continue;
      // A bus member with pins on other pages keeps a label at each pin: the bus only gathers what is on its page.
      if (view.bus && view.offSheet.length) { warnings.push(`${view.net.name} is on a bus of ${where} but has pins on other pages; it is exported with labels and no bus entry.`); continue; }
      const segments = split(view);
      const own = new Set(view.net.nodes.map(pinKey));
      const foreignPin = page.pins.find((pin) => !own.has(pin.pin) && segments.some((segment) => onSegment(pin.at, segment)));
      if (foreignPin || segments.some((s) => page.segments.some((t) => touches(s, t)))) {
        warnings.push(`${view.net.name} is drawn with wires on ${where}, but they would touch ${foreignPin ? `pin ${foreignPin.pin}` : 'another net\'s wire'} in KiCad; it is exported with labels.`);
        continue;
      }
      page.segments.push(...segments);
      accepted.push({ view, page, where, segments });
    }
  }
  // The names go last, once it is known which pins keep a label of their own.
  const netOf = new Map(project.nets.flatMap((net) => net.nodes.map((node): [string, string] => [pinKey(node), net.name])));
  const bare = new Set(accepted.flatMap(({ view }) => view.ends.filter((end) => !view.labelEnds.includes(end)).map((end) => pinKey(end.ref))));
  const taken = new Map([...pages.values()].map((page): [Page, Box[]] => [page, page.pins.filter((pin) => netOf.has(pin.pin) && !bare.has(pin.pin)).map((pin) => labelBox(pin.at, opposite[pin.side], netOf.get(pin.pin)!))]));
  const nets = new Map<string, PageWires>();
  for (const { view, page, where, segments } of accepted) {
    // A bus member is named at each of its entries, its label's body away from the bus: its pieces are one net by that name.
    if (view.bus) {
      nets.set(view.net.id, { segments, junctions: junctionsOf(segments, view), labelled: [], entries: view.bus.entries, names: view.bus.entries.map((entry) => ({ at: entry.at, side: opposite[entrySide(entry)] })) });
      continue;
    }
    const name = view.labelEnds.length ? undefined : nameOf(view, segments, page, taken.get(page)!);
    if (!view.labelEnds.length && !name) {
      warnings.push(`${view.net.name} is drawn with wires on ${where}, but no point of them is free for the label that names it in KiCad; it is exported with labels.`);
      continue;
    }
    if (name) taken.get(page)!.push(labelBox(name.at, name.side, view.net.name));
    nets.set(view.net.id, { segments, junctions: junctionsOf(segments, view), labelled: view.labelEnds.map((end) => end.ref), ...(name ? { name } : {}) });
  }
  return { nets, warnings };
}
