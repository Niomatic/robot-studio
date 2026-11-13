import { pinMapFileName } from '../pinmap';
import type { ModuleDef, ModuleLookup, Project } from '../types';
import { defOf, partOf } from './shared';

/** Commands on a controller's source files and build target. */
export type FirmwareCommand =
  | { type: 'firmware.write'; partId: string; path: string; content: string }
  | { type: 'firmware.remove'; partId: string; path: string }
  /** Build target of a controller. Pass null to go back to the module's default / auto-detection. */
  | { type: 'firmware.config'; partId: string; fqbn?: string | null; port?: string | null };

type Result = Record<string, unknown>;

function checkFirmwarePath(path: string, def: ModuleDef): string {
  const clean = path.trim().replace(/\\/g, '/');
  if (!/^[A-Za-z0-9_\-./]{1,120}$/.test(clean) || clean.startsWith('/') || clean.split('/').some((s) => s === '..' || s === '')) {
    throw new Error(`Invalid file path "${path}". Use a relative path such as "main.ino" or "lib/motor.h".`);
  }
  if (clean === pinMapFileName(def)) throw new Error(`"${clean}" is generated from the schematic and cannot be written. Change the wiring instead.`);
  return clean;
}

function write(p: Project, cmd: Extract<FirmwareCommand, { type: 'firmware.write' }>, lookup: ModuleLookup): Result {
  const part = partOf(p, cmd.partId);
  const def = defOf(lookup, part.moduleId);
  if (!def.programmable) throw new Error(`${part.id} (${def.name}) is not a programmable controller.`);
  if (typeof cmd.content !== 'string') throw new Error('content must be a string.');
  if (cmd.content.length > 2_000_000) throw new Error('File is too large (limit 2 MB).');
  const path = checkFirmwarePath(cmd.path, def);
  const file = p.firmware.find((f) => f.partId === part.id && f.path === path);
  if (file) file.content = cmd.content;
  else p.firmware.push({ partId: part.id, path, content: cmd.content });
  return { partId: part.id, path, bytes: cmd.content.length, created: !file };
}

function remove(p: Project, cmd: Extract<FirmwareCommand, { type: 'firmware.remove' }>): Result {
  const before = p.firmware.length;
  p.firmware = p.firmware.filter((f) => !(f.partId === cmd.partId && f.path === cmd.path));
  if (p.firmware.length === before) throw new Error(`File "${cmd.path}" does not exist on ${cmd.partId}.`);
  return { partId: cmd.partId, path: cmd.path };
}

function config(p: Project, cmd: Extract<FirmwareCommand, { type: 'firmware.config' }>, lookup: ModuleLookup): Result {
  const part = partOf(p, cmd.partId);
  const def = defOf(lookup, part.moduleId);
  if (!def.programmable) throw new Error(`${part.id} (${def.name}) is not a programmable controller.`);
  const build = { ...(part.build ?? {}) };
  if (cmd.fqbn !== undefined) {
    if (cmd.fqbn === null || cmd.fqbn.trim() === '') delete build.fqbn;
    else {
      const fqbn = cmd.fqbn.trim();
      if (!/^[A-Za-z0-9_.-]+:[A-Za-z0-9_.-]+:[A-Za-z0-9_.-]+(:[A-Za-z0-9_.=,-]+)?$/.test(fqbn)) {
        throw new Error(`"${fqbn}" is not a valid board name. Use PACKAGE:ARCH:BOARD[:options], e.g. arduino:avr:nano:cpu=atmega328old.`);
      }
      build.fqbn = fqbn;
    }
  }
  if (cmd.port !== undefined) {
    if (cmd.port === null || cmd.port.trim() === '') delete build.port;
    else {
      const port = cmd.port.trim();
      if (!/^[A-Za-z0-9_./:-]{1,120}$/.test(port)) throw new Error(`"${port}" is not a valid port name (expected something like COM4 or /dev/ttyUSB0).`);
      build.port = port;
    }
  }
  if (Object.keys(build).length) part.build = build;
  else delete part.build;
  return { partId: part.id, fqbn: build.fqbn ?? def.programmable.fqbn ?? null, port: build.port ?? null };
}

export function applyFirmwareCommand(p: Project, cmd: FirmwareCommand, lookup: ModuleLookup): Result {
  switch (cmd.type) {
    case 'firmware.write':
      return write(p, cmd, lookup);
    case 'firmware.remove':
      return remove(p, cmd);
    case 'firmware.config':
      return config(p, cmd, lookup);
  }
}
