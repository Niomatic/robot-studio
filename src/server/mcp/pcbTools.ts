import { z } from 'zod';
import type { Command } from '@core/commands';
import { footprintSize } from '@core/geometry';
import { PCB_RULES, pcbPads, ratsnest } from '@core/pcb';
import type { McpContext, ToolRegistrar } from '../mcp';
import { vec2 } from './schemas';
import { settleWithin } from './settle';

/** MCP tools for the carrier board: outline, footprint placement, copper, checks and fabrication files. */
export function registerPcbTools(tool: ToolRegistrar, ctx: McpContext, run: (cmd: Command) => Record<string, unknown>): void {
  const { store } = ctx;

  tool('get_pcb', { description: 'The carrier board: outline, placed footprints, every pad position with its net, traces and vias, the connections still to route (ratsnest) and the fabrication rules it is made to. Board coordinates are mm from the top-left corner, +Y down.' }, () => {
    const p = store.project;
    const lookup = store.lookup;
    const unplaced = p.parts.filter((part) => lookup(part.moduleId)?.pins?.length && !p.pcb.placements[part.id]).map((part) => part.id);
    return {
      board: { width: p.pcb.width, height: p.pcb.height },
      placements: Object.entries(p.pcb.placements).map(([partId, pl]) => {
        const def = lookup(p.parts.find((x) => x.id === partId)?.moduleId ?? '');
        return { partId, ...pl, footprint: def ? footprintSize(def) : undefined };
      }),
      unplaced,
      pads: pcbPads(p, lookup).map((pad) => ({ pad: `${pad.partId}.${pad.pinId}`, x: pad.x, y: pad.y, ...(pad.net ? { net: pad.net } : {}) })),
      traces: p.pcb.traces.map((t) => ({ id: t.id, net: p.nets.find((n) => n.id === t.netId)?.name, layer: t.layer, width: t.width, points: t.points })),
      vias: p.pcb.vias.map((v) => ({ id: v.id, net: p.nets.find((n) => n.id === v.netId)?.name, at: v.at, drill: v.drill, diameter: v.diameter })),
      rules_mm: PCB_RULES,
      unrouted: ratsnest(p, lookup).map((l) => ({ net: l.net, from: l.fromPad, to: l.toPad })),
    };
  });

  tool('set_pcb_board', { description: 'Set the board outline size in mm.', write: true, input: { width: z.number().optional(), height: z.number().optional() } }, (a) =>
    run({ type: 'pcb.board', width: a.width, height: a.height }),
  );

  tool(
    'place_on_pcb',
    {
      description: 'Place (or move) a part\'s footprint on the board. x, y is the footprint centre in mm from the top-left corner; rotation is counter-clockwise degrees.',
      write: true,
      input: { partId: z.string(), x: z.number(), y: z.number(), rotation: z.number().optional(), side: z.enum(['top', 'bottom']).optional() },
    },
    (a) => run({ type: 'pcb.place', partId: a.partId, x: a.x, y: a.y, rotation: a.rotation, side: a.side }),
  );

  tool('remove_from_pcb', { description: 'Take a part\'s footprint off the board.', write: true, input: { partId: z.string() } }, (a) => run({ type: 'pcb.unplace', partId: a.partId }));
  tool('autoplace_pcb', { description: 'Place every electrical part that is not on the board yet, in rows.', write: true }, () => run({ type: 'pcb.autoplace' }));

  tool(
    'add_pcb_trace',
    {
      description: 'Draw a copper trace for a net as a polyline of board points. Start and end on pad positions from get_pcb so the ratsnest line clears.',
      write: true,
      input: { net: z.string(), points: z.array(vec2).min(2), layer: z.enum(['top', 'bottom']).optional(), width: z.number().optional().describe('mm, default 0.5') },
    },
    (a) => run({ type: 'pcb.trace.add', net: a.net, points: a.points, layer: a.layer, width: a.width }),
  );

  tool(
    'remove_pcb_traces',
    { description: 'Remove copper: traces and vias by ids, or everything of a net, or (with neither) all the copper on the board.', write: true, input: { ids: z.array(z.string()).optional(), net: z.string().optional() } },
    (a) => (a.ids?.length ? run({ type: 'pcb.trace.remove', ids: a.ids }) : run({ type: 'pcb.trace.clear', net: a.net })),
  );

  tool(
    'add_pcb_via',
    {
      description: 'Put a via — a plated hole joining the top and bottom copper of one net — at a board position. A trace that changes layer needs one where it does.',
      write: true,
      input: { net: z.string(), at: vec2, drill: z.number().optional().describe('Hole, mm; default 0.4'), diameter: z.number().optional().describe('Copper, mm; default 0.8') },
    },
    (a) => run({ type: 'pcb.via.add', net: a.net, at: a.at, drill: a.drill, diameter: a.diameter }),
  );

  tool(
    'autoroute_pcb',
    {
      description:
        'Route the whole board automatically on two layers (tscircuit\'s autorouter, running locally): every net with two or more pads on the board gets its copper, supply and ground nets wider than signals, vias where a track changes layer. It replaces all traces and vias on the board (one undo step). The answer says how many connections stayed open and what the design-rule check found — a router does not judge its own work, so read "unrouted" and "problems". Typical time: a few seconds; "pending" means it was still running.',
      write: true,
    },
    () => settleWithin(ctx.board.autoroute('mcp'), 'Routing the board', 'get_pcb'),
  );

  tool('check_pcb', { description: 'Design-rule check of the board\'s copper against the fabrication rules: tracks too close to copper of another net, shorts, overlaps — plus the connections that are still open. An empty answer means the board can be made as it is.' }, async () => {
    const problems = await ctx.board.check();
    const unrouted = ratsnest(store.project, store.lookup).map((l) => ({ net: l.net, from: l.fromPad, to: l.toPad }));
    return { ok: !problems.length && !unrouted.length, problems, unrouted };
  });

  tool(
    'export_pcb',
    {
      description:
        'Write the files a board house builds from: Gerber layers (top and bottom copper, solder mask, silkscreen, paste, board outline) and the Excellon drill file, the same files zipped for upload, a parts list (bom.csv) and the part positions (positions.csv). Returns the folder and the file names, with warnings if connections are open or the design rules are broken.',
    },
    () => ctx.board.exportFabrication(),
  );

  tool('export_kicad', { description: 'Write the board as a KiCad 9 file (.kicad_pcb: outline, pads, tracks, vias), to continue in KiCad what Robot Studio does not do. Returns the file path.' }, () => ctx.board.exportKicad());
}
