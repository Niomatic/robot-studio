import { z } from 'zod';
import type { Command } from '@core/commands';
import { footprintSize } from '@core/geometry';
import { pcbPads, ratsnest } from '@core/pcb';
import type { McpContext, ToolRegistrar } from '../mcp';
import { vec2 } from './schemas';

/** MCP tools for the carrier board: outline, footprint placement, traces. */
export function registerPcbTools(tool: ToolRegistrar, ctx: McpContext, run: (cmd: Command) => Record<string, unknown>): void {
  const { store } = ctx;

  tool('get_pcb', { description: 'The carrier board: outline, placed footprints, every pad position with its net, traces, and the connections still to route (ratsnest). Board coordinates are mm from the top-left corner, +Y down.' }, () => {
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
    { description: 'Remove traces: by ids, or all traces of a net, or (with neither) every trace on the board.', write: true, input: { ids: z.array(z.string()).optional(), net: z.string().optional() } },
    (a) => (a.ids?.length ? run({ type: 'pcb.trace.remove', ids: a.ids }) : run({ type: 'pcb.trace.clear', net: a.net })),
  );
}
