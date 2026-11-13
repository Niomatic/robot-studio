import type { FirmwareState, ToolchainPort } from './protocol';
import { coreOfFqbn } from './sketch';
import { UPLOAD_VIA_LABEL, type ModuleDef, type PartInstance } from './types';

/**
 * The guided "Program" flow: everything that has to be true before code runs on a
 * controller, in order, each with what to do when it is not. The window draws these
 * steps and agents read the same list, so both see the same explanation.
 */

export type StepId = 'toolchain' | 'package' | 'compile' | 'programmer' | 'port' | 'upload';
export type StepState = 'ok' | 'todo' | 'blocked' | 'running' | 'error' | 'info';
export type StepAction = 'installToolchain' | 'installCore' | 'build' | 'upload' | 'refresh';

export interface ProgramStep {
  id: StepId;
  title: string;
  state: StepState;
  detail: string;
  /** The one thing the user (or agent) can do here right now. */
  action?: { label: string; run: StepAction };
}

const boardOf = (fqbn: string) => fqbn.split(':').slice(0, 3).join(':');
const describe = (p: ToolchainPort) => `${p.address}${p.board ? ` (${p.board})` : ''}`;

/**
 * Which port to flash: the one chosen for this controller, else the single connected
 * board recognised as this model. An unidentified port is never guessed — flashing the
 * wrong device is worse than asking.
 */
export function choosePort(ports: ToolchainPort[], fqbn: string, chosen: string | undefined, partId: string): { port?: string; label?: string; problem?: string } {
  if (chosen) {
    const found = ports.find((p) => p.address === chosen);
    return found ? { port: chosen, label: describe(found) } : { port: chosen, problem: `${chosen} is set for ${partId} but nothing is connected there.` };
  }
  const matches = ports.filter((p) => p.fqbn && boardOf(p.fqbn) === boardOf(fqbn));
  if (matches.length === 1) return { port: matches[0].address, label: describe(matches[0]) };
  if (matches.length > 1) return { problem: `Several ${boardOf(fqbn)} boards are connected (${matches.map((p) => p.address).join(', ')}). Choose which port belongs to ${partId}.` };
  if (!ports.length) return { problem: `No board is connected. Plug ${partId} in with a USB cable.` };
  return { problem: `None of the connected ports was recognised as ${boardOf(fqbn)} (found: ${ports.map(describe).join(', ')}). Clone boards are not identified automatically — choose the port of ${partId}.` };
}

export function programSteps(part: PartInstance, def: ModuleDef, fw: FirmwareState): ProgramStep[] {
  const prog = def.programmable;
  if (!prog) return [];
  const how = prog.upload;
  const programmer: ProgramStep = {
    id: 'programmer',
    title: 'Programmer',
    state: how?.via === 'usb' ? 'ok' : 'info',
    detail: how ? `${UPLOAD_VIA_LABEL[how.via]}. ${how.note}` : 'This module does not say how it is programmed.',
  };
  const fqbn = part.build?.fqbn ?? prog.fqbn;
  if (how?.via === 'on-device' || !fqbn) return [programmer];

  const { toolchain, job } = fw;
  const core = coreOfFqbn(fqbn);
  const busy = (kind: string) => job?.kind === kind && (job.partId === undefined || job.partId === part.id);
  const last = fw.results[part.id];
  const installed = toolchain.cores.find((c) => c.id === core);
  const ready = toolchain.available && !!installed;
  const port = choosePort(toolchain.ports, fqbn, part.build?.port, part.id);

  const steps: ProgramStep[] = [];

  steps.push(
    toolchain.available
      ? { id: 'toolchain', title: 'Toolchain', state: 'ok', detail: `arduino-cli ${toolchain.version}${toolchain.managed ? ' (installed by Robot Studio)' : ''}` }
      : busy('install-cli')
        ? { id: 'toolchain', title: 'Toolchain', state: 'running', detail: 'Installing arduino-cli…' }
        : {
            id: 'toolchain',
            title: 'Toolchain',
            state: 'todo',
            detail: toolchain.installable
              ? `The compiler front-end is not installed. Robot Studio can download arduino-cli ${toolchain.installable.version} (${(toolchain.installable.sizeBytes / 1e6).toFixed(0)} MB, checksum-verified) into its own folder.`
              : 'arduino-cli is not installed. Install it and put it on PATH.',
            ...(toolchain.installable ? { action: { label: 'Install toolchain', run: 'installToolchain' as const } } : {}),
          },
  );

  steps.push(
    !toolchain.available
      ? { id: 'package', title: 'Board package', state: 'blocked', detail: `${core} — needs the toolchain first.` }
      : installed
        ? { id: 'package', title: 'Board package', state: 'ok', detail: `${core} ${installed.version}` }
        : busy('install-core')
          ? { id: 'package', title: 'Board package', state: 'running', detail: `Installing ${core}…` }
          : { id: 'package', title: 'Board package', state: 'todo', detail: `${core} (compiler and board files for this controller) is not installed.`, action: { label: 'Install board package', run: 'installCore' } },
  );

  steps.push(
    busy('build') || busy('upload')
      ? { id: 'compile', title: 'Compile', state: 'running', detail: 'Compiling…' }
      : !ready
        ? { id: 'compile', title: 'Compile', state: 'blocked', detail: 'Needs the toolchain and the board package.' }
        : !last
          ? { id: 'compile', title: 'Compile', state: 'todo', detail: 'Not built yet.', action: { label: 'Build', run: 'build' } }
          : last.compiled
            ? { id: 'compile', title: 'Compile', state: 'ok', detail: last.size ? `${last.size.flash} B flash${last.size.flashMax ? ` (${Math.round((100 * last.size.flash) / last.size.flashMax)} %)` : ''}${last.size.ram !== undefined ? ` · ${last.size.ram} B RAM` : ''}` : 'Compiled.', action: { label: 'Build again', run: 'build' } }
            : { id: 'compile', title: 'Compile', state: 'error', detail: last.summary, action: { label: 'Build again', run: 'build' } },
  );

  steps.push(programmer);

  steps.push(
    !toolchain.available
      ? { id: 'port', title: 'Connection', state: 'blocked', detail: 'Needs the toolchain to look for boards.' }
      : port.problem
        ? { id: 'port', title: 'Connection', state: 'todo', detail: port.problem, action: { label: 'Look again', run: 'refresh' } }
        : { id: 'port', title: 'Connection', state: 'ok', detail: port.label ?? port.port ?? '' },
  );

  const uploaded = last?.action === 'upload' && last.compiled;
  steps.push(
    busy('upload')
      ? { id: 'upload', title: 'Upload', state: 'running', detail: 'Writing the program to the board…' }
      : !ready || port.problem
        ? { id: 'upload', title: 'Upload', state: 'blocked', detail: 'Finish the steps before this one.' }
        : uploaded && last.ok
          ? { id: 'upload', title: 'Upload', state: 'ok', detail: last.summary, action: { label: 'Program again', run: 'upload' } }
          : uploaded
            ? { id: 'upload', title: 'Upload', state: 'error', detail: last.summary, action: { label: 'Try again', run: 'upload' } }
            : { id: 'upload', title: 'Upload', state: 'todo', detail: `Ready to write to ${port.port}.`, action: { label: 'Program', run: 'upload' } },
  );

  return steps;
}
