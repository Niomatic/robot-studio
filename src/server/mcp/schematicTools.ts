import { z } from 'zod';
import { boardById } from '@core/boards';
import type { Command } from '@core/commands';
import { SCH } from '@core/schematic';
import { pinKey, sheetNets, sheetSymbols } from '@core/schematicDrawing';
import { projectForSchematicScope } from '@core/schematicScope';
import { boardSheets, partsForSchematicSheet, schematicSheetById, schematicSheetOfPart } from '@core/schematicSheets';
import { MAX_SCHEMATIC_BENDS, MAX_SCHEMATIC_WIRES } from '@core/schematicWires';
import type { ModuleLookup, Project } from '@core/types';
import type { McpContext, ToolRegistrar } from '../mcp';
import { pinRef } from './refs';

const xy = (p: { x: number; y: number }): [number, number] => [p.x, p.y];

/** The page as the window draws it: where every symbol and pin is, and how each net is drawn — what an agent needs to draw wires itself. */
function drawingOf(project: Project, lookup: ModuleLookup, boardId: string, sheetId: string) {
  const symbols = sheetSymbols(projectForSchematicScope(project, lookup, { kind: 'board', boardId, sheetId }), lookup, true, null);
  const nets = sheetNets(project, lookup, symbols);
  const netOf = new Map(project.nets.flatMap((net) => net.nodes.map((node): [string, string] => [pinKey(node), net.name])));
  return {
    grid: SCH.grid,
    symbols: symbols.map(({ part, layout, x, y, picture, title, detail, code }) => ({
      part: part.id, at: [x, y], box: [x + layout.body.x0, y + layout.body.y0, x + layout.body.x1, y + layout.body.y1], picture: !!picture, ...(title ? { title, ...(detail ? { detail } : {}) } : {}), ...(code ? { code: { opens: code.path, files: code.files } } : {}),
      pins: layout.pins.map((pin) => ({ pin: `${part.id}.${pin.pin.id}`, at: [x + pin.x, y + pin.y], side: pin.side, ...(netOf.has(`${part.id}.${pin.pin.id}`) ? { net: netOf.get(`${part.id}.${pin.pin.id}`) } : {}) })),
    })),
    nets: nets.map((view) => ({
      netId: view.net.id, net: view.net.name, drawnAs: view.labelled ? 'labels' : 'wires', byHand: view.drawn,
      ...(view.links.length ? { wires: view.links.map((link) => ({ from: pinKey(link.from.ref), to: pinKey(link.to.ref), points: link.points.map(xy) })) } : {}),
      ...(view.labelEnds.length ? { labels: view.labelEnds.map((end) => pinKey(end.ref)) } : {}),
      ...(view.junctions.length ? { junctions: view.junctions.map(xy) } : {}),
      ...(view.hops.length ? { hops: view.hops.map(xy) } : {}),
    })),
  };
}

const wireSchema = z.object({
  from: z.string().describe('"PART.PIN" where the run starts'),
  to: z.string().describe('"PART.PIN" where it ends'),
  via: z.array(z.tuple([z.number(), z.number()])).max(MAX_SCHEMATIC_BENDS).optional().describe('Bend points [x, y] in sheet units, in order'),
}).strict();

