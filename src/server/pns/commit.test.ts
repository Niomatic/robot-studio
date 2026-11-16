import { expect, it } from 'vitest';
import { electricalFixture, fixtureLookup } from '../kicad/fixture';
import { unfulfilledPadIntent } from './commit';

it('accepts a real through-via bridge to an inner-layer target and rejects a missing transition', () => {
  const project = electricalFixture(), netId = project.nets[0].id, lookup = fixtureLookup(project);
  project.pcb.stackup = { copperLayers: 4, thickness: 1.6 };
  project.pcb.traces = [
    { id: 'top', netId, layer: 'top', width: .25, points: [[20, 20], [30, 20]] },
    { id: 'inner', netId, layer: 'inner2', width: .25, points: [[30, 20], [40, 20]] },
  ];
  project.pcb.vias = [{ id: 'through', netId, at: [30, 20], diameter: .8, drill: .4 }];
  const intent = { fromPad: `${project.parts[0].id}.SIG`, toPad: `${project.parts[1].id}.SIG` };
  expect(unfulfilledPadIntent(project, lookup, netId, intent)).toEqual([]);
  project.pcb.vias = [];
  expect(unfulfilledPadIntent(project, lookup, netId, intent)).toMatchObject([{ kind: 'pns_endpoint', at: [40, 20] }]);
});
