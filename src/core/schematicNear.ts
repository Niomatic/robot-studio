import { canTurn, SCH, schematicSlotNear, symbolLayout, symbolOriginAt } from './schematic';
import { touchesNothing } from './schematicConnect';
import { netPowerKind, sheetNets, sheetSymbols } from './schematicDrawing';
import { projectForSchematicScope } from './schematicScope';
import { projectForSchematicSheet, schematicSheetById, schematicSheetOfPart } from './schematicSheets';
import { labelBox, overlaps } from './sheetReview/geometry';
import type { SymbolTurn } from './symbols';
import type { ModuleLookup, PartInstance, Project } from './types';

type Point = { x: number; y: number };

/** Where a symbol stands when it is placed by what it connects to: its origin on the grid, and the turn of a two-terminal one. */
export interface NearPlace { x: number; y: number; rotation?: SymbolTurn }

/** A pin of the part and where it is pulled to: the pins of others it joins, and which side of their symbol those are on. */
interface Pulled { pin: number; at: Point; side: string; supply?: true }

const mean = (points: Point[]): Point => ({ x: points.reduce((s, p) => s + p.x, 0) / points.length, y: points.reduce((s, p) => s + p.y, 0) / points.length });

/** How far a part stands out from the one pin it hangs on: room for a wire to be drawn, and for both symbols' writing. */
const OUT = 6 * SCH.grid;

/**
 * A part on supplies alone — a decoupling capacitor — stands by the symbol that shares most of its nets, the chip before a passive
 * (the one with more pins), at that symbol's pin of a rail (not ground, which is everywhere): the pin it serves.
 */
function bySupply(project: Project, lookup: ModuleLookup, partId: string, pins: string[], ends: Map<string, Point & { side: string }>): Pulled[] {
  const nets = project.nets.filter((net) => net.nodes.some((node) => node.partId === partId));
  const shared = new Map<string, number>(), size = new Map<string, number>();
  for (const key of ends.keys()) { const id = key.slice(0, key.lastIndexOf('.')); size.set(id, (size.get(id) ?? 0) + 1); }
  for (const net of nets) for (const id of new Set(net.nodes.filter((node) => node.partId !== partId && ends.has(`${node.partId}.${node.pinId}`)).map((node) => node.partId))) shared.set(id, (shared.get(id) ?? 0) + 1);
  const best = [...shared].sort((a, b) => b[1] - a[1] || (size.get(b[0]) ?? 0) - (size.get(a[0]) ?? 0) || a[0].localeCompare(b[0]))[0]?.[0];
  if (!best) return [];
  for (const net of nets) {
    if (netPowerKind(project, lookup, net) !== 'rail') continue;
    const there = net.nodes.find((node) => node.partId === best), mine = net.nodes.find((node) => node.partId === partId);
    const end = there && ends.get(`${there.partId}.${there.pinId}`);
    if (end && mine) return [{ pin: pins.indexOf(mine.pinId), at: end, side: end.side, supply: true }];
  }
  return [];
}

/**
 * Where a symbol goes when it is given no place (brief 193): by what it connects to on its page. A two-terminal part between two
 * signals lies between their pins, turned to lie along them, each of its pins toward its own; one that hangs on one signal (a
 * pull-up, a filter capacitor) stands out from that pin, its connected end toward it; any other part goes by the middle of the pins
 * it joins. Supplies and ground do not pull: they are labels, drawn wherever the part is. Then the nearest free place on the grid
 * where it covers no symbol and none of its pins touches anything. `by` names the part it belongs by — the chip a decoupling
 * capacitor serves —: only that part's pins pull it, and it stands by that part when it shares no net with it. Null when it joins
 * nothing on its page.
 */
