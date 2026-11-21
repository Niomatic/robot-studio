import { describe, expect, it } from 'vitest';
import { fileTree, findFolder, formatBytes, type PackageFile } from './treeModel';

const file = (path: string, bytes: number): PackageFile => ({ path, holds: 'project', kind: 'data', title: path, bytes });

describe('the files of a project as a tree', () => {
  const root = fileTree(
    [file('project.rsproj', 10), file('mechanical/assembly.json', 100), file('mechanical/motions/MO1.json', 20), file('code/U1/main.ino', 5), file('code/U1/lib/gait.h', 1), file('library/motor/servo.json', 7)],
    (path) => (path === 'code/U1' ? 'U1 · Brain' : undefined),
  );

  it('keeps the order of the manifest and nests the folders', () => {
    expect(root.files.map((f) => f.path)).toEqual(['project.rsproj']);
    expect(root.folders.map((f) => f.path)).toEqual(['mechanical', 'code', 'library']);
    expect(root.folders[0].folders.map((f) => f.path)).toEqual(['mechanical/motions']);
    expect(root.folders[1].folders[0].folders[0].files[0].path).toBe('code/U1/lib/gait.h');
  });

  it('names a folder as the standard does, else as it is told, else by its path', () => {
    expect(root.folders[0]).toMatchObject({ label: 'Mechanical', what: expect.stringContaining('robot') });
    expect(root.folders[1].folders[0].label).toBe('U1 · Brain');
    expect(root.folders[2].folders[0].label).toBe('motor');
  });

  it('adds up what is in a folder and under it', () => {
    expect(root).toMatchObject({ count: 6, bytes: 143 });
    expect(root.folders[0]).toMatchObject({ count: 2, bytes: 120 });
    expect(root.folders[1]).toMatchObject({ count: 2, bytes: 6 });
  });

  it('finds the folder opened from an overview link by its package path', () => {
    expect(findFolder(root, 'code/U1/lib')?.files[0].path).toBe('code/U1/lib/gait.h');
    expect(findFolder(root, 'code/U1/lib/gait.h')).toBeUndefined();
    expect(findFolder(root, 'code/other/lib')).toBeUndefined();
  });

  it('says a size in words', () => {
    expect([formatBytes(512), formatBytes(2048), formatBytes(96752), formatBytes(3 * 1024 * 1024)]).toEqual(['512 B', '2.0 KB', '94 KB', '3.0 MB']);
  });
});
