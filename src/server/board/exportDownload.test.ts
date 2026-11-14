import { mkdtempSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { exportDownloadFile } from './exportDownload';

it('downloads only real export files, rejecting sibling paths and directory links that escape the root', () => {
  const root = mkdtempSync(join(tmpdir(), 'robot-export-download-')), exports = join(root, 'exports');
  mkdirSync(exports); mkdirSync(join(root, 'exports-other'));
  const artifact = join(exports, 'robot.glb'); writeFileSync(artifact, 'glTF');
  const secret = join(root, 'exports-other', 'private.txt'); writeFileSync(secret, 'private');
  expect(exportDownloadFile(exports, artifact)).toMatchObject({ name: 'robot.glb', bytes: 4 });
  expect(() => exportDownloadFile(exports, secret)).toThrow(/outside/);
  expect(() => exportDownloadFile(exports, '../exports-other/private.txt')).toThrow(/generated/);
  expect(() => exportDownloadFile(exports, exports)).toThrow(/outside/);
  symlinkSync(join(root, 'exports-other'), join(exports, 'linked'), process.platform === 'win32' ? 'junction' : 'dir');
  expect(() => exportDownloadFile(exports, join(exports, 'linked', 'private.txt'))).toThrow(/outside/);
});
