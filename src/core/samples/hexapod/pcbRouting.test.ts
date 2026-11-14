import { expect, it } from 'vitest';
import type { RouteRequest } from '../../boardCircuit';
import reference from './pcbRouting.json';
import { h1ReferenceRouting } from './pcbRouting';

it('reuses checked sample copper only for the complete matching physical request', () => {
  const request = structuredClone(reference.request) as unknown as RouteRequest;
  const result = h1ReferenceRouting(request)!;
  expect(result.traces.length).toBeGreaterThan(0);
  result.traces[0].points[0][0] += 1;
  expect(h1ReferenceRouting(request)!.traces).not.toEqual(result.traces);
  for (const change of [
    (r: RouteRequest) => { r.parts[0].pads[0].x += .01; },
    (r: RouteRequest) => { r.parts[0].pads[0].drill! += .01; },
    (r: RouteRequest) => { r.parts[0].courtyard![0][0] += .01; },
    (r: RouteRequest) => { r.holes![0].diameter += .01; },
    (r: RouteRequest) => { r.nets[0].width += .01; },
    (r: RouteRequest) => { r.nets[0].nodes.pop(); },
    (r: RouteRequest) => { r.rules.clearance += .01; },
  ]) {
    const altered = structuredClone(request); change(altered);
    expect(h1ReferenceRouting(altered)).toBeNull();
  }
});
