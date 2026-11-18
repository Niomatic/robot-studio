import { frameAround, normalizeFrame, normalizeTitleBlock, PAPER_NAMES, type Paper, type SchematicTitleBlock } from '../schematicFrame';
import { noteBox } from '../schematicNotes';
import { MAX_SHAPES, SHAPE_KINDS, shapeBox, shapePoint, type ShapeKind, type SheetShape } from '../schematicShapes';
import { netPowerKind, sheetExtent, sheetSymbols } from '../schematicDrawing';
import { BUS_MEMBER_NAME, busLine, busName, MAX_BUS_NETS, MAX_BUSES, type SchematicBus } from '../schematicBuses';
import { editableBoardSheets, projectForSchematicSheet, schematicSheetById } from '../schematicSheets';
import type { ModuleLookup, Project, SchematicSheet, Vec2 } from '../types';
import { nextSeqId } from './shared';

/** What is drawn on a board's page beside the circuit (brief 166, S2): its frame, the title block, lines, arrows, rectangles. */
export type SchematicPageCommand =
  /**
   * The page's frame: a paper, upright or not, at (x, y) — without x and y it is placed round what the page draws, and
   * without a paper the smallest that holds it is taken; null takes the frame away. `titleBlock` says what every page's
   * title block says besides the robot, its board and its page; null clears it.
   */
  | { type: 'schematic.frame.set'; boardId: string; sheetId: string; frame?: { paper?: Paper; portrait?: boolean; x?: number; y?: number } | null; titleBlock?: SchematicTitleBlock | null }
  /** Draws a line, an arrow or a rectangle (no id), or changes one. */
  | { type: 'schematic.shape.set'; boardId: string; sheetId: string; id?: string; kind?: ShapeKind; from?: Vec2; to?: Vec2; dashed?: boolean }
  | { type: 'schematic.shape.remove'; boardId: string; sheetId: string; ids: string[] }
  /**
   * Draws a bus (no id) or changes one (brief 166, S3b): its name, its members (net ids or names; each a net with a pin on
   * this page, in one bus of a page at most, not a supply) and its line (corners, each segment horizontal or vertical).
   */
  | { type: 'schematic.bus.set'; boardId: string; sheetId: string; id?: string; name?: string; nets?: string[]; points?: Vec2[] }
  | { type: 'schematic.bus.remove'; boardId: string; sheetId: string; ids: string[] };

function pageOf(project: Project, boardId: string, sheetId: string): SchematicSheet {
  const sheet = schematicSheetById(project, boardId, sheetId);
  return editableBoardSheets(project, boardId).sheets.find((item) => item.id === sheet.id)!;
}

/** What a page draws: its symbols with their pins and writing, its notes and its shapes — what a frame is placed round. */
function contentOf(project: Project, lookup: ModuleLookup, boardId: string, page: SchematicSheet) {
  const boxes = [sheetExtent(sheetSymbols(projectForSchematicSheet(project, boardId, page.id), lookup, true, null)), ...(page.notes ?? []).map(noteBox), ...(page.shapes ?? []).map(shapeBox)]
    .filter((box): box is NonNullable<typeof box> => !!box);
  return boxes.length ? { x0: Math.min(...boxes.map((b) => b.x0)), y0: Math.min(...boxes.map((b) => b.y0)), x1: Math.max(...boxes.map((b) => b.x1)), y1: Math.max(...boxes.map((b) => b.y1)) } : null;
}

