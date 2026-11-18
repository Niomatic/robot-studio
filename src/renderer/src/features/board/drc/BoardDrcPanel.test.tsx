import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import type { PcbDrcResult } from '@core/pcbDrc';
import { createProject } from '@core/project';
import { PCB_ZONE_DEFAULTS } from '@core/pcbZones';
import { BoardDrcPanel } from './BoardDrcPanel';
import { RegionDetails } from '../details/RegionDetails';
import type { BoardZonesController } from '../useBoardZones';

const noop = () => undefined;
const result: PcbDrcResult & { stale: boolean } = {
  projectId: 'P', boardId: 'PCB1', key: 'k', ranAt: Date.now(), ms: 4200, rebuilt: true, engine: 'kicad', version: '10.0.8', stale: false,
  violations: [
    { id: '1', rule: 'clearance', severity: 'error', message: 'Clearance violation (clearance 0.2000 mm; actual 0.1500 mm)', excluded: false, nets: [], parts: [], items: [{ description: 'Track [GND] on F.Cu', kind: 'track', at: [1, 1] }, { description: 'Pad 1 [SDA] of U1 on F.Cu', kind: 'pad', at: [2, 1] }] },
    { id: '2', rule: 'silk_overlap', severity: 'warning', message: 'Silkscreen overlap', excluded: false, nets: [], parts: [], items: [] },
    { id: '3', rule: 'clearance', severity: 'error', message: 'Excluded', excluded: true, nets: [], parts: [], items: [] },
  ],
};

it('lists the rule check by rule with its counts, errors first, and says when it is out of date (brief 158)', () => {
  const html = renderToStaticMarkup(<BoardDrcPanel result={result} live={[]} running={null} filter={{ errors: true, warnings: true, board: true }} setFilter={noop} selected="1" pick={noop} pickLive={noop} run={noop} close={noop} />);
  expect(html).toContain('Rule check'); expect(html).toContain('<b>1</b><span>Errors</span>'); expect(html).toContain('<b>1</b><span>Warnings</span>');
  expect(html.indexOf('Clearance')).toBeLessThan(html.indexOf('Silkscreen overlap'));
  expect(html).toContain('clearance 0.2 mm; actual 0.15 mm'); expect(html).toContain('regions rebuilt first'); expect(html).not.toContain('Excluded');
  expect(renderToStaticMarkup(<BoardDrcPanel result={{ ...result, stale: true }} live={[]} running={null} filter={{ errors: true, warnings: true, board: true }} setFilter={noop} selected={null} pick={noop} pickLive={noop} run={noop} close={noop} />)).toContain('The board changed since this check');
  expect(renderToStaticMarkup(<BoardDrcPanel result={null} live={[]} running={null} filter={{ errors: true, warnings: true, board: true }} setFilter={noop} selected={null} pick={noop} pickLive={noop} run={noop} close={noop} />)).toContain('Run rule check');
});

it('opens a pour\'s whole properties: its picture, its connection to pads, its fill (brief 158)', () => {
  const project = createProject('Region');
  project.nets = [{ id: 'N1', name: 'GND', nodes: [] }];
  const zone = { id: 'Z1', name: 'Ground pour', netId: 'N1', layer: 'top' as const, polygon: { outer: [[1, 1], [20, 1], [20, 20], [1, 20]] as [number, number][], holes: [] }, ...PCB_ZONE_DEFAULTS };
  const zones = { selected: { kind: 'zone', value: zone }, draft: null, saving: false, error: '', edit: noop, finish: noop, cancel: noop, toggleLock: noop, remove: noop } as unknown as BoardZonesController;
  const html = renderToStaticMarkup(<RegionDetails project={project} zones={zones} status="stale" fill={{ source: 'x', engine: 'kicad', version: '10.0.8', zones: [{ zoneId: 'Z1', netId: 'N1', layer: 'top', polygons: [zone.polygon] }] }} close={noop} rebuild={noop} editBoundary={noop} addCutout={noop} />);
  expect(html).toContain('Region properties'); expect(html).toContain('Copper pour · GND · Top');
  expect(html).toContain('Out of date'); expect(html).toContain('Rebuild regions');
  for (const tab of ['Overview', 'Clearance', 'Fill']) expect(html).toContain(tab);
});
