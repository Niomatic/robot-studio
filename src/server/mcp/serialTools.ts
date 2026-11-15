import { z } from 'zod';
import type { ToolRegistrar } from '../mcp';
import type { SerialMonitor } from '../serial/SerialMonitor';

/** What a board printed while the person's serial monitor was open. Read only: agents never open a port or send to a board. */
export function registerSerialTools(tool: ToolRegistrar, serial: SerialMonitor): void {
  tool(
    'read_serial',
    {
      description:
        "Read what a board printed over USB while the person's serial monitor (Code place → Serial, Alt+4) is open: whether it is open, on which port and baud rate, which controller, why it stopped if it stopped by itself, and the last characters received. Read only — an agent cannot open a port or send to a board; ask the person to open the monitor on the right port.",
      write: false,
      input: { chars: z.number().int().min(1).max(200_000).optional().describe('How many of the last characters to return (default 20000)') },
    },
    (a) => ({ ...serial.state, text: serial.read(a.chars ?? 20_000) }),
  );
}
