import { z } from 'zod';
import { attachedParts, type Command } from '@core/commands';
import { partWorldBounds } from '@core/geometry';
import { portWorld } from '@core/mate';
import type { McpContext, ToolRegistrar } from '../mcp';
import { vec3 } from './schemas';

/** add_part stands alone: the tool list has it ahead of the sub-assembly tools, and the other part tools after them. */
export function registerAddPartTool(tool: ToolRegistrar, run: (cmd: Command) => Record<string, unknown>): void {
  tool(
    'add_part',
    {
      description: 'Place a catalog module in the assembly. Without a position the part is put on a free spot of the ground plane. Returns the new part id. A part with electrical pins is on a board only with boardId (list_boards) — then it is drawn on that board\'s schematic (schematicSheetId: which page) and can be placed on its PCB; without it, it stays off-board (Modules, Actuators, Batteries) until place_on_pcb puts it on a board. Components of a circuit board — passives, chips, connectors — take boardId.',
      write: true,
      input: {
        moduleId: z.string(),
        name: z.string().optional(),
        position: vec3.optional().describe('[x, y, z] mm'),
        rotation: vec3.optional().describe('Euler XYZ degrees'),
        assemblyId: z.string().optional().describe('Sub-assembly the part belongs to (see create_assembly); omit for the robot\'s top level'),
        boardId: z.string().optional().describe('Independent electrical board membership (see list_boards)'),
        schematicSheetId: z.string().optional().describe('Drawing sheet within boardId; requires an explicit boardId'),
        schematic: z.object({ x: z.number(), y: z.number() }).strict().optional().describe('Where its symbol stands on its sheet (sheet units, grid 20, the origin of the symbol): there, or the nearest place around it where it covers no symbol and none of its pins touches a pin or a wire. Omit for the next free place.'),
      },
    },
    (a) => run({ type: 'part.add', moduleId: a.moduleId, name: a.name, position: a.position, rotation: a.rotation, assemblyId: a.assemblyId, boardId: a.boardId, schematicSheetId: a.schematicSheetId, ...(a.schematic ? { schematic: a.schematic } : {}) }),
  );
}

