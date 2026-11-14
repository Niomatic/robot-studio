import { expect, it } from 'vitest';
import { routeRequest } from '@core/boardCircuit';
import { ratsnest } from '@core/pcb';
import { electricalFixture, fixtureLookup } from '../../kicad/fixture';
import { locateAutorouter } from './locator';
import { routeNative } from './route';

it('the real headless DSN/SES engine preserves rotated pads/holes and returns connected full-width copper', async (context) => {
  if (!(await locateAutorouter()).available) { context.skip(); return; }
  const project = electricalFixture();
  project.pcb.traces = [];
  project.pcb.holes = [{ id: 'test', at: [30, 20], diameter: 3 }];
  project.pcb.placements[project.parts[1].id].rotation = 30;
  const lookup = fixtureLookup(project), request = routeRequest(project, lookup);
  const result = await routeNative(request);
  expect(result.traces.length).toBeGreaterThan(0);
  project.pcb.traces = result.traces.map((trace, index) => ({ ...trace, id: `T${index}`, netId: project.nets.find((net) => net.name === trace.net)!.id }));
  project.pcb.vias = result.vias.map((via, index) => ({ ...via, id: `V${index}`, netId: project.nets.find((net) => net.name === via.net)!.id }));
  expect(ratsnest(project, lookup)).toEqual([]);
  expect(result.traces.every((trace) => trace.width >= request.nets.find((net) => net.name === trace.net)!.width)).toBe(true);
}, 60000);
