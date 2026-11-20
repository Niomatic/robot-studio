import { checkDeployTarget, type DeployTarget } from '../deploy';
import { generatedKind } from '../codegen/names';
import type { ModuleDef, ModuleLookup, Project } from '../types';
import { defOf, partOf } from './shared';

/** Commands on a controller's source files and build target. */
export type FirmwareCommand =
  | { type: 'firmware.write'; partId: string; path: string; content: string }
  /** Several files of one controller at once — one step of the history (a rename across files). */
  | { type: 'firmware.writeMany'; partId: string; files: { path: string; content: string }[] }
  | { type: 'firmware.remove'; partId: string; path: string }
  /** Build target of a controller. Pass null to go back to the module's default / auto-detection. `deploy`: where a Linux computer's files go (null forgets it). */
  | { type: 'firmware.config'; partId: string; fqbn?: string | null; port?: string | null; deploy?: DeployTarget | null };

type Result = Record<string, unknown>;

function checkFirmwarePath(path: string, def: ModuleDef): string {
  const clean = path.trim().replace(/\\/g, '/');
  if (!/^[A-Za-z0-9_\-./]{1,120}$/.test(clean) || clean.startsWith('/') || clean.split('/').some((s) => s === '..' || s === '')) {
    throw new Error(`Invalid file path "${path}". Use a relative path such as "main.ino" or "lib/motor.h".`);
  }
  const generated = generatedKind(def, clean);
  if (generated) throw new Error(`"${clean}" is generated from ${generated.follows} and cannot be written. Change ${generated.follows} instead.`);
  return clean;
}

function controllerOf(p: Project, partId: string, lookup: ModuleLookup) {
  const part = partOf(p, partId);
  const def = defOf(lookup, part.moduleId);
  if (!def.programmable) throw new Error(`${part.id} (${def.name}) is not a programmable controller.`);
  return { part, def };
}

function checkContent(content: unknown): string {
  if (typeof content !== 'string') throw new Error('content must be a string.');
  if (content.length > 2_000_000) throw new Error('File is too large (limit 2 MB).');
  return content;
}

function put(p: Project, partId: string, path: string, content: string): boolean {
  const file = p.firmware.find((f) => f.partId === partId && f.path === path);
  if (file) file.content = content;
  else p.firmware.push({ partId, path, content });
  return !file;
}

function write(p: Project, cmd: Extract<FirmwareCommand, { type: 'firmware.write' }>, lookup: ModuleLookup): Result {
  const { part, def } = controllerOf(p, cmd.partId, lookup);
  const content = checkContent(cmd.content);
  const path = checkFirmwarePath(cmd.path, def);
  const created = put(p, part.id, path, content);
  return { partId: part.id, path, bytes: content.length, created };
}

/** All or nothing: every file is checked before the first is written. */
function writeMany(p: Project, cmd: Extract<FirmwareCommand, { type: 'firmware.writeMany' }>, lookup: ModuleLookup): Result {
  const { part, def } = controllerOf(p, cmd.partId, lookup);
  if (!Array.isArray(cmd.files) || !cmd.files.length) throw new Error('files must list at least one file.');
  if (cmd.files.length > 200) throw new Error('At most 200 files can be written at once.');
  const files = cmd.files.map((f) => ({ path: checkFirmwarePath(String(f?.path ?? ''), def), content: checkContent(f?.content) }));
  const seen = new Set<string>();
  for (const f of files) {
    if (seen.has(f.path)) throw new Error(`"${f.path}" is listed twice.`);
    seen.add(f.path);
  }
  const created = files.filter((f) => put(p, part.id, f.path, f.content)).map((f) => f.path);
  return { partId: part.id, paths: files.map((f) => f.path), created };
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
  if (cmd.deploy !== undefined) {
    if (cmd.deploy === null) delete build.deploy;
    else {
      if (def.programmable.platform !== 'linux') throw new Error(`${part.id} (${def.name}) is flashed over USB, not deployed: only a Linux computer (a Raspberry Pi) has its files copied over SSH.`);
      build.deploy = checkDeployTarget(cmd.deploy);
    }
  }
  if (Object.keys(build).length) part.build = build;
  else delete part.build;
  return { partId: part.id, fqbn: build.fqbn ?? def.programmable.fqbn ?? null, port: build.port ?? null, deploy: build.deploy ?? null };
}

export function applyFirmwareCommand(p: Project, cmd: FirmwareCommand, lookup: ModuleLookup): Result {
  switch (cmd.type) {
    case 'firmware.write':
      return write(p, cmd, lookup);
    case 'firmware.writeMany':
      return writeMany(p, cmd, lookup);
    case 'firmware.remove':
      return remove(p, cmd);
    case 'firmware.config':
      return config(p, cmd, lookup);
  }
}
