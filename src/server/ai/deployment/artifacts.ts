import { createHash, randomUUID } from 'node:crypto';
import { closeSync, fstatSync, mkdirSync, openSync, readSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DeploymentRelease } from '@core/ai/deployment';
import { STATUS_LIGHT_SHA256 } from '@core/ai/statusLight';
import { statusLightOnnx } from '../statusLightOnnx';

const ARTIFACT_BYTES = statusLightOnnx().byteLength;
const MAX_RECEIPT_BYTES = 4096;
export const STATUS_LIGHT_VERSION = STATUS_LIGHT_SHA256.slice(0, 12);

function readSmallFile(path: string, max: number): Buffer {
  const fd = openSync(path, 'r');
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > max) throw new Error('The file is not a supported deployment artifact.');
    const bytes = Buffer.alloc(max + 1);
    let length = 0;
    while (length < bytes.length) {
      const read = readSync(fd, bytes, length, bytes.length - length, null);
      if (!read) break;
      length += read;
    }
    if (length > max) throw new Error('The file changed while it was being read.');
    return bytes.subarray(0, length);
  } finally {
    closeSync(fd);
  }
}

function checkedArtifact(file: string): Buffer {
  try {
    const bytes = readSmallFile(file, ARTIFACT_BYTES);
    if (createHash('sha256').update(bytes).digest('hex') === STATUS_LIGHT_SHA256) return bytes;
  } catch {
    /* Report a missing or modified graph in the same terms. */
  }
  throw new Error('The Status light ONNX file is missing or its checksum differs from the bundled release.');
}

/** Copy the verified artifact to a content-addressed location. An existing version is never overwritten. */
export function stageArtifact(dir: string, source: string): string {
  const bytes = checkedArtifact(source);
  const folder = join(dir, 'artifacts');
  const file = join(folder, STATUS_LIGHT_SHA256 + '.onnx');
  mkdirSync(folder, { recursive: true });
  try {
    writeFileSync(file, bytes, { flag: 'wx' });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
  }
  checkedArtifact(file);
  return file;
}

function date(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 25 && Number.isFinite(Date.parse(value));
}

/** A persisted receipt is evidence about a former process, never permission to bring a process back. */
export function readRelease(dir: string): DeploymentRelease | undefined {
  try {
    const value = JSON.parse(readSmallFile(join(dir, 'release.json'), MAX_RECEIPT_BYTES).toString('utf8')) as Partial<DeploymentRelease>;
    const { version, sha256, deployedAt, verifiedAt, runtime } = value;
    if (version === STATUS_LIGHT_VERSION && sha256 === STATUS_LIGHT_SHA256 && date(deployedAt) && date(verifiedAt)
      && typeof runtime === 'string' && runtime.length > 0 && runtime.length <= 120) {
      return { version, sha256, deployedAt, verifiedAt, runtime };
    }
  } catch {
    /* An unreadable receipt supplies no evidence about an earlier release. */
  }
}

export function saveRelease(dir: string, release: DeploymentRelease): void {
  const pending = join(dir, randomUUID() + '.tmp');
  try {
    writeFileSync(pending, JSON.stringify(release) + '\n', { flag: 'wx' });
    renameSync(pending, join(dir, 'release.json'));
  } finally {
    rmSync(pending, { force: true });
  }
}
