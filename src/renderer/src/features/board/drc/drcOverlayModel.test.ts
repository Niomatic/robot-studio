import { expect, it } from 'vitest';
import type { PcbDrcViolation } from '@core/pcbDrc';
import type { PcbPad } from '@core/pcb';
import { createProject } from '@core/project';
import { violationCopper } from '@core/pcbDrcCopper';
import { shownViolations, violationBox, violationSpot } from './drcOverlayModel';

function board() {
  const project = createProject('DRC overlay');
  project.nets = [{ id: 'N1', name: 'GND', nodes: [] }, { id: 'N2', name: 'SDA', nodes: [] }];
  project.pcb.traces = [
    { id: 'T1', netId: 'N1', layer: 'top', width: .3, points: [[0, 10], [20, 10]] },
    { id: 'T2', netId: 'N2', layer: 'top', width: .3, points: [[5, 10.4], [5, 30]] },
    { id: 'T3', netId: 'N2', layer: 'bottom', width: .3, points: [[0, 10], [20, 10]] },
  ];
  project.pcb.vias = [{ id: 'V1', netId: 'N2', at: [30, 30], drill: .4, diameter: .8 }];
  const pads: PcbPad[] = [{ key: 'U1.1', number: '1', partId: 'U1', pinId: '1', name: '1', side: 'top', x: 40, y: 10, size: [1, 1], drill: 0, shape: 'rect', rotation: 0, netId: 'N1', net: 'GND' }];
  return { project, pads };
}
const clearance: PcbDrcViolation = { id: '1', rule: 'clearance', severity: 'error', message: 'Clearance violation (clearance 0.2000 mm; actual 0.1000 mm)', excluded: false, nets: ['N1', 'N2'], parts: [], items: [
  { description: 'Track [GND] on F.Cu, length 20.0000 mm', kind: 'track', at: [0, 10] },
  { description: 'Track [SDA] on F.Cu, length 19.6000 mm', kind: 'track', at: [5, 30] },
] };

it('finds the copper a violation names: by where it is, its net and its layer (brief 158)', () => {
  const { project, pads } = board();
  expect(violationCopper(project, pads, clearance)).toEqual({ traces: ['T1', 'T2'], vias: [], pads: [] });
  const via = { ...clearance, items: [{ description: 'Via [SDA] on F.Cu - B.Cu', kind: 'via' as const, at: [30.1, 30] as [number, number] }, { description: 'Pad 1 [GND] of U1 on F.Cu', kind: 'pad' as const, at: [40, 10] as [number, number] }] };
  expect(violationCopper(project, pads, via)).toEqual({ traces: [], vias: ['V1'], pads: ['U1.1'] });
  // The layer an item names decides between copper that lies on top of each other.
  expect(violationCopper(project, pads, { ...clearance, items: [{ description: 'Track [SDA] on B.Cu', kind: 'track', at: [10, 10] }] }).traces).toEqual(['T3']);
});

it('marks a violation where its two items come closest, not at KiCad\'s anchors', () => {
  const { project, pads } = board(), [x, y] = violationSpot(project, pads, clearance);
  expect(x).toBeCloseTo(5); expect(y).toBeCloseTo(10.2);
  const box = violationBox(project, pads, clearance)!;
  expect(box[0]).toBeLessThanOrEqual(5); expect(box[2]).toBeGreaterThanOrEqual(5); expect(box[3] - box[1]).toBeLessThanOrEqual(24);
});

it('shows errors and warnings as chosen, never what KiCad was told to exclude', () => {
  const warning = { ...clearance, id: '2', severity: 'warning' as const }, excluded = { ...clearance, id: '3', excluded: true };
  expect(shownViolations([clearance, warning, excluded], { errors: true, warnings: true }).map((item) => item.id)).toEqual(['1', '2']);
  expect(shownViolations([clearance, warning], { errors: false, warnings: true }).map((item) => item.id)).toEqual(['2']);
});