export function placeByConnections(project: Project, lookup: ModuleLookup, partId: string, by?: string): NearPlace | null {
  const part = project.parts.find((item) => item.id === partId), def = part && lookup(part.moduleId);
  const page = part && schematicSheetOfPart(project, partId);
  if (!part || !def?.pins?.length || !page) return null;
  // The page as it stands without this part: where every other pin is.
  const others: Project = { ...project, parts: project.parts.filter((item) => item.id !== partId) };
  const symbols = sheetSymbols(projectForSchematicScope(others, lookup, { kind: 'board', boardId: page.boardId, sheetId: page.sheetId }), lookup, true, null);
  const owner = by ? symbols.find((sym) => sym.part.id === by) : undefined;
  if (by && !owner) throw new Error(`${partId} is to stand by ${by}, which is not on its page.`);
  const ends = new Map((owner ? [owner] : symbols).flatMap((sym) => sym.layout.pins.map((pin): [string, Point & { side: string }] => [`${sym.part.id}.${pin.pin.id}`, { x: sym.x + pin.x, y: sym.y + pin.y, side: pin.side }])));
  // For each pin of the part, the pins of other symbols it is wired to by a signal.
  const anchors = def.pins.map((pin) => project.nets
    .filter((net) => net.nodes.some((node) => node.partId === partId && node.pinId === pin.id) && !netPowerKind(project, lookup, net))
    .flatMap((net) => net.nodes.filter((node) => node.partId !== partId).flatMap((node) => ends.get(`${node.partId}.${node.pinId}`) ?? [])));
  let pulled: Pulled[] = anchors.flatMap((list, i) => (list.length ? [{ pin: i, at: mean(list), side: list[0].side }] : []));
  if (!pulled.length) pulled = bySupply(project, lookup, partId, def.pins.map((pin) => pin.id), ends);
  // Belonging by a part it shares no net with: beside that part's box.
  if (!pulled.length && owner) pulled = [{ pin: 0, at: { x: owner.x + owner.layout.body.x1 + OUT, y: owner.y + (owner.layout.body.y0 + owner.layout.body.y1) / 2 }, side: 'none' }];
  if (!pulled.length) return null;
  let centre: Point, rotation: SymbolTurn | undefined;
  if (def.pins.length === 2 && canTurn(def) && pulled.length === 2) {
    // Between the two: lying along the way from one to the other, pin 1 toward its own (upright pin 1 is on top; 90 puts it right).
    const [a, b] = pulled[0].pin === 0 ? [pulled[0].at, pulled[1].at] : [pulled[1].at, pulled[0].at];
    centre = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    rotation = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y) ? (a.x > b.x ? 90 : 270) : (a.y < b.y ? 0 : 180);
  } else if (def.pins.length === 2 && canTurn(def) && pulled[0].supply) {
    // By a chip's rail pin, as decoupling is drawn: upright, its rail on top and ground below — out past the chip's own label there.
    const [{ pin, at, side }] = pulled, far = OUT + 2 * SCH.grid;
    centre = side === 'left' ? { x: at.x - far, y: at.y } : side === 'right' ? { x: at.x + far, y: at.y } : side === 'top' ? { x: at.x, y: at.y - far } : { x: at.x, y: at.y + far };
    rotation = pin === 0 ? 0 : 180;
  } else if (def.pins.length === 2 && canTurn(def) && pulled[0].side !== 'none') {
    // Hanging on one pin: out from that pin's side, its connected end toward it.
    const [{ pin, at, side }] = pulled, first = pin === 0;
    const out = side === 'left' ? { x: -OUT, y: 0 } : side === 'right' ? { x: OUT, y: 0 } : side === 'top' ? { x: 0, y: -OUT } : { x: 0, y: OUT };
    centre = { x: at.x + out.x, y: at.y + out.y };
    // Its connected end faces back the way it came out.
    rotation = side === 'left' ? (first ? 90 : 270) : side === 'right' ? (first ? 270 : 90) : side === 'top' ? (first ? 180 : 0) : (first ? 0 : 180);
  } else {
    centre = mean(pulled.map((item) => item.at));
  }
  const placed: PartInstance = { ...part, schematic: { ...(part.schematic ?? { x: 0, y: 0 }), ...(rotation ? { rotation } : { rotation: undefined }) } };
  const sheet = projectForSchematicSheet(others, page.boardId, page.sheetId);
  // A free place is one where it covers no symbol, none of its pins touches anything, and it lies on no label of the page.
  const labels = sheetNets(others, lookup, symbols, schematicSheetById(project, page.boardId, page.sheetId).buses).flatMap((net) => net.labelEnds.map((end) => labelBox(net, end)));
  const { bounds } = symbolLayout(def, undefined, false, rotation, false), touches = touchesNothing(sheet, lookup, placed, def);
  const clear = (p: Point) => touches(p) && !labels.some((box) => overlaps(box, { x0: p.x + bounds.x0, y0: p.y + bounds.y0, x1: p.x + bounds.x1, y1: p.y + bounds.y1 }));
  const at = schematicSlotNear(sheet, lookup, def, symbolOriginAt(def, centre), clear);
  return at ? { ...at, ...(rotation ? { rotation } : {}) } : null;
}
