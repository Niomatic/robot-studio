import { z } from 'zod';
import type { Command } from '@core/commands';
import { describeControl, inputName } from '@core/controls';
import type { McpContext, ToolRegistrar } from '../mcp';

const action = z
  .union([
    z.object({ kind: z.literal('motion'), motion: z.string().describe('Motion id or name'), mode: z.enum(['hold', 'once']).optional().describe('hold: plays while the input is held (default for a motion that repeats) · once: plays once for each press') }),
    z.object({ kind: z.literal('joint'), joint: z.string().describe('Joint id or name'), step: z.number().describe('How far one press moves it, in degrees or mm; negative goes the other way') }),
    z.object({ kind: z.literal('stop') }),
  ])
  .describe('What the input does: play a motion, move one motor by a step, or stop and stand');

/** MCP tools for input links: keyboard keys, gamepad buttons and sticks → what the robot does. */
export function registerControlTools(tool: ToolRegistrar, ctx: McpContext, run: (cmd: Command) => Record<string, unknown>): void {
  const { store } = ctx;

  tool('list_controls', { description: 'The inputs linked to the robot: which key, gamepad button or stick does what (plays a motion, moves one motor, stops). The person tries them in the Controls place with "Test drive".' }, () => ({
    controls: store.project.controls.map((c) => ({ id: c.id, input: c.input, reads: inputName(c.input), ...(c.label ? { label: c.label } : {}), action: c.action, does: describeControl(store.project, c) })),
  }));

  tool(
    'set_control',
    {
      description:
        'Link an input to what the robot does (replaces the link that input had). input is "key:<KeyboardEvent.code>" (key:KeyW, key:Space, key:ArrowUp), "pad:button:<0–15>" (0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 12–15 D-pad) or "pad:axis:<0–3><+ or ->" (pad:axis:1- is the left stick pushed up). Links are tried in the window only: nothing here moves real hardware.',
      write: true,
      input: { input: z.string(), action, label: z.string().max(24).optional().describe('A word for the key cap, e.g. "forward"') },
    },
    (a) => run({ type: 'control.set', input: a.input, action: a.action, ...(a.label !== undefined ? { label: a.label } : {}) }),
  );

  tool('remove_control', { description: 'Take an input link away, by its id (IN1) or its input (key:KeyW).', write: true, input: { control: z.string() } }, (a) => run({ type: 'control.remove', control: a.control }));
}
