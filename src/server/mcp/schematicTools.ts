import { z } from 'zod';
import { boardById, boardLayout } from '@core/boards';
import { netDirectives } from '@core/schematicDirectives';
import type { Command } from '@core/commands';
import { SCH } from '@core/schematic';
import { sheetFindings } from '@core/schematicConnect';
import { suggestedUnits } from '@core/schematicUnits';
import { pinKey, sheetNets, sheetSymbols } from '@core/schematicDrawing';
import { projectForSchematicScope } from '@core/schematicScope';
import { boardSheets, partsForSchematicSheet, schematicSheetById, schematicSheetOfPart } from '@core/schematicSheets';
import { MAX_SCHEMATIC_BENDS, MAX_SCHEMATIC_WIRES } from '@core/schematicWires';
import { MAX_NOTE_TEXT } from '@core/schematicNotes';
import { PAPER_NAMES, type Paper } from '@core/schematicFrame';
import { SHAPE_KINDS } from '@core/schematicShapes';
import { PCB_ALIGNS } from '@core/pcbAlign';
import type { ModuleLookup, Project } from '@core/types';
import type { McpContext, ToolRegistrar } from '../mcp';
import { pinRef } from './refs';

const xy = (p: { x: number; y: number }): [number, number] => [p.x, p.y];

/** The page as the window draws it: where every symbol and pin is, and how each net is drawn — what an agent needs to draw wires itself. */
function drawingOf(project: Project, lookup: ModuleLookup, boardId: string, sheetId: string) {
  const symbols = sheetSymbols(projectForSchematicScope(project, lookup, { kind: 'board', boardId, sheetId }), lookup, true, null);
  const page = schematicSheetById(project, boardId, sheetId);
  const nets = sheetNets(project, lookup, symbols, page.buses);
  const netOf = new Map(project.nets.flatMap((net) => net.nodes.map((node): [string, string] => [pinKey(node), net.name])));
  return {
    grid: SCH.grid,
    symbols: symbols.map(({ part, layout, x, y, picture, title, detail, code }) => ({
      part: part.id, at: [x, y], box: [x + layout.body.x0, y + layout.body.y0, x + layout.body.x1, y + layout.body.y1], picture: !!picture,
      // A part drawn as its sub-components (brief 166, S3g): each one's number, name, box and pins; the bundle around them.
      ...(layout.units ? { units: layout.units.map((unit) => ({ unit: unit.index, name: unit.name, at: [x + unit.dx, y + unit.dy], box: [x + unit.dx + unit.layout.body.x0, y + unit.dy + unit.layout.body.y0, x + unit.dx + unit.layout.body.x1, y + unit.dy + unit.layout.body.y1], pins: unit.layout.pins.map((pin) => `${part.id}.${pin.pin.id}`) })), bundle: [x + layout.bundle!.x0, y + layout.bundle!.y0, x + layout.bundle!.x1, y + layout.bundle!.y1] } : {}), ...(title ? { title, ...(detail ? { detail } : {}) } : {}), ...(code ? { code: { opens: code.path, files: code.files } } : {}),
      ...(part.schematic?.rotation ? { rotation: part.schematic.rotation } : {}), ...(layout.mirrored ? { mirror: true } : {}), ...(part.schematic?.noConnect?.length ? { noConnect: part.schematic.noConnect.map((pin) => `${part.id}.${pin}`) } : {}),
      pins: layout.pins.map((pin) => ({ pin: `${part.id}.${pin.pin.id}`, at: [x + pin.x, y + pin.y], side: pin.side, ...(netOf.has(`${part.id}.${pin.pin.id}`) ? { net: netOf.get(`${part.id}.${pin.pin.id}`) } : {}) })),
    })),
    nets: nets.map((view) => ({
      netId: view.net.id, net: view.net.name, drawnAs: view.bus ? 'bus' : view.labelled ? 'labels' : 'wires', ...(view.byChoice ? { labelsByChoice: true } : {}), byHand: view.drawn,
      ...(view.links.length ? { wires: view.links.map((link) => ({ from: pinKey(link.from.ref), to: pinKey(link.to.ref), points: link.points.map(xy) })) } : {}),
      ...(view.labelEnds.length ? { labels: view.labelEnds.map((end) => pinKey(end.ref)) } : {}),
      ...(view.junctions.length ? { junctions: view.junctions.map(xy) } : {}),
      ...(view.hops.length ? { hops: view.hops.map(xy) } : {}),
      ...(view.bus ? { bus: view.bus.id, entries: view.bus.entries.map((entry) => ({ wireEnd: xy(entry.at), onBus: xy(entry.on) })), busWires: view.segments.map(([a, b]) => [xy(a), xy(b)]) } : {}),
    })),
    buses: (page.buses ?? []).map((bus) => ({ id: bus.id, name: bus.name, nets: bus.nets.map((id) => project.nets.find((net) => net.id === id)?.name ?? id), points: bus.points })),
    // What the page shows that it is not: a pin resting on a wire or a pin it is not connected to, a flagged pin on a net.
    findings: sheetFindings(symbols, nets).map((finding) => ({ code: finding.code, pin: pinKey(finding.pin), at: [finding.x, finding.y], message: finding.message })),
  };
}

