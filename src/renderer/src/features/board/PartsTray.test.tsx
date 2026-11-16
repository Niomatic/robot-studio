import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { createProject } from '@core/project';
import type { ModuleDef } from '@core/types';
import { PartsTray } from './PartsTray';

it('marks only locked placements with a compact accessible icon while retaining selection and placement controls', () => {
  const project = createProject();
  project.parts = ['J1', 'J2', 'J3'].map((id) => ({ id, name: id, moduleId: 'header', position: [0, 0, 0], rotation: [0, 0, 0] }));
  project.pcb.placements = { J1: { x: 10, y: 10, rotation: 90, side: 'top', locked: true }, J2: { x: 30, y: 10, rotation: 0, side: 'bottom' } };
  const module: ModuleDef = { id: 'header', name: 'Header', category: 'connector', domain: 'electronic', specs: {}, geometry: { primitives: [] }, pins: [{ id: '1', name: '1', kind: 'passive' }] };
  const props = { parts: project.parts, pcb: project.pcb, lookup: () => module, selection: ['J1'], onPick() {}, onPlace() {}, onSchematic() {}, onFocus() {} };
  const markup = renderToStaticMarkup(<PartsTray {...props} />);
  expect(markup.match(/aria-label="Position locked"/g)).toHaveLength(1);
  expect(markup).toContain('<title>Position locked</title>');
  expect(markup).toContain('aria-pressed="true"');
  expect(markup).toContain('Focus component J1');
  expect(markup).toContain('>Place</button>');
  project.pcb.placements.J1.locked = false;
  expect(renderToStaticMarkup(<PartsTray {...props} />)).not.toContain('Position locked');
});
