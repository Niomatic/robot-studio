import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { createProject } from '@core/project';
import { DEFAULT_PCB_VIEW } from '@core/pcbView';
import { normalizePcbZone, pcbZoneFillSource } from '@core/pcbZones';
import type { ModuleDef } from '@core/types';
import { boardZoneFillDisplay } from './boardZoneFill';
import { BoardZonesArtwork } from './BoardZonesArtwork';
import { boardFocusBounds } from './boardFocus';

function fixture() {
  const project = createProject('Native contour display');
  const def: ModuleDef = { id: 'test', name: 'Logical terminal', domain: 'electronic', category: 'connector', specs: {}, geometry: { primitives: [] }, pins: [{ id: 'SIG', name: 'Signal', kind: 'passive' }], footprint: { width: 1, height: 1, pads: [], offboardPins: ['SIG'] } };
  project.parts = [{ id: 'J1', name: 'Terminal', moduleId: def.id, boardId: 'PCB1', position: [0, 0, 0], rotation: [0, 0, 0] }];
  project.nets = [{ id: 'GND', name: 'GND', nodes: [{ partId: 'J1', pinId: 'SIG' }] }];
  project.pcb.placements.J1 = { x: 2, y: 2, side: 'top', rotation: 0 };
  project.pcb.zones = [normalizePcbZone({ id: 'ZONE1', name: 'Ground plane', netId: 'GND', layer: 'top', polygon: { outer: [[5, 5], [45, 5], [45, 35], [5, 35]], holes: [[[15, 15], [15, 25], [25, 25], [25, 15]]] } }, project.pcb)];
  const lookup = () => def;
  project.pcb.zoneFill = { engine: 'kicad', version: '10.0.8', source: pcbZoneFillSource(project, lookup, 'PCB1'), zones: [{ zoneId: 'ZONE1', netId: 'GND', layer: 'top', polygons: [structuredClone(project.pcb.zones[0].polygon)] }] };
  return { project, lookup };
}

it('renders supplied current contours with real holes, and marks the last fill out of date after a physical source change', () => {
  const { project, lookup } = fixture(), before = JSON.stringify(project);
  const render = () => { const display = boardZoneFillDisplay(project, lookup, 'PCB1'); return renderToStaticMarkup(<svg><BoardZonesArtwork project={project} view={DEFAULT_PCB_VIEW} fill={display.fill} stale={display.status === 'stale'} scale={10} /></svg>); };
  const current = render();
  expect(current).toContain('data-zone-fill="ZONE1"'); expect(current).toContain('fill-rule="evenodd"');
  expect(current).toContain('M15,15L15,25L25,25L25,15Z'); expect(current).not.toContain('Needs refill');
  expect(JSON.stringify(project)).toBe(before);
  project.pcb.traces.push({ id: 'TR1', netId: 'GND', layer: 'bottom', width: .25, points: [[2, 2], [5, 2]] });
  const stale = render();
  // The regions are rebuilt when asked (brief 158): their last fill stays, hatched as out of date.
  expect(stale).toContain('data-zone-fill="ZONE1"'); expect(stale).toContain('data-zone-stale="ZONE1"'); expect(stale).toContain('data-zone-state="stale"'); expect(stale).toContain('pcb-zone-stale-hatch');
  const hidden = renderToStaticMarkup(<svg><BoardZonesArtwork project={project} view={{ ...DEFAULT_PCB_VIEW, hiddenLayers: ['top'] }} fill={null} scale={10} /></svg>);
  expect(hidden).not.toContain('data-zone="ZONE1"');
});

it('degrades missing library evidence to stale outlines, and focuses the region rather than similarly named tracks', () => {
  const { project } = fixture();
  expect(boardZoneFillDisplay(project, () => undefined, 'PCB1')).toMatchObject({ status: 'stale', fill: null, error: expect.stringContaining('footprint J1') });
  project.pcb.traces.push({ id: 'ZONE1', netId: 'GND', layer: 'top', width: .5, points: [[60, 60], [70, 70]] });
  expect(boardFocusBounds(project, () => undefined, { kind: 'region', id: 'ZONE1' })).toEqual({ x0: 0, y0: 0, x1: 50, y1: 40 });
});
