import { z } from 'zod';
import type { Command } from '@core/commands';
import { programSteps } from '@core/programFlow';
import type { BuildResult } from '@core/protocol';
import { coreOfFqbn } from '@core/sketch';
import type { McpContext, ToolRegistrar } from '../mcp';
import { settleWithin } from './settle';

const LOG_TAIL = 3000;
/** What an agent needs from a build: the verdict and where the errors are, not the whole log. */
const brief = (r: BuildResult) => ({
  ok: r.ok,
  summary: r.summary,
  fqbn: r.fqbn,
  ...(r.port ? { port: r.port } : {}),
  ...(r.size ? { size: r.size } : {}),
  diagnostics: r.diagnostics,
  durationMs: r.durationMs,
  log: r.log.length > LOG_TAIL ? `…${r.log.slice(-LOG_TAIL)}` : r.log,
});

/** MCP tools for compiling and flashing controller firmware. */
export function registerFirmwareTools(tool: ToolRegistrar, ctx: McpContext, run: (cmd: Command) => Record<string, unknown>): void {
  const { store, firmware, approvals } = ctx;

  /** Every controller with the same step-by-step "Program" flow the window shows. */
  const controllers = () =>
    store.project.parts.flatMap((part) => {
      const def = store.lookup(part.moduleId);
      if (!def?.programmable) return [];
      const fqbn = part.build?.fqbn ?? def.programmable.fqbn;
      return [
        {
          partId: part.id,
          fqbn: fqbn ?? null,
          boardPackage: fqbn ? coreOfFqbn(fqbn) : null,
          port: part.build?.port ?? null,
          ...(firmware.state.results[part.id] ? { lastResult: { ...brief(firmware.state.results[part.id]), log: undefined } } : {}),
          programFlow: programSteps(part, def, firmware.state).map((s) => ({ step: s.id, state: s.state, detail: s.detail })),
        },
      ];
    });

  tool(
    'get_toolchain',
    { description: 'Firmware toolchain status: is arduino-cli installed, which board packages are installed, which boards / serial ports are connected, and for every controller what it needs to be built and programmed.' },
    async () => ({ ...(await firmware.refresh()), runningJob: firmware.state.job?.label ?? null, lastFailure: firmware.state.lastFailure ?? null, controllers: controllers() }),
  );

  const install = async (partId?: string) => {
    const done: string[] = [];
    let toolchain = await firmware.refresh();
    if (!toolchain.available) {
      const pkg = toolchain.installable;
      if (!pkg) throw new Error('Robot Studio cannot install arduino-cli on this platform. Ask the user to install it and put it on PATH.');
      await approvals.require('install', `Install arduino-cli ${pkg.version}`, `An agent wants to download arduino-cli ${pkg.version} (${(pkg.sizeBytes / 1e6).toFixed(1)} MB) from ${pkg.source} into Robot Studio's data folder. The download is checked against a pinned checksum before it is used.`);
      toolchain = await firmware.installToolchain();
      done.push(`arduino-cli ${toolchain.version}`);
    }
    if (partId) {
      const core = controllers().find((c) => c.partId === partId)?.boardPackage;
      if (!core) throw new Error(`${partId} is not a controller with a board name. Controllers: ${controllers().map((c) => c.partId).join(', ') || 'none'}.`);
      if (!toolchain.cores.some((c) => c.id === core)) {
        await approvals.require('install', `Install board package ${core}`, `An agent wants to download the compiler and board files for ${core} so that ${partId} can be built. This can be a few hundred MB.`);
        toolchain = await firmware.installCoreFor(partId);
        done.push(`board package ${core}`);
      }
    }
    return { installed: done, toolchain };
  };

  const upload = async (partId: string, explicitPort?: string) => {
    await firmware.refresh();
    const port = firmware.resolvePort(partId, explicitPort);
    await approvals.require('upload', `Upload firmware to ${partId}`, `An agent wants to flash ${partId} on ${port}. Whatever that board drives — motors, servos — may start moving as soon as the new program runs.`);
    return brief(await firmware.upload(partId, port));
  };

  tool(
    'install_toolchain',
    {
      description:
        'Install what is missing to build firmware: arduino-cli itself (a pinned, checksum-verified official release kept in Robot Studio\'s data folder) and, when partId is given, the board package that controller needs. Downloads can be large; the user is asked to approve in the window.',
      write: true,
      input: { partId: z.string().optional().describe('Also install the board package this controller needs') },
    },
    (a) => settleWithin(install(a.partId), 'The install', 'get_toolchain'),
  );

  tool(
    'set_firmware_target',
    {
      description: 'Set the board variant and/or upload port of a controller. An empty string goes back to the module default / automatic port detection. Example fqbn for Nano clones with the old bootloader: arduino:avr:nano:cpu=atmega328old.',
      write: true,
      input: { partId: z.string(), fqbn: z.string().optional(), port: z.string().optional() },
    },
    (a) => run({ type: 'firmware.config', partId: a.partId, ...(a.fqbn !== undefined ? { fqbn: a.fqbn || null } : {}), ...(a.port !== undefined ? { port: a.port || null } : {}) }),
  );

  tool(
    'build_firmware',
    { description: 'Compile a controller\'s firmware (its files plus the generated pin map). Returns compiler errors with file and line, and the program size. Nothing is sent to hardware.', write: true, input: { partId: z.string() } },
    (a) => settleWithin(firmware.build(a.partId).then(brief), `The build of ${a.partId}`, 'get_toolchain'),
  );

  tool(
    'upload_firmware',
    {
      description: 'Compile and flash a controller over its port. This changes what real hardware does, so the user is asked to approve in the window. Without a port, the single connected board recognised as this model is used; clone boards need an explicit port (see get_toolchain).',
      write: true,
      input: { partId: z.string(), port: z.string().optional().describe('e.g. COM4 or /dev/ttyUSB0') },
    },
    (a) => settleWithin(upload(a.partId, a.port), `The upload to ${a.partId}`, 'get_toolchain'),
  );
}
