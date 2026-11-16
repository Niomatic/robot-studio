import { expect, it } from 'vitest';
import { boardCircuit } from '@core/boardCircuit';
import { geometryFindings } from './geometryFindings';
import { localEda } from './Eda';
import { electricalFixture, fixtureLookup } from '../kicad/fixture';

it('identifies the same physical failure after generated IDs change and distinguishes another failure at the same marker', () => {
  const trace = (id: string, width: number) => ({ type: 'pcb_trace', pcb_trace_id: id, source_trace_id: `source_${id}`, route: [{ route_type: 'wire', x: 0, y: 0, width, layer: 'top', start_pcb_port_id: `port_${id}` }, { route_type: 'wire', x: 10, y: 0, width, layer: 'top' }] });
  const oldTrace = trace('tr_TR1', .25), renamed = trace('tr_TR99', .25);
  const fault = (id: string) => ({ type: 'pcb_trace_error', pcb_trace_error_id: `overlap_${id}`, pcb_trace_id: id, center: { x: 5, y: 0 }, message: `${id} violates clearance` });
  const previous = geometryFindings([fault('tr_TR1')], [oldTrace], { width: 100, height: 80 })[0];
  const current = geometryFindings([fault('tr_TR99')], [renamed], { width: 100, height: 80 })[0];
  expect(current.identity).toBe(previous.identity);
  expect(current.at).toEqual([55, 40]);
  const different = geometryFindings([fault('tr_TR99')], [trace('tr_TR99', .5)], { width: 100, height: 80 })[0];
  expect(different.identity).not.toBe(current.identity);
});

it('runs upstream via copper-to-board-edge checks in both full DRC and incremental preflight', async () => {
  const project = electricalFixture(), lookup = fixtureLookup(project);
  project.pcb.vias = [{ id: 'VI1', netId: project.nets[0].id, at: [.7, 20], drill: .4, diameter: .8 }];
  const circuit = () => boardCircuit(project, lookup);
  const full = await localEda.check(circuit(), project.pcb);
  expect(full).toContainEqual(expect.objectContaining({ at: [.7, 20], message: expect.stringMatching(/copper-to-board-edge/) }));
  expect(await localEda.checkGeometry(circuit(), project.pcb)).toContainEqual(expect.objectContaining({ at: [.7, 20] }));
});
