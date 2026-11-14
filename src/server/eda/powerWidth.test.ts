import { expect, it } from 'vitest';
import { routeRequest } from '@core/boardCircuit';
import { electricalFixture, fixtureLookup } from '../kicad/fixture';
import { localEda } from './Eda';
import { locateAutorouter } from './freerouting/locator';

it('the real local engine routes the requested power width rather than its signal default', async (context) => {
  if (!(await locateAutorouter()).available) { context.skip(); return; }
  const project = electricalFixture();
  project.customModules[0].pins![0].kind = 'power_in';
  project.pcb.rules = { signalWidth: .25, powerWidth: 1.5 };
  const request = routeRequest(project, fixtureLookup(project));
  const result = await localEda.route(request);
  expect(result.traces.length).toBeGreaterThan(0);
  expect(result.traces.every((trace) => trace.width >= 1.5)).toBe(true);
}, 30_000);
