import { z } from 'zod';
import type { Command } from '@core/commands';
import { footprintSize } from '@core/geometry';
import { pcbPads, ratsnest } from '@core/pcb';
import { pcbConfiguration, PCB_COPPER_LAYERS } from '@core/pcbConfiguration';
import { PCB_ALIGN_NAMES, PCB_ALIGNS } from '@core/pcbAlign';
import { pcbRoutingSource } from '@core/pcbRoutingSource';
import { pcbZoneFillStatus } from '@core/pcbZones';
import { boardById, projectForBoard } from '@core/boards';
import type { McpContext, ToolRegistrar } from '../mcp';
import { catalogIdentity, designSnapshot } from '../kicad/snapshot';
import { vec2 } from './schemas';
import { settleWithin } from './settle';
import { pcbCopperInput, pcbPathInput } from '../board/routePath';

/** MCP tools for the carrier board: outline, footprint placement, copper, checks and fabrication files. */
export function registerPcbTools(tool: ToolRegistrar, ctx: McpContext, run: (cmd: Command) => Record<string, unknown>): void {
  const { store } = ctx;
  const scope = { boardId: z.string().optional().describe('Independent board ID; omit for the primary board') };
  const placementValue = z.object({ x: z.number(), y: z.number(), rotation: z.number(), side: z.enum(['top', 'bottom']), locked: z.boolean().optional() }).strict();
  const placement = placementValue.nullable().optional();

  tool('get_pcb', { description: 'One independent PCB: outline, placed footprints, pad positions, copper and remaining local connections. Board coordinates are mm from the top-left corner, +Y down. Cross-board connections are cable nets, never copper.', input: scope }, (args) => {
    const selected = boardById(store.project, args.boardId);
    const p = projectForBoard(store.project, selected.id);
    const lookup = store.lookup;
    const configuration = pcbConfiguration(p.pcb);
    const unplaced = p.parts.filter((part) => lookup(part.moduleId)?.pins?.length && !p.pcb.placements[part.id]).map((part) => part.id);
    return {
      projectId: store.project.id,
      board: { id: selected.id, name: selected.name, width: p.pcb.width, height: p.pcb.height },
      placements: Object.entries(p.pcb.placements).map(([partId, pl]) => {
        const def = lookup(p.parts.find((x) => x.id === partId)?.moduleId ?? '');
        return { partId, ...pl, footprint: def ? footprintSize(def) : undefined };
      }),
      unplaced,
      pads: pcbPads(p, lookup).map((pad) => ({ ...pad, pad: `${pad.partId}.${pad.pinId}` })),
      traces: p.pcb.traces.map((t) => ({ id: t.id, netId: t.netId, net: p.nets.find((n) => n.id === t.netId)?.name, layer: t.layer, width: t.width, points: t.points })),
      vias: p.pcb.vias.map((v) => ({ id: v.id, netId: v.netId, net: p.nets.find((n) => n.id === v.netId)?.name, at: v.at, drill: v.drill, diameter: v.diameter })),
      units: configuration.units,
      rules_mm: configuration.rules,
      stackup: configuration.stackup,
      copperLayers: configuration.copperLayers,
      holes: configuration.holes,
      routing: configuration.routing,
      netClasses: configuration.netClasses ?? null,
      zones: p.pcb.zones ?? [],
      keepouts: p.pcb.keepouts ?? [],
      zoneFillStatus: pcbZoneFillStatus(store.project, lookup, selected.id),
      unrouted: ratsnest(p, lookup).map((l) => ({ net: l.net, from: l.fromPad, to: l.toPad })),
    };
  });

  tool('set_pcb_board', { description: 'Set one board outline size in mm. Optional projectId rejects a stale write after switching projects.', write: true, input: { ...scope, projectId: z.string().optional(), width: z.number().optional(), height: z.number().optional() } }, (a) =>
    run({ type: 'pcb.board', ...a }),
  );

  tool(
    'place_on_pcb',
    {
      description: 'Place (or move) a part\'s footprint on the board. x, y is the footprint centre in mm from the top-left corner; rotation is counter-clockwise degrees.',
      write: true,
      input: { ...scope, projectId: z.string().optional(), partId: z.string(), x: z.number(), y: z.number(), rotation: z.number().optional(), side: z.enum(['top', 'bottom']).optional(), expected: placement },
    },
    (a) => run({ type: 'pcb.place', ...a }),
  );

  tool('remove_from_pcb', { description: 'Take a part\'s footprint off the board; membership remains. Optional expected raw placement protects concurrent movement.', write: true, input: { ...scope, projectId: z.string().optional(), partId: z.string(), expected: placement } }, (a) => run({ type: 'pcb.unplace', ...a }));
  tool('set_pcb_placement_lock', { description: 'Lock or unlock one placed component position, rotation and mount side. Locked components cannot be moved, rotated, flipped or unplaced until explicitly unlocked. Copper routing remains available. Optional expected placement guards concurrent position or lock changes.', write: true, input: { ...scope, projectId: z.string().optional(), partId: z.string(), locked: z.boolean(), expected: placement } }, (a) => run({ type: 'pcb.placement.lock', ...a }));
  tool('set_pcb_placements_locked', { description: 'Lock or unlock every placed component on one board in one Undo step, preserving copper and fill geometry. Optional expected is a complete map keyed by partId, derived from the get_pcb placements array: each value contains only x, y, rotation, side and optional locked (omit partId and footprint). Any added/removed placement, changed pose or changed lock rejects the whole update.', write: true, input: { ...scope, projectId: z.string().optional(), locked: z.boolean(), expected: z.record(z.string(), placementValue).optional() } }, (a) => run({ type: 'pcb.placements.lock', ...a }));
  tool('autoplace_pcb', { description: 'Place this board\'s electrical members in rows. Other boards are untouched. Optional projectId protects a project switch.', write: true, input: { ...scope, projectId: z.string().optional() } }, (a) => run({ type: 'pcb.autoplace', ...a }));

  tool(
    'add_pcb_trace',
    {
      description: 'Draw a copper trace for a net as a polyline of board points. Start and end on pad positions from get_pcb so the ratsnest line clears.',
      write: true,
      input: { ...scope, projectId: z.string().optional(), net: z.string(), points: z.array(vec2).min(2), layer: z.enum(PCB_COPPER_LAYERS).optional(), width: z.number().optional().describe('mm, defaults to the net routing width') },
    },
    (a) => run({ type: 'pcb.trace.add', ...a }),
  );

  tool(
    'add_pcb_path',
    { description: 'Append a complete trace with through-via layer transitions atomically in one Undo step. Consecutive stretches share their via point and change enabled copper layer. Get an optional expectedSource from get_pcb_route_source to reject moved pads/configuration or changed net membership while preserving unrelated new copper.', write: true, input: { ...scope, projectId: z.string().optional(), net: z.string(), width: z.number().optional(), stretches: z.array(z.object({ layer: z.enum(PCB_COPPER_LAYERS), points: z.array(vec2).min(1).max(10000) }).strict()).min(1).max(256), expectedSource: z.string().max(1024 * 1024).optional() } },
    (args) => run({ type: 'pcb.path.add', ...args }),
  );
  tool('get_pcb_route_source', { description: 'Capture a board/net route source before drawing a path: dimensions, stack/rules/holes, board pads and net membership. Other new copper and physical robot poses do not invalidate it. Pass expectedSource to add_pcb_path.', input: { ...scope, net: z.string() } }, (args) => {
    const selected = boardById(store.project, args.boardId), project = projectForBoard(store.project, selected.id);
    const net = project.nets.find((net) => net.id === args.net || net.name === args.net);
    if (!net) throw new Error('The net does not have a member on this board.');
    return { projectId: store.project.id, boardId: selected.id, netId: net.id, expectedSource: pcbRoutingSource(project, store.lookup, net.id) };
  });
  tool('check_pcb_path', { description: 'Preview an incremental multilayer path without changing the project. Checks actual pads, copper, vias, holes, board-edge clearance and minimum net width with the installed EDA core. Reports only new violations relative to existing copper; unfinished ends are allowed. Returns board/revision/catalog source and stale status. Native KiCad DRC remains the final fabrication gate.', input: pcbPathInput }, (args) => ctx.board.checkPath(args));
  tool('route_pcb_path', { description: 'Check and atomically append an incremental path plus through-vias in one Undo step. Uses the same preflight as check_pcb_path and reruns it against an immutable current snapshot; changed project/copper/pads/catalog or any new violation stores nothing. Read ok, stale and problems; a previous preview never authorizes a later commit. Prefer this guarded workflow over low-level add_pcb_path.', write: true, input: pcbPathInput }, (args) => ctx.board.commitPath(args, 'mcp'));
  tool('add_pcb_test_point', { description: 'Add a test point on a net where it is wanted on the board (brief 159): a land of the board’s own copper for a probe or a pogo pin — smd, a Ø1.5 mm pad (KiCad TestPoint_Pad_D1.5mm), or tht, a Ø1.0 mm plated hole in a Ø2.0 mm pad — added as a part (TP…), connected to the net and placed at [x, y] board mm on the top or bottom, as one Undo step. It is made with the board, so it is never on the list of what to buy; the IPC-D-356 netlist of the fabrication package lists it for the bare-board test. Give a probe point to every net that needs measuring: supplies, ground, the buses.', write: true, input: { ...scope, projectId: z.string().optional(), net: z.string().describe('Net name or id'), at: vec2, kind: z.enum(['smd', 'tht']).optional(), side: z.enum(['top', 'bottom']).optional() } }, (a) => run({ type: 'pcb.testpoint.add', ...a } as Command));
  tool('move_pcb_components', { description: 'Move several placed components as one Undo step (brief 159), as a group dragged together: each its new [x, y] board mm, and its rotation and side if they change. expected: the placements as read, by part id, so a component another hand moved meanwhile refuses the step. A locked component refuses it; the copper is not moved with them.', write: true, input: { ...scope, projectId: z.string().optional(), placements: z.array(z.object({ partId: z.string(), x: z.number(), y: z.number(), rotation: z.number().optional(), side: z.enum(['top', 'bottom']).optional() }).strict()).min(1).max(512), expected: z.record(z.string(), z.unknown()).optional() } }, (a) => run({ type: 'pcb.place.many', ...a } as Command));
  tool('align_pcb_components', { description: `Align or distribute placed components as one Undo step (brief 159), as Altium's Align tools, by the boxes of their courtyards: ${PCB_ALIGNS.map((how) => `${how} (${PCB_ALIGN_NAMES[how].toLowerCase()})`).join(', ')}. Align takes two components or more, to the box of all of them; distribute three or more — the outermost stay and the centres between are spaced evenly. A locked one refuses the step.`, write: true, input: { ...scope, projectId: z.string().optional(), ids: z.array(z.string()).min(2).max(512), how: z.enum(PCB_ALIGNS) } }, (a) => run({ type: 'pcb.align', ...a } as Command));
  tool('set_pcb_copper_size', { description: "Change one existing track's width, or one via's copper diameter and drill, in mm (brief 152). The edit runs through the same gate as route_pcb_path: the board with the new size is checked locally for what it adds, KiCad refills the pours and runs its DRC where the board has pours or net classes, and the change is stored as one Undo step only when nothing new is wrong and the board did not change meanwhile. A width outside the net's class limits is refused. Pass expected (the record from get_pcb) to refuse the edit if that copper changed since it was read; preview: true checks without storing. Read ok, stale and problems.", write: true, input: { ...pcbCopperInput, preview: z.boolean().optional() } }, ({ preview, ...args }) => ctx.board.updateCopper(args, preview ? undefined : 'mcp'));

  tool(
    'remove_pcb_traces',
    { description: 'Remove copper only on the chosen board: by IDs, net, or all. Optional expected raw trace/via records protect a selection from a concurrent reroute reusing its ID.', write: true, input: { ...scope, projectId: z.string().optional(), ids: z.array(z.string()).optional(), net: z.string().optional(), expected: z.record(z.string(), z.union([z.object({ id: z.string(), netId: z.string(), layer: z.enum(PCB_COPPER_LAYERS), width: z.number(), points: z.array(vec2) }).strict(), z.object({ id: z.string(), netId: z.string(), at: vec2, drill: z.number(), diameter: z.number() }).strict(), z.null()])).optional() } },
    (a) => {
      if (a.expected !== undefined && !a.ids?.length) throw new Error('Guarded copper removal requires nonempty selected IDs.');
      if (a.ids !== undefined) return run({ type: 'pcb.trace.remove', boardId: a.boardId, projectId: a.projectId, ids: a.ids, expected: a.expected });
      return run({ type: 'pcb.trace.clear', boardId: a.boardId, projectId: a.projectId, net: a.net });
    },
  );

  tool(
    'add_pcb_via',
    {
      description: 'Put a via — a plated hole joining the top and bottom copper of one net — at a board position. A trace that changes layer needs one where it does.',
      write: true,
      input: { ...scope, projectId: z.string().optional(), net: z.string(), at: vec2, drill: z.number().optional().describe('Hole, mm; defaults to board setup'), diameter: z.number().optional().describe('Copper, mm; defaults to board setup') },
    },
    (a) => run({ type: 'pcb.via.add', ...a }),
  );

  tool(
    'autoroute_pcb',
    {
      description:
        'Route the whole board on its configured copper layers (1 to 10; a single-sided board on its one side, with no vias) with local headless Freerouting and KiCad DSN/SES. Requested net widths, real pads/NPTH and strict native DRC are retained; automatic neckdown is disabled. The optional verified runtime is reported by get_kicad_status.autorouter. Successful copper replaces all board traces/vias in one undo step; failures preserve existing copper. Read "unrouted", "problems" and "stale" before using the result. "pending" means it was still running.',
      write: true,
      input: { ...scope, projectId: z.string().optional() },
    },
    (a) => {
      if (a.projectId !== undefined && a.projectId !== store.project.id) throw new Error('The project changed before routing started. Retry on the current board.');
      return settleWithin(ctx.board.autoroute('mcp', a.boardId), 'Routing the board', 'get_pcb');
    },
  );

  tool('check_pcb', { description: 'Check one board\'s copper rules and open local connections on one immutable snapshot. Returns its source revision and stale status; changes to the design or used library prevent a passing result. Fabrication still needs engineering review.', input: scope }, async (args) => {
    const snapshot = designSnapshot(store, boardById(store.project, args.boardId).id);
    const { project, lookup, source } = snapshot;
    const problems = await ctx.board.check(project, lookup, source.boardId);
    const unrouted = ratsnest(project, lookup).map((l) => ({ net: l.net, from: l.fromPad, to: l.toPad }));
    const stale = source.projectId !== store.project.id || source.revision !== store.rev || source.catalogHash !== catalogIdentity(store);
    return { source, stale, ok: !stale && !problems.length && !unrouted.length, problems, unrouted };
  });

  tool(
    'export_pcb',
    {
      description:
        'Write the files a board house builds from: Gerber layers (top and bottom copper, solder mask, silkscreen, paste, board outline) and the Excellon drill file, the same files zipped for upload, a parts list (bom.csv) and the part positions (positions.csv). Returns the folder and the file names, with warnings if connections are open or the design rules are broken.',
      input: scope,
    },
    (a) => ctx.board.exportFabrication(a.boardId),
  );

  tool('export_kicad', { description: 'Write only the chosen board as a KiCad PCB file, with its own pads, tracks and vias.', input: scope }, (a) => ctx.board.exportKicad(a.boardId));
}
