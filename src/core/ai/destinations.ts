import type { Project } from '../types';
import { AI_FORMATS } from './models';
import type { AiFormat, AiModel } from './types';

export const LOCAL_AI_DESTINATION_ID = 'this-computer';
export const AI_DESTINATION_KINDS = ['workstation', 'board', 'api', 'other'] as const;
export const AI_DESTINATION_ACCESS = ['local', 'lan', 'declared'] as const;
export const AI_LAN_DEFAULT_PORT = 8765;
export const AI_LAN_MIN_PORT = 1024;
export const AI_LAN_MAX_PORT = 65535;
export const MAX_AI_DESTINATIONS = 64;
export const AI_DESTINATION_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
export const AI_DESTINATION_ID_HELP = 'Use up to 64 lowercase letters, digits and hyphens, starting with a letter or digit.';

export interface AiDestination {
  id: string;
  name: string;
  kind: typeof AI_DESTINATION_KINDS[number];
  access: typeof AI_DESTINATION_ACCESS[number];
  runtime?: string;
  address?: string;
  port?: number;
  transport?: string;
  platform?: string;
  formats?: AiFormat[];
}

export type AiLanDestination = AiDestination & { kind: 'workstation'; access: 'lan'; address: string; port: number };

function localDestination(): AiDestination {
  return {
    id: LOCAL_AI_DESTINATION_ID,
    name: 'This computer',
    kind: 'workstation',
    access: 'local',
    runtime: 'ONNX Runtime',
    formats: ['onnx'],
  };
}

export function isLocalAiDestination(destination: AiDestination): boolean {
  return destination.kind === 'workstation' && destination.access === 'local' && destination.address === undefined;
}

/** Only canonical IPv4 literals in the three RFC 1918 ranges. */
export function isPrivateAiLanAddress(address: unknown): address is string {
  if (typeof address !== 'string') return false;
  const octets = address.split('.');
  const values = octets.map(Number);
  if (values.length !== 4 || values.some((value, index) => !Number.isInteger(value) || value < 0 || value > 255 || String(value) !== octets[index])) {
    return false;
  }
  const [first, second] = values;
  return first === 10 || (first === 172 && second >= 16 && second <= 31) || (first === 192 && second === 168);
}

function isLanPort(port: unknown): port is number {
  return typeof port === 'number' && Number.isInteger(port) && port >= AI_LAN_MIN_PORT && port <= AI_LAN_MAX_PORT;
}

export function isLanAiDestination(destination: AiDestination): destination is AiLanDestination {
  return destination.kind === 'workstation' && destination.access === 'lan'
    && isPrivateAiLanAddress(destination.address) && isLanPort(destination.port);
}

function words(input: unknown, field: string, max: number): string {
  if (typeof input !== 'string' || !input.trim() || input.length > max || /[\u0000-\u001f\u007f]/.test(input)) {
    throw new Error(`Destination ${field} must be plain text, with up to ${max} characters.`);
  }
  return input.trim();
}

function checkedAddress(input: unknown): string {
  const address = words(input, 'address', 256);
  if (/^[a-z][a-z\d+.-]*:\/\//i.test(address)) {
    let url: URL;
    try { url = new URL(address); }
    catch { throw new Error('Give the destination a valid address or endpoint URL.'); }
    if (url.username || url.password || url.search || url.hash) throw new Error('Endpoint URLs in a project cannot contain credentials, query parameters or fragments.');
  }
  return address;
}

/** Shared by project loading and both command clients. The record describes a host and never connects to it. */
export function checkedAiDestination(input: unknown): AiDestination {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Give a destination definition.');
  const raw = input as Record<string, unknown>;
  if (typeof raw.id !== 'string' || !AI_DESTINATION_ID.test(raw.id)) throw new Error(AI_DESTINATION_ID_HELP);
  if (raw.id === LOCAL_AI_DESTINATION_ID) throw new Error('This computer is a built-in destination.');
  const name = words(raw.name, 'name', 80);
  const kind = AI_DESTINATION_KINDS.find((value) => value === raw.kind);
  if (!kind) throw new Error(`Destination kind is one of ${AI_DESTINATION_KINDS.join(', ')}.`);
  const access = AI_DESTINATION_ACCESS.find((value) => value === raw.access);
  if (!access) throw new Error(`Destination access is one of ${AI_DESTINATION_ACCESS.join(', ')}.`);
  if (access === 'local' && (kind !== 'workstation' || raw.address !== undefined)) {
    throw new Error('Local access is for a workstation on this computer and cannot specify an address.');
  }
  const target: AiDestination = { id: raw.id, name, kind, access };
  for (const field of ['transport', 'runtime', 'platform'] as const) {
    if (raw[field] !== undefined) target[field] = words(raw[field], field, 80);
  }
  if (raw.address !== undefined) target.address = checkedAddress(raw.address);
  if (raw.formats !== undefined) {
    if (!Array.isArray(raw.formats) || raw.formats.length > AI_FORMATS.length || !raw.formats.every((format) => AI_FORMATS.includes(format))) {
      throw new Error(`Destination formats must be a list of supported format names (${AI_FORMATS.join(', ')}).`);
    }
    target.formats = [...new Set(raw.formats)];
  }
  if (access === 'lan') {
    if (kind !== 'workstation') throw new Error('LAN access is for a workstation.');
    if (!isPrivateAiLanAddress(target.address)) throw new Error('Enter the computer’s private IPv4 address, such as 192.168.1.42.');
    const port = raw.port === undefined ? AI_LAN_DEFAULT_PORT : raw.port;
    if (!isLanPort(port)) throw new Error(`LAN port must be a whole number from ${AI_LAN_MIN_PORT} to ${AI_LAN_MAX_PORT}.`);
    const runtime = target.runtime?.toLowerCase();
    if ((runtime && runtime !== 'onnx runtime' && runtime !== 'onnxruntime') || target.formats?.some((format) => format !== 'onnx')) {
      throw new Error('LAN deployment uses ONNX Runtime and supports ONNX models.');
    }
    target.port = port;
    target.runtime = 'ONNX Runtime';
    target.formats = ['onnx'];
    target.transport ??= 'HTTP over LAN';
  }
  return target;
}

export function listAiDestinations(project: Project): AiDestination[] {
  return [localDestination(), ...(project.aiDestinations ?? [])];
}

export function aiDestinationOf(project: Project, id: string): AiDestination {
  const target = listAiDestinations(project).find((entry) => entry.id === id);
  if (!target) throw new Error('Choose a destination defined in this project.');
  return target;
}

export function selectedAiDestination(project: Project, model: AiModel): AiDestination {
  return aiDestinationOf(project, model.destination ?? LOCAL_AI_DESTINATION_ID);
}

export function normalizeAiDestinations(input: unknown): AiDestination[] {
  if (!Array.isArray(input)) return [];
  const result: AiDestination[] = [];
  const ids = new Set<string>();
  const names = new Set([localDestination().name.toLowerCase()]);
  for (const value of input.slice(0, MAX_AI_DESTINATIONS)) {
    try {
      const target = checkedAiDestination(value);
      const name = target.name.toLowerCase();
      if (ids.has(target.id) || names.has(name)) continue;
      result.push(target);
      ids.add(target.id);
      names.add(name);
    } catch {
      // A saved target can be invalid without preventing its models and files from opening.
    }
  }
  return result;
}

export function pruneAiDestinations(project: Project): void {
  const ids = new Set(listAiDestinations(project).map((target) => target.id));
  for (const model of project.aiModels ?? []) {
    if (model.destination && !ids.has(model.destination)) delete model.destination;
  }
}
