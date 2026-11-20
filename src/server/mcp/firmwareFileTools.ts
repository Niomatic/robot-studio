import { z } from 'zod';
import type { Command } from '@core/commands';
import { codeModel, generatedNames, generatedSource } from '@core/codegen';
import { generatePinMap, pinAssignments, pinMapFileName } from '@core/pinmap';
import type { McpContext, ToolRegistrar } from '../mcp';

/** MCP tools for a controller's source files and the files generated for it from the design. */
export function registerFirmwareFileTools(tool: ToolRegistrar, ctx: McpContext, run: (cmd: Command) => Record<string, unknown>): void {
  const { store } = ctx;

  tool('list_firmware', { description: 'Programmable controllers in the project and their source files. generatedFiles are written by Robot Studio from the design and cannot be written by hand: the pin map (pins.h / pins.py, from the wiring), the robot model (robot_model.h / .py: every joint with its travel, its place in the kinematic tree and how this board commands it) and the motions (robot_motions.h / .py). Include them instead of copying numbers from the design into code.' }, () => {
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
        generatedFiles: generatedNames(def!).map((g) => ({ path: g.path, what: g.what, follows: g.follows })),
      }));
  });

  tool('read_firmware', { description: 'Read a firmware file of a controller. Reading a generated file (pins.h, robot_model.h, robot_motions.h — .py on a Linux computer) returns it as generated from the design now.', input: { partId: z.string(), path: z.string() } }, (a) => {
    const part = store.project.parts.find((x) => x.id === a.partId);
    const def = part && store.lookup(part.moduleId);
    if (!part || !def) throw new Error(`Part "${a.partId}" does not exist.`);
    const file = store.project.firmware.find((f) => f.partId === a.partId && f.path === a.path);
    const generated = file ? null : generatedSource(store.project, store.lookup, part.id, a.path);
    if (generated !== null) return { content: [{ type: 'text', text: generated }] };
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

  tool(
    'get_code_model',
    {
      description:
        'The robot as one controller\'s program needs it — what its generated robot_model.h / robot_model.py say, as data. joints: every joint of the robot in the order all controllers and robot_motions share, each with its travel (min, max, rest), the joint it hangs on (parent, -1 for the body), its axis point from its parent\'s (origin, mm, at rest) and its axis, the part that drives it, and drive — how THIS controller commands it: {via:"pin"} its signal is on a pin of the controller (define is the constant of pins.h), {via:"channel"} it is on an output of a driver the controller is wired to (device, pin, channel: the number that output\'s name ends in), or {via:"none"} with why. devices: what the controller\'s signal pins reach, with the bus (i2c, spi, uart, gpio) and the I2C address the module states (a part strapped to another address is not known to the design). limbs: the joints of each from the body outward, the distances along it and where it ends. commands: the controls the controller handles by itself. Kinematics: T(joint) = T(parent) · move(origin) · turn(axis, value − rest). Write the program against the generated files (#include "robot_model.h", JOINT_<NAME>, ROBOT_JOINTS[i]) so it follows the design; a joint with drive "none" is wiring to finish, not a number to hard-code.',
      input: { partId: z.string().describe('A programmable controller') },
    },
    (a) => {
      const part = store.project.parts.find((x) => x.id === a.partId);
      const def = part && store.lookup(part.moduleId);
      if (!part || !def) throw new Error(`Part "${a.partId}" does not exist.`);
      if (!def.programmable) throw new Error(`${a.partId} (${def.name}) is not a programmable controller.`);
      return { files: generatedNames(def).map((g) => ({ path: g.path, what: g.what })), ...codeModel(store.project, store.lookup, part.id) };
    },
  );
}
