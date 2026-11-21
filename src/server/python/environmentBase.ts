import { isAbsolute, normalize } from 'node:path';
import type { RunService } from './RunService';
import { probe, type Interpreter } from './interpreters';

export async function environmentBase(runs: RunService, path: string, manual = false): Promise<Interpreter> {
  if (typeof path !== 'string' || !isAbsolute(path) || path.includes('\0')) throw new Error('Choose a local Python executable.');
  const normalized = normalize(path);
  if (/^[\\/]{2}/.test(normalized)) throw new Error('Choose a Python executable on this computer.');
  const key = (value: string) => process.platform === 'win32' ? value.toLowerCase() : value;
  const { list } = await runs.systemInterpreters();
  const found = list.find((interpreter) => (manual || interpreter.source !== 'added') && key(normalize(interpreter.path)) === key(normalized));
  if (found) return found;
  if (!manual) throw new Error('Choose a path from the detected Python interpreters.');
  const version = await probe(normalized);
  if (!version) throw new Error('This executable did not answer as Python. Check the path and try again.');
  return { path: normalized, version, source: 'added' };
}
