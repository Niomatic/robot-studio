import { expect, it } from 'vitest';
import { DEFAULT_PCB_VIEW } from '@core/pcbView';
import { normalizePcbKeepout, normalizePcbZone } from '@core/pcbZones';
import { createProject } from '@core/project';
import { boardMenu } from './boardMenu';
import { regionAt, regionsAt } from './boardRegionPick';
import { measure, measurePoint } from './measureModel';

function board() {
  const project = createProject('Pick');
  project.nets = [{ id: 'N1', name: 'GND', nodes: [] }];
  const square = (x: number, y: number, s: number) => ({ outer: [[x, y], [x + s, y], [x + s, y + s], [x, y + s]] as [number, number][], holes: [] });
  project.pcb.zones = [
    normalizePcbZone({ id: 'TOP', netId: 'N1', layer: 'top', polygon: square(0, 0, 50) }, project.pcb),
    normalizePcbZone({ id: 'BOTTOM', netId: 'N1', layer: 'bottom', polygon: square(0, 0, 50) }, project.pcb),
  ];
  project.pcb.keepouts = [normalizePcbKeepout({ id: 'KO', layers: ['top'], polygon: square(10, 10, 5) }, project.pcb)];
  return project;
}

it('picks a region by its area, the active layer\'s first, and cycles through what lies under a point (brief 159)', () => {
  const project = board(), view = { ...DEFAULT_PCB_VIEW, activeLayer: 'top' as const };
  expect(regionsAt(project, view, [12, 12]).map((item) => item.id)).toEqual(['TOP', 'KO', 'BOTTOM']);
  expect(regionAt(project, view, [30, 30])).toEqual({ kind: 'zone', id: 'TOP' });
  expect(regionAt(project, { ...view, activeLayer: 'bottom' }, [30, 30])).toEqual({ kind: 'zone', id: 'BOTTOM' });
  expect(regionAt(project, { ...view, selectedRegion: { kind: 'zone', id: 'TOP' } }, [12, 12], true)).toEqual({ kind: 'keepout', id: 'KO' });
  expect(regionAt(project, { ...view, hiddenLayers: ['top', 'bottom'] }, [30, 30])).toBeNull();
  expect(regionAt(project, view, [80, 80])).toBeNull();
});

it('measures between the centres of what it catches', () => {
  const project = createProject('Measure');
  project.pcb.vias = [{ id: 'V1', netId: 'N1', at: [10, 10], drill: .4, diameter: .8 }];
  expect(measurePoint(project, [], [{ id: 'MH1', at: [30, 10], diameter: 3.4 }], [29.2, 10.6], .5)).toEqual({ at: [30, 10], on: 'MH1' });
  expect(measurePoint(project, [], [], [10.2, 10.1], .5)).toEqual({ at: [10, 10], on: 'V1' });
  expect(measurePoint(project, [], [], [20, 20], .5)).toEqual({ at: [20, 20] });
  const { distance, dx, dy, angle } = measure([10, 10], [13, 6]);
  expect([distance, dx, dy, angle]).toEqual([5, 3, -4, expect.closeTo(53.13, 2)]);
});

it('adds what a board has and a schematic need not, from the right-click of the empty board', () => {
  const noop = () => undefined, act = { properties: noop, focus: noop, rotate: noop, flip: noop, remove: noop, schematic: noop, robot: noop, fit: noop, setup: noop };
  const add = { pour: noop, keepout: noop, via: noop, hole: noop, testPoint: noop, text: noop, opening: noop, dimension: noop, route: noop, measure: noop };
  const empty = boardMenu({ board: 'PCB1', part: null, copper: null, open: false, empty: true, can: { via: true, pour: true } }, { ...act, add });
  expect(empty.items.filter((item) => item !== 'separator').map((item) => (item as { label: string }).label)).toEqual(expect.arrayContaining(['Add copper pour here', 'Add keepout here', 'Add via here…', 'Add mounting hole here…', 'Add test point here…', 'Add text here', 'Add dimension from here', 'Measure from here']));
  const region = boardMenu({ board: 'PCB1', part: null, copper: null, open: false, region: { kind: 'zone', id: 'Z', name: 'GND plane', locked: false, stale: true } }, { ...act, region: { properties: noop, editOutline: noop, addCutout: noop, lock: noop, rebuild: noop, remove: noop } });
  expect(region.title).toBe('Copper pour · GND plane');
  expect(region.items.filter((item) => item !== 'separator').map((item) => (item as { label: string }).label)).toEqual(['Properties', 'Edit outline', 'Add cutout', 'Rebuild regions', 'Lock', 'Delete']);
});

it('selects the components a box takes: wholly inside left to right, touched right to left (brief 159)', async () => {
  const { partsInBox } = await import('./boardBoxSelect');
  const { applyCommand } = await import('@core/commands');
  const { makeLookup } = await import('@core/project');
  const def = { id: 'test.block', name: 'Block', domain: 'electronic', category: 'connector', specs: {}, geometry: { primitives: [] }, pins: [{ id: '1', name: '1', kind: 'passive', pos: [0, 0] }], footprint: { width: 4, height: 2, pads: [{ number: '1', pinId: '1', at: [0, 0], size: [1, 1], drill: 0, shape: 'rect' }], courtyard: [[-2, -1], [2, -1], [2, 1], [-2, 1]] } } as never;
  let project = createProject('Box');
  const lookup = makeLookup(project, () => def);
  for (const x of [10, 30]) {
    project = applyCommand(project, { type: 'part.add', moduleId: 'test.block' } as never, lookup).project;
    project = applyCommand(project, { type: 'pcb.place', partId: project.parts.at(-1)!.id, x, y: 10 } as never, lookup).project;
  }
  const [a, b] = project.parts.map((part) => part.id);
  expect(partsInBox(project, lookup, [5, 5], [20, 15])).toEqual([a]);
  expect(partsInBox(project, lookup, [5, 5], [29, 15])).toEqual([a]);
  expect(partsInBox(project, lookup, [29, 15], [5, 5])).toEqual([a, b]);
});