/** Several drawings of one physical PCB, sharing the original parts and global nets. */
export function registerSchematicTools(tool: ToolRegistrar, ctx: McpContext, run: (command: Command) => Record<string, unknown>): void {
  const { store } = ctx;
  tool('list_schematic_sheets', { description: 'List the named schematic sheets of one control board, with editedAt: when what the sheet shows last changed (absent when no edit was recorded). Omit boardId for the primary board. A sheet is a drawing page, not another PCB or editable internals of a bought module.', input: { boardId: z.string().optional() } }, ({ boardId }) => {
    const board = boardById(store.project, boardId);
    return { boardId: board.id, sheets: boardSheets(store.project, board.id).map((sheet, index) => ({ ...sheet, primary: index === 0, parts: partsForSchematicSheet(store.project, board.id, sheet.id).map((part) => part.id) })) };
  });
  tool('get_schematic_sheet', { description: 'Read one drawing page with its real parts and global net references, including the physical board and drawing page of remote endpoints. Omitting sheetId reads the first sheet. The PCB is shared by all sheets of its board. "drawing" is the page as the window draws it, in sheet units (grid 20, +y down): every symbol with its box and each pin\'s anchor and side (a unit with a picture with its title; a programmed unit with "code", the file its link on the sheet opens — set_ui_state code opens it for the person); every net drawn as wires (each run pin to pin with its points, hand-drawn or routed), junction dots, hops where it crosses another net, or as labels. Use it to draw wires with draw_schematic_wires.', input: { boardId: z.string(), sheetId: z.string().optional() } }, ({ boardId, sheetId }) => {
    const project = store.project;
    const sheet = schematicSheetById(project, boardId, sheetId);
    const parts = partsForSchematicSheet(project, boardId, sheet.id);
    const ids = new Set(parts.map((part) => part.id));
    return { boardId, sheet, parts: parts.map((part) => ({ ...part, module: store.lookup(part.moduleId) })), nets: project.nets.filter((net) => net.nodes.some((node) => ids.has(node.partId))).map((net) => ({ ...net, endpoints: net.nodes.map((node) => ({ ...node, location: schematicSheetOfPart(project, node.partId) })) })), drawing: drawingOf(project, store.lookup, boardId, sheet.id) };
  });
  tool('draw_schematic_wires', {
    description: `Draw one net's wires on its schematic sheet by hand, as a person drags them in the window: runs from a pin to a pin of that net, through bend points (sheet units; the grid is ${SCH.grid}, +y down; read pin anchors from get_schematic_sheet's drawing). Two points that share no axis are joined with a corner, so a run stays orthogonal and follows a symbol that is moved later. Runs that leave pins of the net apart are completed automatically. This draws, never connects: both ends must already be pins of the net (connect_pins first). Supply/ground nets and nets with pins on other sheets are drawn as labels; wires given for them are kept but not shown. wires: null returns the net to automatic routing; tidy_schematic does too for the nets of the symbols it moves. One undo step. Draw wires so a reader can follow them: short, few bends, no runs through symbols, crossings at right angles (they are drawn with a hop).`,
    write: true,
    input: { net: z.string().describe('Net name or id'), wires: z.array(wireSchema).max(MAX_SCHEMATIC_WIRES).nullable() },
  }, ({ net, wires }) => run({ type: 'schematic.wires.set', net, wires: wires?.map((wire) => ({ from: pinRef(wire.from), to: pinRef(wire.to), via: wire.via ?? [] })) ?? null }));
  tool('create_schematic_sheet', { description: 'Add a named drawing sheet to an existing control board. It owns drawing membership only; the physical PCB, copper, nets and 3D assembly stay shared.', write: true, input: { boardId: z.string(), name: z.string().min(1).max(120), description: z.string().optional() } }, (args) => run({ type: 'schematic.sheet.create', ...args }));
  tool('update_schematic_sheet', { description: 'Rename a schematic sheet or edit its description while keeping its stable ID and electrical connections.', write: true, input: { boardId: z.string(), sheetId: z.string(), name: z.string().optional(), description: z.string().optional() } }, ({ boardId, sheetId, ...patch }) => run({ type: 'schematic.sheet.update', boardId, id: sheetId, patch }));
  tool('remove_schematic_sheet', { description: 'Remove an additional drawing sheet and return its parts to the first sheet. It keeps their positions, PCB copper, nets and 3D geometry. The first sheet cannot be removed. One undo restores the change.', write: true, input: { boardId: z.string(), sheetId: z.string() } }, ({ boardId, sheetId }) => run({ type: 'schematic.sheet.remove', boardId, id: sheetId }));
  tool('assign_to_schematic_sheet', { description: 'Move parts between drawing sheets of their existing physical board in one undo step. This never changes PCB placement or copper. For a physical board move, use assign_to_board with schematicSheetId.', write: true, input: { boardId: z.string(), sheetId: z.string(), partIds: z.array(z.string()).min(1) } }, (args) => run({ type: 'schematic.sheet.assign', ...args }));
}