/** MCP tools for single parts: inspect, rename or move, delete, copy. */
export function registerPartTools(tool: ToolRegistrar, ctx: McpContext, run: (cmd: Command) => Record<string, unknown>): void {
  const { store } = ctx;

  tool(
    'get_part',
    { description: 'Everything about one part: pose, world bounding box, each pin with its net, each mechanical port in WORLD coordinates, and what is mated to it.', input: { partId: z.string() } },
    (a) => {
      const p = store.project;
      const part = p.parts.find((x) => x.id === a.partId);
      if (!part) throw new Error(`Part "${a.partId}" does not exist. Parts: ${p.parts.map((x) => x.id).join(', ') || 'none'}.`);
      const def = store.lookup(part.moduleId);
      if (!def) throw new Error(`Module "${part.moduleId}" of ${part.id} is missing from the catalog.`);
      const netOf = (pinId: string) => p.nets.find((n) => n.nodes.some((nd) => nd.partId === part.id && nd.pinId === pinId));
      return {
        id: part.id,
        name: part.name,
        module: { id: def.id, name: def.name, category: def.category, specs: def.specs },
        position: part.position,
        rotation: part.rotation,
        ...(part.schematic ? { schematic: part.schematic } : {}),
        ...(part.boardId ? { boardId: part.boardId } : {}),
        ...(part.schematicSheetId ? { schematicSheetId: part.schematicSheetId } : {}),
        worldBounds: partWorldBounds(def, part),
        pins: def.pins?.map((pin) => {
          const net = netOf(pin.id);
          return {
            id: pin.id,
            kind: pin.kind,
            ...(pin.functions ? { functions: pin.functions } : {}),
            ...(pin.voltage !== undefined ? { voltage: pin.voltage } : {}),
            ...(pin.vmin !== undefined ? { vmin: pin.vmin, vmax: pin.vmax } : {}),
            ...(net ? { net: net.name, connectedTo: net.nodes.filter((nd) => !(nd.partId === part.id && nd.pinId === pin.id)).map((nd) => `${nd.partId}.${nd.pinId}`) } : {}),
          };
        }),
        ports: def.ports?.map((port) => {
          const w = portWorld(part, port);
          const mates = p.mates.filter((m) => (m.a.partId === part.id && m.a.portId === port.id) || (m.b.partId === part.id && m.b.portId === port.id));
          return {
            id: port.id,
            kind: port.kind,
            worldPosition: w.position,
            worldAxis: w.axis,
            ...(port.diameter !== undefined ? { diameter: port.diameter } : {}),
            ...(port.length !== undefined ? { length: port.length } : {}),
            ...(port.note ? { note: port.note } : {}),
            ...(mates.length ? { mates: mates.map((m) => `${m.id}: ${m.a.partId}.${m.a.portId} ← ${m.b.partId}.${m.b.portId}`) } : {}),
          };
        }),
        attachedParts: attachedParts(p, part.id),
        firmware: p.firmware.filter((f) => f.partId === part.id).map((f) => f.path),
      };
    },
  );

  tool(
    'update_part',
    {
      description: 'Rename or move a part. schematic sets its 2D drawing position in sheet units without moving the physical part. Position/rotation are absolute world values; everything mated onto the part moves with it. A part that is itself mated onto another is held there and cannot be moved this way — the error says what to move instead (the part it is fixed to, or its joint with move_joints).',
      write: true,
      input: { partId: z.string(), name: z.string().optional(), position: vec3.optional(), rotation: vec3.optional(), schematic: z.object({ x: z.number(), y: z.number(), rotation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).optional().describe('Turns a two-terminal symbol (resistor, capacitor, inductor) clockwise: 90 lays it flat with pin 1 on the right, 270 with pin 1 on the left, 180 puts pin 1 at the bottom. Kept when omitted'), mirror: z.boolean().optional().describe('Flips the symbol left for right after its turn: the left pins of a box go right, the pins of a connector face right, a flat two-terminal symbol swaps its ends; its writing stays readable. A motor or battery drawing cannot be mirrored. Kept when omitted') }).optional().describe('Where its symbol stands on its sheet, on the grid of 20'), moveAttached: z.boolean().optional() },
    },
    (a) => run({ type: 'part.update', id: a.partId, patch: { name: a.name, position: a.position, rotation: a.rotation, schematic: a.schematic }, moveAttached: a.moveAttached }),
  );

  tool(
    'swap_part_module',
    {
      description: 'Give a part another module while it stays where it is, as "Change value…" does in the schematic: a standard resistor of another value or package (standard_component gives the id), a servo of another make. The part keeps its id, its connections, its place on the sheet, the board and in 3D; refused when a pin on a net or a mounting point in use does not exist in the new module, when the kinds differ, or for a programmed board. One Undo step.',
      write: true,
      input: { partId: z.string(), moduleId: z.string() },
    },
    (a) => run({ type: 'part.swap', id: a.partId, moduleId: a.moduleId }),
  );

  tool(
    'remove_parts',
    { description: 'Delete parts. Their wiring, mates, PCB placement and firmware go with them.', write: true, input: { partIds: z.array(z.string()).min(1) } },
    (a) => run({ type: 'part.remove', ids: a.partIds }),
  );

  tool(
    'duplicate_part',
    {
      description: 'Copy a part (same module and orientation, placed beside the original, not wired). partIds copies several together as one Undo step: all move by the width of the whole set along +X, so they stand to each other as the originals do (mates and wiring are not copied — duplicate_assembly copies a sub-assembly with its mates). Give partId or partIds.',
      write: true,
      input: { partId: z.string().optional(), partIds: z.array(z.string()).min(1).optional() },
    },
    (a) => {
      if (!a.partId === !a.partIds) throw new Error('Give partId (one part) or partIds (several) — one of the two.');
      return run(a.partIds ? { type: 'part.duplicate', ids: a.partIds } : { type: 'part.duplicate', id: a.partId! });
    },
  );
}
