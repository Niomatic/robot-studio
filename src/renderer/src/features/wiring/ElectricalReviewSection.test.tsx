import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { createProject } from '@core/project';
import type { ModuleDef } from '@core/types';

const modules: Record<string, ModuleDef> = {
  reg5: { id: 'reg5', name: 'Regulator', category: 'power', domain: 'electronic', specs: {}, geometry: { primitives: [] }, pins: [{ id: 'OUT', name: 'OUT', kind: 'power_out', voltage: 5 }, { id: 'GND', name: 'GND', kind: 'ground' }] } as ModuleDef,
  mcu: { id: 'mcu', name: 'Controller', category: 'controller', domain: 'electronic', specs: {}, geometry: { primitives: [] }, pins: [{ id: '3V3', name: '3V3', kind: 'power_in', vmin: 3, vmax: 3.6 }, { id: 'GND', name: 'GND', kind: 'ground' }] } as ModuleDef,
};
const project = createProject('Review');
project.parts = [{ id: 'PS1', name: 'PS1', moduleId: 'reg5', position: [0, 0, 0], rotation: [0, 0, 0] }, { id: 'U1', name: 'U1', moduleId: 'mcu', position: [0, 0, 0], rotation: [0, 0, 0] }];
project.nets = [{ id: 'N1', name: '+5V', nodes: [{ partId: 'PS1', pinId: 'OUT' }, { partId: 'U1', pinId: '3V3' }] }];
const state = { project };
vi.mock('@/state/store', () => ({ useApp: (pick: (s: typeof state) => unknown) => pick(state), useLookup: () => (id: string) => modules[id] }));
const { ElectricalReviewSection } = await import('./ElectricalReviewSection');

it('shows the rails with their voltages and what the review finds, by rule, at the top of the Check panel (brief 196, B)', () => {
  const html = renderToStaticMarkup(<ElectricalReviewSection show={() => {}} />);
  expect(html).toContain('Design review');
  expect(html).toContain('1 error');
  expect(html).toContain('<b>+5V</b>5 V');
  expect(html).toContain('Supply out of range');
  expect(html).toContain('U1.3V3 takes 3–3.6 V; +5V gives 5 V.');
});
