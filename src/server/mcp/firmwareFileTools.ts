import { z } from 'zod';
import type { Command } from '@core/commands';
import { generatePinMap, pinAssignments, pinMapFileName } from '@core/pinmap';
import type { McpContext, ToolRegistrar } from '../mcp';

/** MCP tools for a controller's source files and the pin map generated from the wiring. */
export function registerFirmwareFileTools(tool: ToolRegistrar, ctx: McpContext, run: (cmd: Command) => Record<string, unknown>): void {
  const { store } = ctx;

  tool('list_firmware', { description: 'Programmable controllers in the project and their source files. The pin map file (pins.h / pins.py) is generated from the wiring.' }, () => {
    const p = store.project;
    return p.parts
      .map((part) => ({ part, def: store.lookup(part.moduleId) }))
      .filter((x) => x.def?.programmable)
      .map(({ part, def }) => ({
        partId: part.id,
        board: def!.name,
        platform: def!.programmable!.platform,
        fqbn: def!.programmable!.fqbn,
        logicVoltage: def!.programmable!.logicVoltage,
        files: p.firmware.filter((f) => f.partId === part.id).map((f) => f.path),
        generated: pinMapFileName(def!),
      }));
  });

  tool('read_firmware', { description: 'Read a firmware file of a controller. Reading pins.h / pins.py returns the generated pin map.', input: { partId: z.string(), path: z.string() } }, (a) => {
    const part = store.project.parts.find((x) => x.id === a.partId);
    const def = part && store.lookup(part.moduleId);
    if (!part || !def) throw new Error(`Part "${a.partId}" does not exist.`);
    if (a.path === pinMapFileName(def)) return { content: [{ type: 'text', text: generatePinMap(store.project, store.lookup, part.id) }] };
    const file = store.project.firmware.find((f) => f.partId === a.partId && f.path === a.path);
    if (!file) throw new Error(`File "${a.path}" does not exist on ${a.partId}. Files: ${store.project.firmware.filter((f) => f.partId === a.partId).map((f) => f.path).join(', ') || 'none'}.`);
    return { content: [{ type: 'text', text: file.content }] };
  });

  tool(
    'write_firmware',
    { description: 'Create or overwrite a firmware source file on a controller (e.g. "main.ino"). Use the constants from get_pin_map instead of hard-coded pin numbers.', write: true, input: { partId: z.string(), path: z.string(), content: z.string() } },
    (a) => run({ type: 'firmware.write', partId: a.partId, path: a.path, content: a.content }),
  );

  tool('delete_firmware', { description: 'Delete a firmware file.', write: true, input: { partId: z.string(), path: z.string() } }, (a) => run({ type: 'firmware.remove', partId: a.partId, path: a.path }));

  tool('get_pin_map', { description: 'For a controller: which GPIO pins are wired, to what, and the constant generated for each (the content of pins.h / pins.py).', input: { partId: z.string() } }, (a) => {
    const part = store.project.parts.find((x) => x.id === a.partId);
    const def = part && store.lookup(part.moduleId);
    if (!part || !def) throw new Error(`Part "${a.partId}" does not exist.`);
    if (!def.programmable) throw new Error(`${a.partId} (${def.name}) is not a programmable controller.`);
    return { file: pinMapFileName(def), assignments: pinAssignments(store.project, store.lookup, part.id), source: generatePinMap(store.project, store.lookup, part.id) };
  });
}