function setFrame(p: Project, cmd: Extract<SchematicPageCommand, { type: 'schematic.frame.set' }>, lookup: ModuleLookup): Record<string, unknown> {
  const page = pageOf(p, cmd.boardId, cmd.sheetId);
  if (cmd.titleBlock !== undefined) {
    const block = cmd.titleBlock === null ? undefined : normalizeTitleBlock(cmd.titleBlock);
    if (block) p.titleBlock = block; else delete p.titleBlock;
  }
  if (cmd.frame === null) delete page.frame;
  else if (cmd.frame !== undefined) {
    const asked = cmd.frame;
    if (asked.paper !== undefined && !PAPER_NAMES.includes(asked.paper)) throw new Error(`A frame's paper is one of ${PAPER_NAMES.join(', ')}.`);
    if (asked.portrait !== undefined && typeof asked.portrait !== 'boolean') throw new Error('portrait is true (upright paper) or false.');
    if ((asked.x === undefined) !== (asked.y === undefined)) throw new Error('Give both x and y of the frame, or neither to place it round the page.');
    const portrait = asked.portrait ?? !!page.frame?.portrait;
    const placed = asked.x !== undefined
      ? { paper: asked.paper ?? page.frame?.paper ?? 'A3', ...(portrait ? { portrait: true as const } : {}), x: asked.x, y: asked.y! }
      : frameAround(contentOf(p, lookup, cmd.boardId, page), asked.paper, portrait);
    page.frame = normalizeFrame(placed, `${cmd.boardId}/${page.id}`)!;
  }
  return { boardId: cmd.boardId, sheetId: page.id, frame: page.frame ?? null, titleBlock: p.titleBlock ?? null };
}

function setShape(p: Project, cmd: Extract<SchematicPageCommand, { type: 'schematic.shape.set' }>): Record<string, unknown> {
  const page = pageOf(p, cmd.boardId, cmd.sheetId), shapes = page.shapes ?? [];
  if (cmd.kind !== undefined && !SHAPE_KINDS.includes(cmd.kind)) throw new Error(`A shape is one of ${SHAPE_KINDS.join(', ')}.`);
  if (cmd.dashed !== undefined && typeof cmd.dashed !== 'boolean') throw new Error('dashed is true or false.');
  let shape: SheetShape;
  if (cmd.id === undefined) {
    if (!cmd.kind || !cmd.from || !cmd.to) throw new Error('A new shape needs its kind, from and to.');
    if (shapes.length >= MAX_SHAPES) throw new Error(`A page holds at most ${MAX_SHAPES} shapes.`);
    shape = { id: nextSeqId(shapes, 'G'), kind: cmd.kind, from: shapePoint(cmd.from, 'from'), to: shapePoint(cmd.to, 'to'), ...(cmd.dashed ? { dashed: true as const } : {}) };
    page.shapes = [...shapes, shape];
  } else {
    const found = shapes.find((item) => item.id === cmd.id);
    if (!found) throw new Error(`There is no shape ${cmd.id} on ${cmd.boardId}/${page.id}. Shapes: ${shapes.map((item) => item.id).join(', ') || 'none'}.`);
    shape = { ...found, ...(cmd.kind ? { kind: cmd.kind } : {}), ...(cmd.from ? { from: shapePoint(cmd.from, 'from') } : {}), ...(cmd.to ? { to: shapePoint(cmd.to, 'to') } : {}) };
    if (cmd.dashed === true) shape.dashed = true; else if (cmd.dashed === false) delete shape.dashed;
    page.shapes = shapes.map((item) => (item.id === shape.id ? shape : item));
  }
  if (shape.from[0] === shape.to[0] && shape.from[1] === shape.to[1]) throw new Error('A shape needs two different points.');
  return { id: shape.id, boardId: cmd.boardId, sheetId: page.id, shape };
}

function removeShapes(p: Project, cmd: Extract<SchematicPageCommand, { type: 'schematic.shape.remove' }>): Record<string, unknown> {
  const page = pageOf(p, cmd.boardId, cmd.sheetId), shapes = page.shapes ?? [];
  if (!Array.isArray(cmd.ids) || !cmd.ids.length) throw new Error('Name the shapes to remove.');
  for (const id of cmd.ids) if (!shapes.some((shape) => shape.id === id)) throw new Error(`There is no shape ${id} on ${cmd.boardId}/${page.id}.`);
  const kept = shapes.filter((shape) => !cmd.ids.includes(shape.id));
  if (kept.length) page.shapes = kept; else delete page.shapes;
  return { removed: cmd.ids, boardId: cmd.boardId, sheetId: page.id };
}

