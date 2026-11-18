import { z } from 'zod';
import type { Command } from '@core/commands';
import type { McpContext, ToolRegistrar } from '../mcp';
import { pinRef } from './refs';

/** MCP tools for the wiring: nets that join pins. */
export function registerNetTools(tool: ToolRegistrar, ctx: McpContext, run: (cmd: Command) => Record<string, unknown>): void {
  const { store } = ctx;

  tool(
    'connect_pins',
    {
      description:
        'Wire pins together into one net. Pins already on other nets pull those nets in. Pass net to add pins to an existing net (then one pin is enough), netName to name the result. Example: pins=["U1.D3","DRV1.STEP"].',
      write: true,
      input: {
        pins: z.array(z.string()).min(1).describe('"PART.PIN" references'), net: z.string().optional().describe('Existing net to extend'), netName: z.string().optional(),
        via: z.array(z.tuple([z.number(), z.number()])).max(64).optional().describe('With exactly two pins: the corners [x, y] (sheet units) the run between them is drawn through, in order, as draw_schematic_wires stores it. Omit to let the sheet route it.'),
        diagonal: z.boolean().optional().describe('With via: the run\'s corners are 45° bends instead of square ones.'),
      },
    },
    (a) => run({ type: 'net.connect', pins: a.pins.map(pinRef), net: a.net, name: a.netName, ...(a.via ? { via: a.via, ...(a.diagonal ? { diagonal: true } : {}) } : {}) }),
  );

  tool('disconnect_pins', { description: 'Take pins off their nets. A net left with fewer than two pins disappears.', write: true, input: { pins: z.array(z.string()).min(1) } }, (a) =>
    run({ type: 'net.disconnect', pins: a.pins.map(pinRef) }),
  );

  tool('list_nets', { description: 'All nets with their pins.' }, () =>
    store.project.nets.map((n) => ({ id: n.id, name: n.name, pins: n.nodes.map((nd) => `${nd.partId}.${nd.pinId}`) })),
  );

  tool('rename_net', { description: 'Rename a net (by current name or id).', write: true, input: { net: z.string(), name: z.string() } }, (a) => run({ type: 'net.rename', net: a.net, name: a.name }));
  tool('remove_net', { description: 'Delete a whole net (by name or id).', write: true, input: { net: z.string() } }, (a) => run({ type: 'net.remove', net: a.net }));
  tool('tidy_schematic', { description: 'Arrange one drawing page with boardId and sheetId, a whole board with boardId alone, or omit both for the legacy whole-system arrangement. Electrical connectivity is unchanged; wires drawn by hand (draw_schematic_wires) for the nets of the moved symbols are routed automatically again.', write: true, input: { boardId: z.string().nullable().optional(), sheetId: z.string().optional() } }, (args) => run({ type: 'schematic.arrange', ...(args.boardId !== undefined ? { boardId: args.boardId } : {}), ...(args.sheetId !== undefined ? { sheetId: args.sheetId } : {}) }));
}
