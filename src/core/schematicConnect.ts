import { symbolLayout, symbolTurn } from './schematic';
import { pinKey, sheetNets, sheetSymbols, type SheetNet, type Sym } from './schematicDrawing';
import type { ModuleDef, ModuleLookup, PartInstance, PinRef, Project } from './types';

/**
 * A pin that comes to rest on another pin, or on a wire, is connected to it (brief 136).
 * Pure: the sheet shows the touches while a symbol is dragged and stores them when it is let go.
 */
export interface PinTouch {
  pin: PinRef;
  x: number;
  y: number;
  /** The pin it lies on — or, on a wire, a pin of that wire's net: connecting the two joins the net either way. */
  to: PinRef;
  on: 'pin' | 'wire';
  /** What it joins, in words: the net's name, or the pin. */
  label: string;
}

// Pins and wires sit on the sheet's grid; this only forgives rounding.
const NEAR = 0.5;
const near = (a: number, b: number) => Math.abs(a - b) <= NEAR;
const between = (v: number, a: number, b: number) => v >= Math.min(a, b) - NEAR && v <= Math.max(a, b) + NEAR;

/**
 * What the pins of `moved` touch where it stands now, as far as touching connects: a pin that is on no net
 * joins the pin or the wire it rests on, and a free pin is taken into the net of a wired pin laid on it — but
 * two nets are never merged by a touch (turning a wired resistor across a bus must not short it).
 * `nets` are the wires as the person sees them — drawn before the move — and a net the moved symbol is
 * already on is left out: its wires follow the symbol.
 */
export function pinTouches(moved: Sym, symbols: Sym[], nets: SheetNet[]): PinTouch[] {
  const netOf = new Map<string, SheetNet>();
  for (const view of nets) for (const node of view.net.nodes) netOf.set(pinKey(node), view);
  const touches: PinTouch[] = [];
  for (const mine of moved.layout.pins) {
    const pin: PinRef = { partId: moved.part.id, pinId: mine.pin.id };
    const x = moved.x + mine.x, y = moved.y + mine.y;
    const own = netOf.get(pinKey(pin));
    let touch: PinTouch | undefined;
    for (const other of symbols) {
      if (other.part.id === moved.part.id) continue;
      const hit = other.layout.pins.find((p) => near(other.x + p.x, x) && near(other.y + p.y, y));
      if (!hit) continue;
      const to: PinRef = { partId: other.part.id, pinId: hit.pin.id };
      const theirs = netOf.get(pinKey(to));
      // Two pins that are each on a net of their own are left as they are: touching never merges two nets.
      if (!own || !theirs) touch = { pin, x, y, to, on: 'pin', label: (theirs ?? own)?.net.name ?? pinKey(to) };
      break;
    }
    // Only a pin that is on no net yet joins the wire it rests on: a wired pin laid across another net stays on its own.
    if (!touch && !own) {
      const wire = nets.find((view) => !view.net.nodes.some((node) => node.partId === moved.part.id)
        && view.segments.some(([a, b]) => near(a.x, b.x) ? near(x, a.x) && between(y, a.y, b.y) : near(y, a.y) && between(x, a.x, b.x)));
      if (wire) touch = { pin, x, y, to: wire.net.nodes[0], on: 'wire', label: wire.net.name };
    }
    if (touch) touches.push(touch);
  }
  return touches;
}

/**
 * Says of a place on the sheet whether a new symbol could stand there with none of its pins resting on a pin or
 * a wire. Touching means connected to the eye, so a part that is only being added must touch nothing by accident.
 * `project` is the sheet without the new part.
 */
export function touchesNothing(project: Project, lookup: ModuleLookup, part: PartInstance, def: ModuleDef): (at: { x: number; y: number }) => boolean {
  const layout = symbolLayout(def, undefined, false, symbolTurn(part));
  let drawn: { symbols: Sym[]; nets: SheetNet[] } | undefined;
  return (at) => {
    // The sheet is drawn once, and only when a place is asked about.
    if (!drawn) { const symbols = sheetSymbols(project, lookup, true, null); drawn = { symbols, nets: sheetNets(project, lookup, symbols) }; }
    return !pinTouches({ part, def, layout, x: at.x, y: at.y }, drawn.symbols, drawn.nets).length;
  };
}
