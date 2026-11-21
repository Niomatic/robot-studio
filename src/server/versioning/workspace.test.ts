import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { installVersion } from './workspace';

it('rolls back replaced, added and removed files when activation fails', () => {
  const folder = mkdtempSync(join(tmpdir(), 'robot-version-rollback-'));
  try {
    const before = new Map([
      ['project.rsproj', Buffer.from('original manifest')],
      ['old.txt', Buffer.from('original content')],
    ]);
    for (const [path, bytes] of before) writeFileSync(join(folder, path), bytes);
    writeFileSync(join(folder, 'outside.txt'), 'outside');
    const after = new Map([
      ['project.rsproj', Buffer.from('new manifest')],
      ['new.txt', Buffer.from('new file')],
    ]);
    expect(() => installVersion(folder, after, () => { throw new Error('The project could not open.'); }, before))
      .toThrow('The project could not open.');
    expect(readFileSync(join(folder, 'project.rsproj'), 'utf8')).toBe('original manifest');
    expect(readFileSync(join(folder, 'old.txt'), 'utf8')).toBe('original content');
    expect(readFileSync(join(folder, 'outside.txt'), 'utf8')).toBe('outside');
    expect(() => readFileSync(join(folder, 'new.txt'))).toThrow('ENOENT');
  } finally {
    rmSync(folder, { force: true, recursive: true });
  }
});
