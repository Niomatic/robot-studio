import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createProject } from '@core/project';
import { ProjectStore } from './store';

describe('startup recovery protects rejected project files', () => {
  it.each([true, false])('keeps malformed sheet bytes intact after editing recovery (remembered=%s)', (remembered) => {
    const root = mkdtempSync(join(tmpdir(), 'robot-store-recovery-'));
    const projects = join(root, 'projects');
    mkdirSync(projects);
    const original = join(projects, remembered ? 'owner-project.rsproj' : 'autosave.rsproj');
    const invalid = createProject('Original with invalid page metadata');
    invalid.boards = [{ id: 'PCB1', name: 'Control board', sheets: [{ id: 'SCH1', name: '' }] }];
    const originalBytes = Buffer.from(JSON.stringify(invalid, null, 2));
    writeFileSync(original, originalBytes);
    if (remembered) writeFileSync(join(root, 'state.json'), JSON.stringify({ lastFile: original, retainedSetting: 'keep' }));
    const diagnostic = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let store: ProjectStore | undefined;
    try {
      store = new ProjectStore(root);
      expect(store.fresh).toBe(false);
      expect(store.filePath).not.toBe(original);
      // The stand-in is a package of its own: projects/recovered-<stamp>/project.robotstudio.
      expect(dirname(dirname(store.filePath))).toBe(projects);
      expect(store.filePath).toMatch(/recovered-[^\\/]+[\\/]project\.robotstudio$/);
      const recovery = store.filePath;
      expect(existsSync(recovery)).toBe(false);
      if (remembered) expect(JSON.parse(readFileSync(join(root, 'state.json'), 'utf8')).lastFile).toBe(original);
      else expect(existsSync(join(root, 'state.json'))).toBe(false);
      store.setUi({ theme: 'light' }, 'test');
      const pendingState = JSON.parse(readFileSync(join(root, 'state.json'), 'utf8'));
      expect(pendingState.theme).toBe('light');
      if (remembered) expect(pendingState).toMatchObject({ lastFile: original, retainedSetting: 'keep' });
      else expect(pendingState).not.toHaveProperty('lastFile');
      const added = store.dispatch({ type: 'part.add', moduleId: 'passive.resistor.mrs25-1000', position: [0, 0, 0] }, 'test');
      store.dispatch({ type: 'project.meta', name: 'Recovered work' }, 'test');
      store.flush();
      expect(readFileSync(original)).toEqual(originalBytes);
      expect(existsSync(recovery)).toBe(true);
      expect(JSON.parse(readFileSync(recovery, 'utf8')).project).toMatchObject({ name: 'Recovered work' });
      if (remembered) expect(JSON.parse(readFileSync(join(root, 'state.json'), 'utf8')).retainedSetting).toBe('keep');

      const reopened = new ProjectStore(root);
      expect(reopened.project).toMatchObject({ name: 'Recovered work', parts: [{ id: added.id }] });
      expect(reopened.filePath).toBe(recovery);
      expect(reopened.ui.theme).toBe('light');
      reopened.flush();
      const restarted = new ProjectStore(root);
      expect(restarted.filePath).toBe(recovery);
      expect(restarted.project.id).toBe(reopened.project.id);
      expect(restarted.project.parts[0].id).toBe(added.id);
      restarted.flush();
      expect(readFileSync(original)).toEqual(originalBytes);
    } finally { store?.flush(); diagnostic.mockRestore(); }
  });

  it('does not remember a recovery file until its first successful publication', () => {
    const root = mkdtempSync(join(tmpdir(), 'robot-store-recovery-failure-'));
    const projects = join(root, 'projects');
    mkdirSync(projects);
    const original = join(projects, 'owner-project.rsproj');
    writeFileSync(original, '{invalid');
    const statePath = join(root, 'state.json');
    writeFileSync(statePath, JSON.stringify({ lastFile: original }));
    const diagnostic = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const store = new ProjectStore(root);
    try {
      const recovery = store.filePath;
      store.setUi({ theme: 'light' }, 'test');
      expect(JSON.parse(readFileSync(statePath, 'utf8'))).toMatchObject({ lastFile: original, theme: 'light' });
      // A file where the package's folder has to go: the save fails.
      writeFileSync(dirname(recovery), 'in the way');
      store.dispatch({ type: 'project.meta', name: 'Recovery after failed save' }, 'test');
      store.flush();
      store.setUi({ theme: 'dark' }, 'test');
      expect(JSON.parse(readFileSync(statePath, 'utf8')).lastFile).toBe(original);
      rmSync(dirname(recovery));
      store.flush();
      expect(JSON.parse(readFileSync(statePath, 'utf8')).lastFile).toBe(recovery);
      expect(new ProjectStore(root).project.name).toBe('Recovery after failed save');
      expect(readFileSync(original, 'utf8')).toBe('{invalid');
    } finally { store.flush(); diagnostic.mockRestore(); }
  });
});