const wireSchema = z.object({
  from: z.string().describe('"PART.PIN" where the run starts'),
  to: z.string().describe('"PART.PIN" where it ends'),
  via: z.array(z.tuple([z.number(), z.number()])).max(MAX_SCHEMATIC_BENDS).optional().describe('Bend points [x, y] in sheet units, in order'),
  diagonal: z.boolean().optional().describe('45° corners: between two points that share no axis the run goes straight, then slants at 45° (the last leg, into its pin, slants first). Square corners when absent.'),
}).strict();

/** Several drawings of one physical PCB, sharing the original parts and global nets. */
export function registerSchematicTools(tool: ToolRegistrar, ctx: McpContext, run: (command: Command) => Record<string, unknown>): void {
  const { store } = ctx;
  tool('list_schematic_sheets', { description: 'List the named schematic sheets of one control board, with editedAt: when what the sheet shows last changed (absent when no edit was recorded). Omit boardId for the primary board. A sheet is a drawing page, not another PCB or editable internals of a bought module.', input: { boardId: z.string().optional() } }, ({ boardId }) => {
    const board = boardById(store.project, boardId);
    return { boardId: board.id, sheets: boardSheets(store.project, board.id).map((sheet, index) => ({ ...sheet, primary: index === 0, parts: partsForSchematicSheet(store.project, board.id, sheet.id).map((part) => part.id) })) };
  });
  tool('get_schematic_sheet', { description: 'Read one drawing page with its real parts and global net references, including the physical board and drawing page of remote endpoints. A net with directives says them: its differential pair (its name, its half p or n, the other half) and its length target in mm — set them with set_pcb_configuration routing (pairs, lengthTargets, pairTargets), as the window does from a wire\'s right-click. Omitting sheetId reads the first sheet. The PCB is shared by all sheets of its board. "drawing" is the page as the window draws it, in sheet units (grid 20, +y down): every symbol with its box and each pin\'s anchor and side (a unit with a picture with its title; a programmed unit with "code", the file its link on the sheet opens — set_ui_state code opens it for the person); every net drawn as wires (each run pin to pin with its points, hand-drawn or routed), junction dots, hops where it crosses another net, or as labels. Use it to draw wires with draw_schematic_wires. Omitting boardId reads the main board.', input: { boardId: z.string().optional(), sheetId: z.string().optional() } }, ({ boardId: asked, sheetId }) => {
    const project = store.project, boardId = boardById(project, asked).id;
    const sheet = schematicSheetById(project, boardId, sheetId);
    const parts = partsForSchematicSheet(project, boardId, sheet.id);
    const ids = new Set(parts.map((part) => part.id));
    const routing = boardLayout(project, boardId).routing;
    return { boardId, sheet, parts: parts.map((part) => ({ ...part, module: store.lookup(part.moduleId) })), nets: project.nets.filter((net) => net.nodes.some((node) => ids.has(node.partId))).map((net) => {
      // A net's directives (brief 166, S3): its differential pair and length, the board's routing rules the sheet writes on it.
      const directives = netDirectives(routing, net.id);
      return { ...net, endpoints: net.nodes.map((node) => ({ ...node, location: schematicSheetOfPart(project, node.partId) })), ...(directives ? { directives } : {}) };
    }), drawing: drawingOf(project, store.lookup, boardId, sheet.id) };
  });
  tool('draw_schematic_wires', {
    description: `Draw one net's wires on its schematic sheet by hand, as a person drags them in the window: runs from a pin to a pin of that net, through bend points (sheet units; the grid is ${SCH.grid}, +y down; read pin anchors from get_schematic_sheet's drawing). Two points that share no axis are joined with a corner, so a run stays orthogonal and follows a symbol that is moved later. Runs that leave pins of the net apart are completed automatically. This draws, never connects: both ends must already be pins of the net (connect_pins first). Supply/ground nets and nets with pins on other sheets are drawn as labels; wires given for them are kept but not shown. wires: null returns the net to automatic routing; tidy_schematic does too for the nets of the symbols it moves. One undo step. Draw wires so a reader can follow them: short, few bends, no runs through symbols, crossings at right angles (they are drawn with a hop).`,
    write: true,
    input: { net: z.string().describe('Net name or id'), wires: z.array(wireSchema).max(MAX_SCHEMATIC_WIRES).nullable() },
  }, ({ net, wires }) => run({ type: 'schematic.wires.set', net, wires: wires?.map((wire) => ({ from: pinRef(wire.from), to: pinRef(wire.to), via: wire.via ?? [], ...(wire.diagonal ? { diagonal: true as const } : {}) })) ?? null }));
  tool('draw_schematic_net_as_labels', {
    description: 'Draw one net with a label (its name) at each of its pins instead of wires — as a person chooses "Draw as labels" in the window — or as wires again (labels: false). Use it for a long run that would cross the page, or a bus of signals a reader follows by name; wires drawn by hand are kept for when it is wires again. Supplies, grounds and nets with pins on other pages are always labels. Drawing only: what is connected does not change. One undo step.',
    write: true,
    input: { net: z.string().describe('Net name or id'), labels: z.boolean() },
  }, ({ net, labels }) => run({ type: 'schematic.labels', net, labels }));
  tool('move_schematic_symbols', {
    description: `Move several symbols of a sheet together by dx, dy (sheet units, grid ${SCH.grid}, +y down), as a person drags a selection: they keep where they stand to each other, wires drawn by hand between two of them move along, a run that leaves the group turns a corner at its pin. Nothing is connected by it. One undo step. Use update_part for one symbol.`,
    write: true,
    input: { partIds: z.array(z.string()).min(1), dx: z.number(), dy: z.number() },
  }, ({ partIds, dx, dy }) => run({ type: 'schematic.shift', ids: partIds, dx, dy }));
  tool('copy_schematic_parts', {
    description: 'Copy symbols of the schematic as a piece of circuit, as Ctrl+C / Ctrl+V do in the window: the copies get new designators and stand to each other as the originals; the connections among the copied parts are copied as new nets (a named net as NAME_2) with their hand-drawn wires; a pin on a supply or ground stays on that supply; a connection to a part that was not copied is left out. The parts are copied in 3D too, beside the originals. boardId (+ sheetId) puts the copies on that page, else each stays on the page of its original; at places the top-left symbol, else they go beside the originals where they cover and touch nothing. One undo step.',
    write: true,
    input: { partIds: z.array(z.string()).min(1).max(200), boardId: z.string().optional(), sheetId: z.string().optional(), at: z.object({ x: z.number(), y: z.number() }).optional() },
  }, ({ partIds, ...rest }) => run({ type: 'schematic.copy', ids: partIds, ...rest }));
  tool('repeat_schematic_parts', {
    description: 'Repeat symbols of the schematic as channels, as Altium\'s multi-channel design and the window\'s Repeat as channels… do: count more copies, each step (sheet units) on from the one before — across by default, the selection\'s width and a gap apart; step { dx: 0, dy: 400 } lays them down. Every copy has its own nets (a named net NAME_2, NAME_3 …) with their hand-drawn wires; supplies and ground are shared; a connection to a part that is not repeated is left out. Copies stand further on in 3D too. One undo step. Use it for the eighteen servo channels of a hexapod, the lanes of a driver, the sensors of an array.',
    write: true,
    input: { partIds: z.array(z.string()).min(1).max(200), count: z.number().int().min(1).max(31), step: z.object({ dx: z.number(), dy: z.number() }).optional() },
  }, ({ partIds, ...rest }) => run({ type: 'schematic.repeat', ids: partIds, ...rest }));
  tool('mark_no_connect', {
    description: 'Flag pins as left unconnected on purpose (a no-connect flag, as KiCad\'s and Altium\'s), or take the flags away (on: false). A flagged pin is drawn with an ×, the checks stop asking for a flagged supply or ground pin, and the KiCad export writes it as a no-connect, so its ERC accepts it. A connected pin cannot be flagged; connecting a flagged pin takes its flag away. One undo step.',
    write: true,
    input: { pins: z.array(z.string()).min(1).describe('"PART.PIN" each'), on: z.boolean().default(true) },
  }, ({ pins, on }) => run({ type: 'schematic.noConnect', pins: pins.map(pinRef), on: on !== false }));
  tool('align_schematic_symbols', {
    description: `Align or distribute symbols of one sheet by their boxes, as the window's Align menu does: left, right, top or bottom edges; centres in a column (centerX) or a row (centerY) — two symbols or more; distributeX / distributeY spaces three or more evenly by their centres, the outermost staying. Snapped to the grid (${SCH.grid}); wires drawn by hand between two symbols that move alike move with them. One Undo step. Pins that come to rest on a pin or a wire are not connected by it: get_schematic_sheet's findings say where.`,
    write: true,
    input: { partIds: z.array(z.string()).min(2), how: z.enum(PCB_ALIGNS) },
  }, ({ partIds, how }) => run({ type: 'schematic.align', ids: partIds, how }));
  tool('set_schematic_note', {
    description: `Write a note on a board's schematic page — what a block does, "place C1 close to U1", a test instruction — or change one (give its id). Drawing only: a note connects nothing. x, y are its top-left corner in sheet units (grid ${SCH.grid}, +y down); text may hold line breaks (at most ${MAX_NOTE_TEXT} characters); frame draws a box round it. get_schematic_sheet lists a page's notes (sheet.notes). Exported into the KiCad schematic as text. One Undo step.`,
    write: true,
    input: { boardId: z.string(), sheetId: z.string(), id: z.string().optional().describe('The note to change; omit to write a new one'), x: z.number().optional(), y: z.number().optional(), text: z.string().max(MAX_NOTE_TEXT).optional(), frame: z.boolean().optional() },
  }, (args) => run({ type: 'schematic.note.set', ...args }));
  tool('set_schematic_frame', {
    description: `Give a board's page a drawing frame with its title block, as a printed schematic has: a paper (${PAPER_NAMES.join(', ')}, landscape unless portrait), its border with zones (1, 2, 3 … across, A, B, C … down) and at its bottom right the block that says the robot, the board and the page, the page's number, its revision, its date and who drew it. Without x and y the frame is placed round what the page draws, and without a paper the smallest that holds it is taken; remove: true takes the frame away. company, revision and drawnBy are the title block's for every page (an empty string clears one). In the KiCad export every page's title block says the same. One Undo step.`,
    write: true,
    input: { boardId: z.string(), sheetId: z.string(), paper: z.enum(PAPER_NAMES as [string, ...string[]]).optional(), portrait: z.boolean().optional(), x: z.number().optional(), y: z.number().optional(), remove: z.boolean().optional(), company: z.string().max(80).optional(), revision: z.string().max(80).optional(), drawnBy: z.string().max(80).optional() },
  }, ({ boardId, sheetId, paper, portrait, x, y, remove, company, revision, drawnBy }) => {
    const said = company !== undefined || revision !== undefined || drawnBy !== undefined;
    const block = { ...store.project.titleBlock, ...(company !== undefined ? { company } : {}), ...(revision !== undefined ? { revision } : {}), ...(drawnBy !== undefined ? { drawnBy } : {}) };
    const framed = remove || paper !== undefined || portrait !== undefined || x !== undefined || y !== undefined;
    return run({ type: 'schematic.frame.set', boardId, sheetId, ...(framed ? { frame: remove ? null : { ...(paper ? { paper: paper as Paper } : {}), ...(portrait !== undefined ? { portrait } : {}), ...(x !== undefined ? { x } : {}), ...(y !== undefined ? { y } : {}) } } : {}), ...(said ? { titleBlock: block } : {}) });
  });
  tool('set_schematic_shape', {
    description: `Draw a line, an arrow or a rectangle on a board's page — round a block of the circuit, or pointing at what a note explains — or change one (give its id). Drawing only: it connects nothing. from and to are its two points in sheet units (grid ${SCH.grid}, +y down): a line's or an arrow's ends (the head at to), a rectangle's corners; dashed draws it dashed. get_schematic_sheet lists a page's shapes (sheet.shapes); exported into the KiCad schematic. One Undo step.`,
    write: true,
    input: { boardId: z.string(), sheetId: z.string(), id: z.string().optional(), kind: z.enum(SHAPE_KINDS).optional(), from: z.tuple([z.number(), z.number()]).optional(), to: z.tuple([z.number(), z.number()]).optional(), dashed: z.boolean().optional() },
  }, (args) => run({ type: 'schematic.shape.set', ...args }));
  tool('remove_schematic_shapes', {
    description: 'Remove lines, arrows or rectangles from a board\'s page by id. One Undo step.',
    write: true,
    input: { boardId: z.string(), sheetId: z.string(), ids: z.array(z.string()).min(1) },
  }, (args) => run({ type: 'schematic.shape.remove', ...args }));
  tool('set_schematic_symbol', {
    description: `How a module's box symbol is drawn in this project, as the window's symbol editor sets it (brief 166): every pin of the module once, each on the left, right, top or bottom of the box, each side read in the order given (left and right from the top down, top and bottom from the left). Pins on top and at the bottom stand a grid step apart with their names down the box — use them for supplies (top) and ground (bottom) as a datasheet draws them. Every symbol of that module follows; the module, its pins and its connections do not change. pins: null draws it the module's own way again. One Undo step. Standard parts (resistors, capacitors…) and devices keep their own symbols.`,
    write: true,
    input: { module: z.string().describe('Module id'), pins: z.array(z.object({ pin: z.string(), side: z.enum(['left', 'right', 'top', 'bottom']) })).nullable() },
  }, ({ module, pins }) => run({ type: 'schematic.symbol.set', moduleId: module, pins: pins?.map((item) => ({ id: item.pin, side: item.side })) ?? null }));
  tool('set_schematic_units', {
    description: `Draw a module's box symbol as sub-components, as Altium's parts and KiCad's units but kept together (brief 166): one part, one footprint, its pins in several boxes inside one dashed bundle with the part's name — for a chip of many pins (a microcontroller's ports, a memory's address and data, its supplies). units lists them in order, each with its name and its pins (pin ids); pins not listed go into the first. Or split: "power" puts the supplies in a box of their own, "prefix" groups the pins by the letters their names begin with (PA, PB …), supplies apart. units: [] draws it as one box; null as the module says (a KiCad multi-unit symbol brings its units). Every part of that module follows; nothing is connected or disconnected. One Undo step. get_schematic_sheet gives each part's sub-components; move_schematic_unit places one.`,
    write: true,
    input: {
      module: z.string().describe('Module id'),
      units: z.array(z.object({ name: z.string().min(1).max(40), pins: z.array(z.string()).max(512) }).strict()).max(32).nullable().optional(),
      split: z.enum(['power', 'prefix']).optional(),
    },
  }, ({ module, units, split }) => {
    const def = ctx.store.lookup(module);
    if (!def) throw new Error(`There is no module ${module}.`);
    if (split) {
      const suggested = suggestedUnits(def, split);
      if (!suggested) throw new Error(`${def.name} cannot be split so: it would make fewer than two sub-components.`);
      return run({ type: 'schematic.symbol.units', moduleId: module, units: suggested });
    }
    if (units === undefined) throw new Error('Give units, or a split.');
    return run({ type: 'schematic.symbol.units', moduleId: module, units: units && { names: units.map((unit) => unit.name), of: Object.fromEntries(units.flatMap((unit, i) => (i ? unit.pins.map((pin) => [pin, i + 1]) : []))) } });
  });
  tool('move_schematic_unit', {
    description: 'Place one sub-component of a part drawn in several boxes (set_schematic_units): the top-left of its box\'s origin to x, y (sheet units, the grid 20); the other boxes stay where they are, the bundle follows them. unit is its number (1 is the first: moving it moves the part) or its name. One Undo step.',
    write: true,
    input: { partId: z.string(), unit: z.union([z.number().int().min(1), z.string()]), x: z.number(), y: z.number() },
  }, ({ partId, unit, x, y }) => {
    const part = ctx.store.project.parts.find((item) => item.id === partId);
    const def = part && ctx.store.lookup(part.moduleId);
    const index = typeof unit === 'number' ? unit : (def?.units?.indexOf(unit) ?? -1) + 1;
    if (!index) throw new Error(`${partId} has no sub-component ${unit}${def?.units ? `: it has ${def.units.join(', ')}` : ''}.`);
    return run({ type: 'schematic.unit.move', id: partId, unit: index, x, y });
  });
  tool('set_schematic_bus', {
    description: `Draw a bus on a board's page, or change one (id), as KiCad's and Altium's buses (brief 166): several nets drawn as one thick line, each member reaching it from its pins through a 45° bus entry with its name there — the pins of a member are no longer wired to each other on that page, the bus carries them. name is what the bus is called (a letter first, then letters, digits, _ . + -); nets are its members by name or id, each with a pin on the page, not a supply, on one bus of a page at most, named without spaces or braces; points is its line through its corners (sheet units, grid ${SCH.grid}, +y down), each segment horizontal or vertical — draw it beside the pins it gathers, e.g. a vertical line right of a column of pins. Drawing only: nothing is connected or disconnected. The KiCad export writes the bus, its entries and a group bus label NAME{A B C}. One Undo step.`,
    write: true,
    input: { boardId: z.string(), sheetId: z.string(), id: z.string().optional(), name: z.string().optional(), nets: z.array(z.string()).min(1).max(64).optional(), points: z.array(z.tuple([z.number(), z.number()])).min(2).max(64).optional() },
  }, (args) => run({ type: 'schematic.bus.set', ...args }));
  tool('remove_schematic_buses', {
    description: 'Remove buses from a board\'s page by id: their members are drawn as wires (or labels) again. Nothing is disconnected. One Undo step.',
    write: true,
    input: { boardId: z.string(), sheetId: z.string(), ids: z.array(z.string()).min(1) },
  }, (args) => run({ type: 'schematic.bus.remove', ...args }));
  tool('move_schematic_sheet', {
    description: 'Put a board\'s page at another place in its order (to counted from 0: 1 is second). The first page stays first. One Undo step.',
    write: true,
    input: { boardId: z.string(), sheetId: z.string(), to: z.number().int().min(1) },
  }, ({ boardId, sheetId, to }) => run({ type: 'schematic.sheet.move', boardId, id: sheetId, to }));
  tool('remove_schematic_note', {
    description: 'Remove notes from a board\'s schematic page by id. One Undo step.',
    write: true,
    input: { boardId: z.string(), sheetId: z.string(), ids: z.array(z.string()).min(1) },
  }, (args) => run({ type: 'schematic.note.remove', ...args }));
  tool('create_schematic_sheet', { description: 'Add a named drawing sheet to an existing control board. It owns drawing membership only; the physical PCB, copper, nets and 3D assembly stay shared.', write: true, input: { boardId: z.string(), name: z.string().min(1).max(120), description: z.string().optional() } }, (args) => run({ type: 'schematic.sheet.create', ...args }));
  tool('update_schematic_sheet', { description: 'Rename a schematic sheet or edit its description while keeping its stable ID and electrical connections.', write: true, input: { boardId: z.string(), sheetId: z.string(), name: z.string().optional(), description: z.string().optional() } }, ({ boardId, sheetId, ...patch }) => run({ type: 'schematic.sheet.update', boardId, id: sheetId, patch }));
  tool('remove_schematic_sheet', { description: 'Remove an additional drawing sheet and return its parts to the first sheet. It keeps their positions, PCB copper, nets and 3D geometry. The first sheet cannot be removed. One undo restores the change.', write: true, input: { boardId: z.string(), sheetId: z.string() } }, ({ boardId, sheetId }) => run({ type: 'schematic.sheet.remove', boardId, id: sheetId }));
  tool('assign_to_schematic_sheet', { description: 'Move parts between drawing sheets of their existing physical board in one undo step. This never changes PCB placement or copper. For a physical board move, use assign_to_board with schematicSheetId.', write: true, input: { boardId: z.string(), sheetId: z.string(), partIds: z.array(z.string()).min(1) } }, (args) => run({ type: 'schematic.sheet.assign', ...args }));
}
