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
  it('keeps one current layer, followed by the layer routed on or drawn on unless the change names another (brief 162)', () => {
    const project = fixture();
    let view = pcbViewState(project);
    expect(view.currentLayer).toBe('top');
    view = pcbViewState(project, view, { activeLayer: 'inner1' });
    expect([view.currentLayer, view.activeLayer]).toEqual(['inner1', 'inner1']);
    view = pcbViewState(project, view, { graphicLayer: 'bottom-mask' });
    expect([view.currentLayer, view.activeLayer]).toEqual(['bottom-mask', 'inner1']);
    view = pcbViewState(project, view, { currentLayer: 'outline' });
    expect(view.currentLayer).toBe('outline');
    view = pcbViewState(project, view, { currentLayer: 'bottom' });
    expect([view.currentLayer, view.activeLayer]).toEqual(['bottom', 'bottom']);
    view = pcbViewState(project, view, { currentLayer: 'top-silk' });
    expect([view.currentLayer, view.graphicLayer, view.activeLayer]).toEqual(['top-silk', 'top-silk', 'bottom']);
    expect(() => pcbViewState(project, view, { currentLayer: 'inner7' as never })).toThrow(/current layer/);
    expect(pcbViewState(project, view, { realistic: true }).realistic).toBe(true);
    expect(() => pcbViewState(project, view, { realistic: 'yes' as never })).toThrow(/realistic must be a boolean/);
    // A copper layer the board no longer has gives way to the layer routed on.
    expect(pcbViewState(project, { ...view, currentLayer: 'inner6' }).currentLayer).toBe('bottom');
  });

  it('shares optional region tools and clears selection on a board switch or removal', () => {
    const project = fixture(), polygon = { outer: [[1, 1], [4, 1], [4, 4], [1, 4]] as [number, number][], holes: [] };
    project.pcb.keepouts = [{ id: 'K1', name: 'Mount', layers: ['top'], polygon, tracks: true, vias: true, pads: false, pours: true }];
    const selectedRegion = { kind: 'keepout' as const, id: 'K1' };
    const view = pcbViewState(project, undefined, { zoneTool: 'pour', zonesPanel: true, selectedRegion });
    expect(view).toMatchObject({ zoneTool: 'pour', zonesPanel: true, selectedRegion });
    expect(pcbViewState(project, view, undefined, 'PCB2').selectedRegion).toBeNull();
    expect(() => pcbViewState(project, view, { selectedRegion: { kind: 'zone', id: 'K1' } })).toThrow(/region on the current PCB/);
    project.pcb.keepouts = [];
    expect(pcbViewState(project, view).selectedRegion).toBeNull();
    for (const patch of [{ zoneTool: 'circle' }, { zonesPanel: 'yes' }, { selectedRegion: { kind: 'zone', id: 'K1', extra: true } }]) expect(() => pcbViewState(project, view, patch as Partial<PcbViewSettings>)).toThrow();
  });
  it('keeps native routing and tuning preferences local to actual saved pairs', () => {
    const project = fixture();
    project.pcb.routing = { pairs: [{ id: 'DP1', name: 'Control', positiveNetId: 'N1', negativeNetId: 'N3', width: .25, gap: .2, viaGap: .3 }], lengthTargets: [], pairTargets: [] };
    const view = pcbViewState(project, undefined, { routeOperation: 'tune-skew', routePairId: 'DP1', routeTarget: -.5, routeTolerance: .05, routeSpacing: .8 });
    expect(view).toMatchObject({ routeOperation: 'tune-skew', routePairId: 'DP1', routeTarget: -.5, routeTolerance: .05, routeSpacing: .8 });
    expect(pcbViewState(project, view, undefined, 'PCB2').routePairId).toBeNull();
    for (const patch of [{ routeOperation: 'automatic' }, { routePairId: 'missing' }, { routeTarget: NaN }, { routeSpacing: 0 }, { routeMaxAmplitude: Infinity }]) expect(() => pcbViewState(project, undefined, patch as Partial<PcbViewSettings>)).toThrow();
  });
  it('validates routing preferences and clips the via target to the selected stack', () => {
    const project = fixture();
    const view = pcbViewState(project, undefined, { routeMode: 'orthogonal', routeWidth: .4, routeGrid: 1.27, routeViaLayer: 'inner1', routeAlternate: true, routeBehavior: 'walkaround' });
    expect(view).toMatchObject({ routeMode: 'orthogonal', routeWidth: .4, routeGrid: 1.27, routeViaLayer: 'inner1', routeAlternate: true });
    expect(pcbViewState(project, view, undefined, 'PCB2').routeViaLayer).toBe('bottom');
    expect(pcbViewState(project, view, { activeLayer: 'inner1' }).routeViaLayer).not.toBe('inner1');
    for (const patch of [{ routeMode: 'shove' }, { routeWidth: 0 }, { routeWidth: Infinity }, { routeGrid: 0 }, { routeGrid: NaN }, { routeViaLayer: 'inner4' }, { routeAlternate: 'yes' }]) expect(() => pcbViewState(project, undefined, patch as Partial<PcbViewSettings>)).toThrow();
    expect(pcbViewState(project, view, { routeWidth: null }).routeWidth).toBeNull();
    expect(pcbViewState(project, view, undefined, 'PCB2').routeBehavior).toBe('walkaround');
    expect(() => pcbViewState(project, view, { routeBehavior: 'autoroute' } as unknown as Partial<PcbViewSettings>)).toThrow(/route behavior/);
  });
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

  it('keeps the selection filter as the kinds a click does not pick, in order, once each', () => {
    const project = fixture();
    expect(pcbViewState(project).unpickable).toEqual([]);
    expect(pcbViewState(project, undefined, { unpickable: ['tracks', 'components', 'tracks'] }).unpickable).toEqual(['components', 'tracks']);
    expect(() => pcbViewState(project, undefined, { unpickable: ['wires' as never] })).toThrow(/does not pick must be among/);
    // A view saved before the filter existed picks every kind.
    expect(pcbViewState(project, { unpickable: undefined as never }).unpickable).toEqual([]);
  });
});
