import { existsSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ProjectStore } from '../store';
import { RecentProjects } from './RecentProjects';

const dirs: string[] = [];
const dataDir = () => {
  const dir = mkdtempSync(join(tmpdir(), 'rs-recent-'));
  dirs.push(dir);
  return dir;
};
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

// A real 1×1 PNG: what the window sends is a data URL like it.
const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('RecentProjects', () => {
  it('lists the projects opened, newest first, once each, and says which is open', () => {
    const dir = dataDir();
    const store = new ProjectStore(dir);
    const recent = new RecentProjects(store, dir);
    expect(recent.list()).toEqual([]); // a first run's empty autosave is not a project yet

    const a = store.newProject('Arm', 'ui');
    const b = store.newProject('Rover', 'ui');
    store.openFile(a, 'ui');
    const list = recent.list();
    expect(list.map((p) => p.summary?.name)).toEqual(['Arm', 'Rover']);
    expect(list.map((p) => p.current)).toEqual([true, false]);
    expect(list.every((p) => p.state === 'ok')).toBe(true);

    // The list outlives the server.
    expect(new RecentProjects(new ProjectStore(dir), dir).list().map((p) => p.path)).toEqual([a, b]);
  });

  it('says when a file is gone or is not a project, and forgets without deleting', () => {
    const dir = dataDir();
    const store = new ProjectStore(dir);
    const recent = new RecentProjects(store, dir);
    const gone = store.newProject('Gone', 'ui');
    const broken = store.newProject('Broken', 'ui');
    store.newProject('Open', 'ui');
    rmSync(gone);
    writeFileSync(broken, '{ not a project');
    expect(recent.list().map((p) => p.state)).toEqual(['ok', 'unreadable', 'missing']);

    expect(recent.forget(broken)).toEqual({ forgotten: true });
    expect(recent.list()).toHaveLength(2);
    expect(existsSync(broken)).toBe(true);
    expect(() => recent.open(broken, 'ui')).toThrow(/not in the list/);
    expect(() => recent.open(gone, 'ui')).toThrow(/no longer there/);
  });

  it('keeps a picture of the open project and refuses anything but an image', () => {
    const dir = dataDir();
    const store = new ProjectStore(dir);
    const recent = new RecentProjects(store, dir);
    const a = store.newProject('Arm', 'ui');
    recent.saveThumbnail(PIXEL);
    expect(() => recent.saveThumbnail('data:text/html;base64,PGgxPg==')).toThrow();
    store.newProject('Rover', 'ui');
    expect(recent.list().find((p) => p.path === a)?.thumbnail).toBe(PIXEL);

    recent.open(a, 'ui');
    expect(store.filePath).toBe(a);
    recent.forget(a);
    expect(recent.thumbnails.read(a)).toBeNull();
  });

  it('follows a project remembered by its old project file, picture and all (format 2026-11-18)', () => {
    const dir = dataDir();
    const store = new ProjectStore(dir);
    const recent = new RecentProjects(store, dir);
    const arm = store.newProject('Arm', 'ui');
    store.newProject('Rover', 'ui');
    const old = join(dirname(arm), 'project.robotstudio');
    renameSync(arm, old);
    recent.thumbnails.save(old, PIXEL);
    writeFileSync(join(dir, 'recent.json'), JSON.stringify({ projects: [{ path: old, openedAt: '2026-11-17T10:00:00.000Z' }, { path: arm, openedAt: '2026-11-16T10:00:00.000Z' }] }));

    const again = new RecentProjects(store, dir);
    expect(again.list().filter((p) => p.summary?.name === 'Arm')).toEqual([expect.objectContaining({ path: arm, state: 'ok', thumbnail: PIXEL })]);
    again.open(arm, 'ui');
    expect(store.filePath).toBe(arm);
    expect(existsSync(arm)).toBe(true);
    expect(existsSync(old)).toBe(false);
  });
});
