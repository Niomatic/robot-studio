import { z } from 'zod';
import type { Command } from '@core/commands';
import { CONNECTION_KINDS, controlName, describeConnection, describeControl, inputName } from '@core/controls';
import type { McpContext, ToolRegistrar } from '../mcp';

const action = z
  .union([
    z.object({ kind: z.literal('motion'), motion: z.string().describe('Motion id or name'), mode: z.enum(['hold', 'once']).optional().describe('hold: plays while the input is held (default for a motion that repeats) · once: plays once for each press') }),
    z.object({ kind: z.literal('joint'), joint: z.string().describe('Joint id or name'), step: z.number().describe('How far one press moves it, in degrees or mm; negative goes the other way') }),
    z.object({ kind: z.literal('stop') }),
    z.object({
      kind: z.literal('command'),
      controller: z.string().describe('The board that handles it: part id or name of a controller'),
      send: z.string().min(1).max(120).describe('The command the board is given, in its own words, e.g. "lamp on"'),
      file: z.string().optional().describe('The file of that controller whose code handles the command'),
      find: z.string().optional().describe('A piece of that file, quoted exactly: where the command is handled'),
    }),
  ])
  .describe('What the control does: play a motion, move one motor by a step, stop and stand, or be a command a board handles by itself (a lamp, a sound, an algorithm — anything that is not a motion designed here)');

/** MCP tools for controls — what the robot can be told to do — and for the connections commands reach it by. */
export function registerControlTools(tool: ToolRegistrar, ctx: McpContext, run: (cmd: Command) => Record<string, unknown>): void {
  const { store } = ctx;

  tool(
    'list_controls',
    {
      description:
        'What the robot can be told to do, and how commands reach it. controls: each with its name, what it does (plays a motion, moves one motor, stops, or is a command a board handles by itself), the key, gamepad button or stick that gives it from the window (if any), and the connection it arrives by (if said). connections: Wi-Fi, Bluetooth, a cable, a server on the Internet — each with the board that listens. The person sees both in the outline of the Robot place, under "Controls", and tries the controls in control mode (the Controls button of the Robot dock).',
    },
    () => ({
      controls: store.project.controls.map((c) => ({ id: c.id, name: controlName(store.project, c), ...(c.input ? { input: c.input, reads: inputName(c.input) } : {}), action: c.action, does: describeControl(store.project, c), ...(c.via ? { via: c.via } : {}) })),
      connections: (store.project.connections ?? []).map((c) => ({ ...c, reads: describeConnection(store.project, c) })),
    }),
  );

  tool(
    'set_control',
    {
      description:
        'Make or change a control: something the robot can be told to do. A control is more general than a motion — its action plays a motion, moves one motor, stops the robot, or is a command a board handles by itself. Give "control" (its id) to change one; without it, the control that "input" gives is changed, or a new one is made. input is the key, button or stick that gives it from the window — "key:<KeyboardEvent.code>" (key:KeyW, key:Space, key:ArrowUp), "pad:button:<0–15>" (0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 12–15 D-pad) or "pad:axis:<0–3><+ or ->" (pad:axis:1- is the left stick pushed up) — and may be left out: a control without one is given over a connection only (null takes the input away). via names the connection its command arrives by.',
      write: true,
      input: {
        action,
        control: z.string().optional().describe('Id of the control to change (IN3)'),
        input: z.string().nullable().optional(),
        label: z.string().max(40).optional().describe('What it is called, e.g. "Forward", "Lamp on"'),
        via: z.string().nullable().optional().describe('Connection id or name; null: not said'),
      },
    },
    (a) => run({ type: 'control.set', action: a.action, ...(a.control !== undefined ? { control: a.control } : {}), ...(a.input !== undefined ? { input: a.input } : {}), ...(a.label !== undefined ? { label: a.label } : {}), ...(a.via !== undefined ? { via: a.via } : {}) }),
  );

  tool('remove_control', { description: 'Take a control away, by its id (IN1) or its input (key:KeyW).', write: true, input: { control: z.string() } }, (a) => run({ type: 'control.remove', control: a.control }));

  tool(
    'set_connection',
    {
      description: `Say how commands reach the robot: make or change a connection. kind is one of ${Object.keys(CONNECTION_KINDS).join(', ')} (internet: through a server that is connected to the robot). controller is the board that listens on it. Give "connection" (its id or name) to change one; a new one is made otherwise. Controls name the connection they arrive by with "via" in set_control.`,
      write: true,
      input: {
        name: z.string().min(1).max(40).describe('What it is called, e.g. "Wi-Fi", "Phone over Bluetooth"'),
        kind: z.enum(Object.keys(CONNECTION_KINDS) as [keyof typeof CONNECTION_KINDS, ...(keyof typeof CONNECTION_KINDS)[]]),
        connection: z.string().optional().describe('Id or name of the connection to change'),
        controller: z.string().nullable().optional().describe('Part id or name of the board that listens; null: not said'),
        note: z.string().max(200).optional().describe('An address, a port, a protocol, who is on the other end'),
      },
    },
    (a) => run({ type: 'connection.set', name: a.name, kind: a.kind, ...(a.connection !== undefined ? { connection: a.connection } : {}), ...(a.controller !== undefined ? { controller: a.controller } : {}), ...(a.note !== undefined ? { note: a.note } : {}) }),
  );

  tool('remove_connection', { description: 'Take a connection away, by its id (CN1) or its name. Controls that arrived by it stay, without one.', write: true, input: { connection: z.string() } }, (a) => run({ type: 'connection.remove', connection: a.connection }));
}