function setBus(p: Project, cmd: Extract<SchematicPageCommand, { type: 'schematic.bus.set' }>, lookup: ModuleLookup): Record<string, unknown> {
  const page = pageOf(p, cmd.boardId, cmd.sheetId), buses = page.buses ?? [];
  const found = cmd.id === undefined ? undefined : buses.find((bus) => bus.id === cmd.id);
  if (cmd.id !== undefined && !found) throw new Error(`There is no bus ${cmd.id} on ${cmd.boardId}/${page.id}. Buses: ${buses.map((bus) => bus.id).join(', ') || 'none'}.`);
  if (!found && (cmd.name === undefined || cmd.nets === undefined || cmd.points === undefined)) throw new Error('A new bus needs its name, its nets and its line (points).');
  if (!found && buses.length >= MAX_BUSES) throw new Error(`A page holds at most ${MAX_BUSES} buses.`);
  // Its members: nets with a pin on this page, named so KiCad can list them in the bus, no supply, in no other bus of the page.
  let nets = found?.nets ?? [];
  if (cmd.nets !== undefined) {
    if (!Array.isArray(cmd.nets) || !cmd.nets.length || cmd.nets.length > MAX_BUS_NETS) throw new Error(`A bus carries 1 to ${MAX_BUS_NETS} nets.`);
    const local = projectForSchematicSheet(p, cmd.boardId, page.id), onPage = new Set(local.parts.map((part) => part.id));
    nets = cmd.nets.map((asked) => {
      const net = p.nets.find((item) => item.id === asked) ?? p.nets.find((item) => item.name === asked);
      if (!net) throw new Error(`There is no net ${asked}.`);
      if (!net.nodes.some((node) => onPage.has(node.partId))) throw new Error(`${net.name} has no pin on ${cmd.boardId}/${page.id}: a bus draws the nets of its page.`);
      if (netPowerKind(p, lookup, net)) throw new Error(`${net.name} is a supply: it is drawn with its power symbol, never on a bus.`);
      if (!BUS_MEMBER_NAME.test(net.name)) throw new Error(`${net.name} cannot be named inside a bus (no space, brace or bracket): rename the net first.`);
      const other = buses.find((bus) => bus.id !== found?.id && bus.nets.includes(net.id));
      if (other) throw new Error(`${net.name} is already on bus ${other.name}: a net is on one bus of a page.`);
      return net.id;
    });
    if (new Set(nets).size !== nets.length) throw new Error('A net is named twice for the bus.');
  }
  const bus: SchematicBus = { id: found?.id ?? nextSeqId(buses, 'B'), name: cmd.name !== undefined ? busName(cmd.name) : found!.name, nets, points: cmd.points !== undefined ? busLine(cmd.points) : found!.points };
  page.buses = found ? buses.map((item) => (item.id === bus.id ? bus : item)) : [...buses, bus];
  return { id: bus.id, boardId: cmd.boardId, sheetId: page.id, bus, members: nets.map((id) => p.nets.find((net) => net.id === id)!.name) };
}

function removeBuses(p: Project, cmd: Extract<SchematicPageCommand, { type: 'schematic.bus.remove' }>): Record<string, unknown> {
  const page = pageOf(p, cmd.boardId, cmd.sheetId), buses = page.buses ?? [];
  if (!Array.isArray(cmd.ids) || !cmd.ids.length) throw new Error('Name the buses to remove.');
  for (const id of cmd.ids) if (!buses.some((bus) => bus.id === id)) throw new Error(`There is no bus ${id} on ${cmd.boardId}/${page.id}.`);
  const kept = buses.filter((bus) => !cmd.ids.includes(bus.id));
  if (kept.length) page.buses = kept; else delete page.buses;
  return { removed: cmd.ids, boardId: cmd.boardId, sheetId: page.id };
}

export function applySchematicPageCommand(p: Project, cmd: SchematicPageCommand, lookup: ModuleLookup): Record<string, unknown> {
  switch (cmd.type) {
    case 'schematic.frame.set': return setFrame(p, cmd, lookup);
    case 'schematic.shape.set': return setShape(p, cmd);
    case 'schematic.shape.remove': return removeShapes(p, cmd);
    case 'schematic.bus.set': return setBus(p, cmd, lookup);
    case 'schematic.bus.remove': return removeBuses(p, cmd);
  }
}
