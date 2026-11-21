import { createProject } from '@core/project';
import { describe, expect, it, vi } from 'vitest';
import { explorerDestination, fileEntry, openExplorerDestination, type ExplorerEntry } from './explorerTargets';
import type { PackageFile } from './treeModel';

const file = (path: string, kind = 'data', extra: Partial<PackageFile> = {}) =>
  fileEntry({ path, kind, title: path, holds: 'project', bytes: 10, ...extra });
const folder = (path: string): ExplorerEntry => ({ kind: 'folder', path, label: path });

describe('Explorer destinations', () => {
  it('opens exactly the source file and the primary PCB shown in the package', () => {
    const project = { ...createProject(), boards: [{ id: 'controller-pcb', name: 'Controller' }, { id: 'power-pcb', name: 'Power' }] };
    const navigation = { openCode: vi.fn(), openPcb: vi.fn(), setWorkspace: vi.fn(), openSchematic: vi.fn(), revealOnSchematic: vi.fn() };
    const source = file('code/_controller/gait/歩.ino', 'code', { controller: 'controller', file: 'gait/歩.ino' });
    openExplorerDestination(explorerDestination(source, project)!, navigation);
    openExplorerDestination(explorerDestination(file('electrical/pcb/board.json', 'pcb'), project)!, navigation);
    expect(navigation.openCode).toHaveBeenCalledWith({ partId: 'controller', path: 'gait/歩.ino', line: 1 });
    expect(navigation.openPcb).toHaveBeenCalledWith('controller-pcb');
  });

  it('uses workspace-specific identities and does not request playback when navigating to Motion', () => {
    const project = createProject();
    expect(explorerDestination(file('electrical/schematic/pictures/control.png', 'picture', { id: 'board:PCB1' }), project))
      .toMatchObject({ kind: 'schematic-board', workspace: 'schematic', boardId: 'PCB1' });
    expect(explorerDestination(file('mechanical/assembly-steps.json'), project)?.workspace).toBe('build');
    expect(explorerDestination(file('mechanical/motions/MO1.json', 'motion', { id: 'MO1' }), project))
      .toEqual({ kind: 'workspace', workspace: 'motion' });
  });

  it('routes nested design folders and leaves assets and unrelated data in Explorer', () => {
    const project = createProject();
    expect(explorerDestination(folder('electrical/pcb'), project)?.workspace).toBe('pcb');
    expect(explorerDestination(folder('electrical/schematic/pictures'), project)?.workspace).toBe('schematic');
    expect(explorerDestination(folder('mechanical/motions'), project)?.workspace).toBe('motion');
    expect(explorerDestination(folder('code/U1/gait'), project)?.workspace).toBe('code');
    expect(explorerDestination(folder('assets/models'), project)).toBeUndefined();
    expect(explorerDestination(file('assets/models/imported.step', 'model'), project)).toBeUndefined();
    expect(explorerDestination(file('settings.json'), project)).toBeUndefined();
    expect(explorerDestination(file('electrical-notes.json'), project)).toBeUndefined();
  });
});
