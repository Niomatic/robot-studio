import { expect, it } from 'vitest';
import { boardCircuit, routeRequest } from '@core/boardCircuit';
import { ratsnest } from '@core/pcb';
import { electricalFixture, fixtureLookup } from '../kicad/fixture';
import { localEda } from './Eda';
import { locateAutorouter } from './freerouting/locator';

it('the real local router joins every physical alias pad and avoids actual module mounting holes', async (context) => {
  if (!(await locateAutorouter()).available) { context.skip(); return; }
  const project = electricalFixture(), def = project.customModules[0];
  def.footprint = { width: 12, height: 10, pads: [
    { number: 'JP3.1', pinId: 'SIG', at: [0, 0], size: [1.8, 1.8], drill: 1.02, shape: 'rect' },
    { number: 'JP3.2', pinId: 'SIG', at: [0, 4], size: [2, 1.8], drill: 1.02, shape: 'oval' },
    { number: '3', pinId: 'NC', at: [5, 0], size: [1.8, 1.8], drill: 1.02, shape: 'circle' },
  ], holes: [{ id: 'mount', at: [5, 4], diameter: 2.5 }], provenance: { manufacturer: 'Test fixture', mpn: 'Fixture only', revision: '1', url: 'https://example.com/test-fixture' } };
  project.pcb.traces = [];
  const lookup = fixtureLookup(project), request = routeRequest(project, lookup);
  expect(request.nets[0].nodes).toEqual(project.parts.flatMap((part) => [`${part.id}.JP3.1`, `${part.id}.JP3.2`]));
  expect(request.holes).toHaveLength(2);
  const routed = await localEda.route(request);
  expect(routed.traces.length).toBeGreaterThan(0);
  project.pcb.traces = routed.traces.map((trace, index) => ({ id: `T${index}`, netId: project.nets.find((net) => net.name === trace.net)!.id, points: trace.points, width: trace.width, layer: trace.layer }));
  project.pcb.vias = routed.vias.map((via, index) => ({ id: `V${index}`, netId: project.nets.find((net) => net.name === via.net)!.id, at: via.at, drill: via.drill, diameter: via.diameter }));
  expect(ratsnest(project, lookup)).toEqual([]);
  expect(await localEda.check(boardCircuit(project, lookup), project.pcb)).toEqual([]);
}, 30_000);
