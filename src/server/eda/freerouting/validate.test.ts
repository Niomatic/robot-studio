import { expect, it } from 'vitest';
import { validateNativeDrc, validateRoute } from './validate';
import { electricalFixture, fixtureLookup } from '../../kicad/fixture';
import { routeRequest } from '@core/boardCircuit';
import { requestBoard } from './requestBoard';

it('requires a complete native DRC report and rejects excluded findings too', () => {
  const clean = { kicad_version: '10.0.8', coordinate_units: 'mm', violations: [], unconnected_items: [], schematic_parity: [] };
  expect(() => validateNativeDrc(JSON.stringify(clean))).not.toThrow();
  for (const key of ['violations', 'unconnected_items', 'schematic_parity', 'kicad_version']) {
    const broken: Record<string, unknown> = { ...clean }; delete broken[key];
    expect(() => validateNativeDrc(JSON.stringify(broken))).toThrow();
  }
  expect(() => validateNativeDrc(JSON.stringify({ ...clean, violations: [{ type: 'clearance', description: 'Real excluded failure', severity: 'error', items: [], excluded: true }] }))).toThrow('No copper was stored');
});

it('rejects malformed single-pad constraint membership and never treats an obstacle net as routed output', async () => {
  const project = electricalFixture(), request = routeRequest(project, fixtureLookup(project));
  request.singlePadNets = [{ ...request.nets[0], name: 'FOREIGN' }];
  await expect(requestBoard(request)).rejects.toThrow(/exactly one physical contact/);
  request.singlePadNets[0].nodes = ['missing.contact'];
  await expect(requestBoard(request)).rejects.toThrow(/missing or assigned more than once/);
  expect(() => validateRoute({ traces: [{ net: 'FOREIGN', layer: 'top', width: .25, points: [[20, 20], [40, 20]] }], vias: [] }, request, 0)).toThrow(/unknown net/);
});

it('rejects undersized copper, unknown nets/layers and invalid coordinates before publication', () => {
  const project = electricalFixture(), request = routeRequest(project, fixtureLookup(project));
  const trace = { net: 'SIGNAL', layer: 'top', width: .25, points: [[20, 20], [40, 20]] };
  expect(validateRoute({ traces: [trace], vias: [] }, request, 10).ms).toBe(10);
  for (const patch of [{ width: .2 }, { net: 'OTHER' }, { layer: 'inner4' }, { points: [[20, 20], [Infinity, 20]] }]) expect(() => validateRoute({ traces: [{ ...trace, ...patch }], vias: [] }, request, 0)).toThrow();
});
