/**
 * Where a Linux controller's files go (brief 126: Deploy, for a Raspberry Pi): a host reached
 * over SSH and a folder on it. Robot Studio copies the controller's files there with the
 * system's own `tar` and `ssh`, authenticating with the person's SSH key — it never asks for
 * or keeps a password. Everything that reaches the remote shell is checked here first.
 */

export interface DeployTarget {
  /** `pi@hexapod.local` or a host name / address (the user then comes from the SSH config). */
  host: string;
  port?: number;
  /** The folder on the device: `~/hexapod`, `hexapod` (both under the home folder) or `/opt/hexapod`. */
  path: string;
}

const HOST = /^(?:[A-Za-z0-9_][A-Za-z0-9_.-]{0,31}@)?[A-Za-z0-9][A-Za-z0-9.-]{0,252}$/;
const PATH = /^(?:~\/|\/)?[A-Za-z0-9_][A-Za-z0-9_.-]*(?:\/[A-Za-z0-9_][A-Za-z0-9_.-]*)*\/?$/;

/** A target as given, checked; throws with what to write instead. */
export function checkDeployTarget(target: unknown): DeployTarget {
  const t = target as Partial<DeployTarget> | null;
  if (!t || typeof t !== 'object') throw new Error('Give the device as { host, path }, e.g. { "host": "pi@hexapod.local", "path": "~/hexapod" }.');
  const host = typeof t.host === 'string' ? t.host.trim() : '';
  if (!HOST.test(host)) throw new Error(`"${host}" is not a host Robot Studio can reach: write user@host, e.g. pi@hexapod.local or pi@192.168.1.20.`);
  const path = typeof t.path === 'string' ? t.path.trim() : '';
  if (!PATH.test(path) || path.split('/').some((p) => p === '..' || p === '.')) throw new Error(`"${path}" is not a folder name Robot Studio sends to a device: use letters, digits, - _ . and /, e.g. ~/hexapod.`);
  const port = t.port === undefined || t.port === null ? undefined : Number(t.port);
  if (port !== undefined && !(Number.isInteger(port) && port >= 1 && port <= 65535)) throw new Error(`${t.port} is not a port number (1–65535; SSH is 22).`);
  return { host, path: path.replace(/\/$/, '') || path, ...(port !== undefined && port !== 22 ? { port } : {}) };
}

/** The folder as the remote shell reads it: the home folder's own, or an absolute one — always quoted. */
export function remoteDir(path: string): string {
  if (path.startsWith('/')) return `'${path}'`;
  return `"$HOME"/'${path.replace(/^~\//, '')}'`;
}

/** What runs on the device: make the folder and unpack what arrives on stdin into it. */
export function unpackCommand(path: string): string {
  const dir = remoteDir(path);
  return `mkdir -p ${dir} && tar -xf - -C ${dir}`;
}

/** Arguments of `ssh`: never a prompt (a key, or fail at once), a short wait, the port, the host. */
export function sshArgs(t: DeployTarget): string[] {
  return ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=8', ...(t.port ? ['-p', String(t.port)] : []), t.host];
}

/** How a target reads in a sentence: `pi@hexapod.local:~/hexapod`. */
export const describeTarget = (t: DeployTarget): string => `${t.host}${t.port ? `:${t.port}` : ''}:${t.path}`;
