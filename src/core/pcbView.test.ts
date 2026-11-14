import { describe, expect, it } from 'vitest';
import { emptyBoardLayout } from './boards';
import { DEFAULT_PCB_VIEW, pcbViewState, type PcbViewSettings } from './pcbView';
import { createProject } from './project';

function fixture() {
  const project = createProject('PCB view');
  project.boards = [{ id: 'PCB1', name: 'Control' }, { id: 'PCB2', name: 'Sensors', pcb: emptyBoardLayout() }];
  project.pcb.stackup = { copperLayers: 4, thickness: 1.6 };
  project.parts = ['PCB1', 'PCB2'].map((boardId, i) => ({ id: `J${i + 1}`, name: `Header ${i + 1}`, moduleId: 'test.header', boardId, position: [0, 0, 0], rotation: [0, 0, 0] }));
  project.nets = [
    { id: 'N1', name: 'CONTROL', nodes: [{ partId: 'J1', pinId: '1' }] },
    { id: 'N2', name: 'SENSOR', nodes: [{ partId: 'J2', pinId: '1' }] },
    { id: 'N3', name: 'BUS', nodes: [{ partId: 'J1', pinId: '2' }, { partId: 'J2', pinId: '2' }] },
  ];
  return project;
}

describe('PCB drawing preferences', () => {
  it('fills older view state with quiet defaults without changing project data', () => {
    const project = fixture(), before = structuredClone(project);
    const legacy = { mode: '3d' as const, activeLayer: 'inner1' as const, hiddenLayers: ['bottom' as const], xray: true };
    expect(pcbViewState(project)).toEqual(DEFAULT_PCB_VIEW);
    expect(pcbViewState(project, legacy)).toMatchObject({ ...legacy, focusedNetId: null, singleLayer: false, showPadLabels: false });
    expect(project).toEqual(before);
  });

  it('shares net focus and layer/pad display preferences while preserving unrelated view fields', () => {
    const project = fixture();
    const view = pcbViewState(project, { mode: '3d', xray: true }, { focusedNetId: 'N1', singleLayer: true, showPadLabels: true });
    expect(view).toMatchObject({ mode: '3d', xray: true, focusedNetId: 'N1', singleLayer: true, showPadLabels: true });
    expect(pcbViewState(project, view, { focusedNetId: null })).toMatchObject({ focusedNetId: null, singleLayer: true, showPadLabels: true });
  });

  it('clips layers and local net focus on a board switch but retains a shared net', () => {
    const project = fixture();
    const local = pcbViewState(project, undefined, { focusedNetId: 'N1', activeLayer: 'inner1', hiddenLayers: ['inner2'], singleLayer: true });
    expect(pcbViewState(project, local, undefined, 'PCB2')).toMatchObject({ focusedNetId: null, activeLayer: 'top', hiddenLayers: [], singleLayer: true });
    const shared = pcbViewState(project, undefined, { focusedNetId: 'N3' });
    expect(pcbViewState(project, shared, undefined, 'PCB2').focusedNetId).toBe('N3');
    expect(pcbViewState(project, undefined, { focusedNetId: 'N2' }, 'PCB2').focusedNetId).toBe('N2');
  });

  it('rejects malformed and cross-board focus patches rather than silently selecting another net', () => {
    const project = fixture();
    for (const focusedNetId of ['N2', 'missing', '', 'CONTROL', 1, false, [], {}]) {
      expect(() => pcbViewState(project, undefined, { focusedNetId } as Partial<PcbViewSettings>)).toThrow(/net ID on this board or null/);
    }
    for (const key of ['singleLayer', 'showPadLabels'] as const) {
      for (const value of ['true', 1, null, [], {}]) expect(() => pcbViewState(project, undefined, { [key]: value } as Partial<PcbViewSettings>)).toThrow(/boolean/);
    }
    expect(() => pcbViewState(project, undefined, { focusNet: 'N1' } as Partial<PcbViewSettings>)).toThrow(/unsupported/);
  });

  it('clears stale focus after net removal or board membership changes without an explicit focus patch', () => {
    const project = fixture(), view = pcbViewState(project, undefined, { focusedNetId: 'N1' });
    project.nets = project.nets.filter((net) => net.id !== 'N1');
    expect(pcbViewState(project, view).focusedNetId).toBeNull();
    expect(pcbViewState(project, view, { showPadLabels: true })).toMatchObject({ focusedNetId: null, showPadLabels: true });
    expect(() => pcbViewState(project, view, { focusedNetId: 'N1' })).toThrow(/net ID on this board or null/);
    const shared = pcbViewState(project, undefined, { focusedNetId: 'N3' });
    project.parts[0].boardId = 'PCB2';
    expect(pcbViewState(project, shared).focusedNetId).toBeNull();
    expect(shared.focusedNetId).toBe('N3');
  });
});
