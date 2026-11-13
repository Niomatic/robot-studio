import { z } from 'zod';
import type { Command } from '@core/commands';
import type { ToolRegistrar } from '../mcp';
import { portRef } from './refs';

/** MCP tools for mates: attaching one part to another, port to port. */
export function registerMateTools(tool: ToolRegistrar, run: (cmd: Command) => Record<string, unknown>): void {
  tool(
    'mate_parts',
    {
      description:
        'Attach part B to part A by bringing port b onto port a; B moves, A stays. Faces end up touching (axes opposed); a shaft goes into a hole; a bore is slid onto a shaft (axes aligned). offset slides B along a\'s axis (e.g. how far up the shaft), angle spins B about that axis, flip reverses B. Afterwards B follows A when A moves. Example: a="M1.shaft", b="B1.bore", offset=10.',
      write: true,
      input: {
        a: z.string().describe('Fixed port, "PART.PORT"'),
        b: z.string().describe('Port of the part that moves, "PART.PORT"'),
        offset: z.number().optional().describe('mm along a\'s axis, default 0'),
        angle: z.number().optional().describe('degrees about the axis, default 0'),
        flip: z.boolean().optional(),
      },
    },
    (a) => run({ type: 'mate.create', a: portRef(a.a), b: portRef(a.b), offset: a.offset, angle: a.angle, flip: a.flip }),
  );

  tool('remove_mate', { description: 'Remove a mate by id (parts stay where they are).', write: true, input: { mateId: z.string() } }, (a) => run({ type: 'mate.remove', id: a.mateId }));
}
