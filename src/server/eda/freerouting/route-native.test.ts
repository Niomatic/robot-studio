import { expect, it } from 'vitest';
import { routeRequest } from '@core/boardCircuit';
import { ratsnest } from '@core/pcb';
import { normalizePcbKeepout } from '@core/pcbZones';
import { normalizePcbNetClasses } from '@core/pcbNetClasses';
import { electricalFixture, fixtureLookup } from '../../kicad/fixture';
import { locateAutorouter } from './locator';
import { routeNative } from './route';

it('the real headless DSN/SES engine preserves rotated pads/holes and returns connected full-width copper', async (context) => {
  if (!(await locateAutorouter()).available) { context.skip(); return; }
  const project = electricalFixture();
  project.customModules[0].footprint = {
    width: 8, height: 8,
    pads: [{ number: '1', pinId: 'SIG', at: [0, 0], size: [1.8, 1.8], drill: .8, shape: 'circle' }, { number: '2', pinId: 'NC', at: [0, 2.54], size: [1.8, 1.8], drill: .8, shape: 'circle' }],
    holes: [{ id: 'left', at: [-3, -2.5], diameter: 1.2 }, { id: 'right', at: [3, -2.5], diameter: 1.2 }, { id: 'bottom', at: [3, 2.5], diameter: 1.2 }],
    courtyard: [[-4, -4], [4, -4], [4, 4], [-4, 4]],
  };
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

it('the actual DSN router respects native keepouts and preserves them through SES import', async (context) => {
  if (!(await locateAutorouter()).available) { context.skip(); return; }
  const project = electricalFixture(); project.pcb.traces = [];
  project.pcb.keepouts = [normalizePcbKeepout({ id: 'routingBarrier', layers: ['top', 'bottom'], polygon: { outer: [[28, 18], [32, 18], [32, 22], [28, 22]], holes: [] }, pads: false }, project.pcb)];
  const request = routeRequest(project, fixtureLookup(project));
  expect(request.keepouts).toHaveLength(1);
  const result = await routeNative(request);
  expect(result.traces.some((trace) => trace.points.some(([, y]) => y < 18 || y > 22))).toBe(true);
  project.pcb.traces = result.traces.map((trace, index) => ({ ...trace, id: `T${index}`, netId: project.nets.find((net) => net.name === trace.net)!.id }));
  project.pcb.vias = result.vias.map((via, index) => ({ ...via, id: `V${index}`, netId: project.nets.find((net) => net.name === via.net)!.id }));
  expect(ratsnest(project, fixtureLookup(project))).toEqual([]);
}, 60000);

it('a native autoroute blocked by rule areas fails without returning or storing invalid copper', async (context) => {
  if (!(await locateAutorouter()).available) { context.skip(); return; }
  const project = electricalFixture(); project.pcb.traces = [];
  project.pcb.keepouts = [normalizePcbKeepout({ id: 'blocked', layers: ['top', 'bottom'], polygon: { outer: [[0, 0], [project.pcb.width, 0], [project.pcb.width, project.pcb.height], [0, project.pcb.height]], holes: [] }, pads: false }, project.pcb)];
  const before = structuredClone(project);
  await expect(routeNative(routeRequest(project, fixtureLookup(project)))).rejects.toThrow(/DRC finding|routing failed/);
  expect(project).toEqual(before);
}, 60000);

it('pour-only exclusions do not change the routing request or routing reference identity', () => {
  const project = electricalFixture(), before = routeRequest(project, fixtureLookup(project));
  project.pcb.keepouts = [normalizePcbKeepout({ id: 'pourOnly', layers: ['top'], polygon: { outer: [[28, 5], [32, 5], [32, 35], [28, 35]], holes: [] }, tracks: false, vias: false, pads: false, pours: true }, project.pcb)];
  expect(routeRequest(project, fixtureLookup(project))).toEqual(before);
});

it('the actual DSN engine routes at an explicit class preferred width and validates its min/max rules', async (context) => {
  if (!(await locateAutorouter()).available) { context.skip(); return; }
  const project = electricalFixture(); project.pcb.traces = [];
  project.pcb.netClasses = normalizePcbNetClasses({ classes: [{ id: 'signal', name: 'Explicit signal', trackWidth: .4, minWidth: .3, maxWidth: .5, clearance: .6, viaDrill: .3, viaDiameter: .7 }], assignments: [{ netId: project.nets[0].id, classId: 'signal' }] });
  const request = routeRequest(project, fixtureLookup(project));
  expect(request.nets[0]).toMatchObject({ width: .4, minWidth: .3, maxWidth: .5, clearance: .6, viaDrill: .3, viaDiameter: .7 });
  const result = await routeNative(request);
  expect(result.traces.length).toBeGreaterThan(0);
  expect(result.traces.every((trace) => Math.abs(trace.width - .4) < .000001)).toBe(true);
  expect(result.vias.every((via) => via.drill >= .3 && via.diameter >= .7)).toBe(true);
}, 60000);

it('actual DSN routing detours around the larger class clearance of a foreign single-pad net', async (context) => {
  if (!(await locateAutorouter()).available) { context.skip(); return; }
  const project = electricalFixture(), def = project.customModules[0];
  def.pins = [{ id: 'SIG', name: 'Signal', kind: 'passive' }];
  def.footprint = { width: 1, height: 1, pads: [{ number: '1', pinId: 'SIG', at: [0, 0], size: [.8, .8], drill: .4, shape: 'circle' }], courtyard: [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]] };
  project.parts.push({ ...project.parts[0], id: 'FOREIGN', name: 'Foreign class contact' });
  project.pcb.traces = []; project.pcb.placements.FOREIGN = { x: 30, y: 21, rotation: 0, side: 'top' };
  project.nets.push({ id: 'SINGLE', name: 'SINGLE_FOREIGN', nodes: [{ partId: 'FOREIGN', pinId: 'SIG' }] });
  project.pcb.netClasses = normalizePcbNetClasses({ classes: [{ id: 'foreign', name: 'Foreign isolation', trackWidth: .25, minWidth: .2, maxWidth: .5, clearance: 1.5 }], assignments: [{ netId: 'SINGLE', classId: 'foreign' }] });
  const request = routeRequest(project, fixtureLookup(project));
  expect(request.nets).toHaveLength(1); expect(request.singlePadNets).toMatchObject([{ name: 'SINGLE_FOREIGN', clearance: 1.5 }]);
  const result = await routeNative(request);
  const distance = (a: number[], b: number[]) => {
    const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((30-a[0])*dx+(21-a[1])*dy)/(dx*dx+dy*dy)));
    return Math.hypot(30-a[0]-t*dx,21-a[1]-t*dy);
  };
  expect(result.traces.length).toBeGreaterThan(0);
  for (const trace of result.traces) expect(distance(trace.points[0],trace.points[1]) - trace.width/2 - .4).toBeGreaterThanOrEqual(1.5-.00001);
  expect(result.traces.every((trace) => trace.net !== 'SINGLE_FOREIGN')).toBe(true);
}, 60000);
