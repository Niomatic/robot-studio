import { expect, it } from 'vitest';
import { boardCircuit } from '@core/boardCircuit';
import { normalizePcbNetClasses } from '@core/pcbNetClasses';
import { pointInPcbPolygon } from '@core/pcbZoneGeometry';
import { localEda } from '../eda/Eda';
import { fixtureLookup } from './fixture';
import { nativeBoardDrc } from './boardDrc';
import { nativeProject } from './board';
import { zoneFixture } from '../zones/fixture';
import { fillNativeZones, locateZoneEngine } from '../zones/provider';

function classFixture() {
  const project = zoneFixture();
  project.pcb.netClasses = normalizePcbNetClasses({ classes: [
    { id: 'return', name: 'Ground return', trackWidth: .4, minWidth: .3, maxWidth: .6, clearance: .6, viaDrill: .4, viaDiameter: .8 },
    { id: 'signal', name: 'Small signal', trackWidth: .25, minWidth: .1, maxWidth: .4, clearance: .15, viaDrill: .2, viaDiameter: .6 },
  ], assignments: [{ netId: 'GND', classId: 'return' }, { netId: 'SIG', classId: 'signal' }] });
  return project;
}

it('exports literal native class assignments and applies both classes to actual filled copper clearance', async (context) => {
  if (!(await locateZoneEngine()).supported) { context.skip(); return; }
  const project = classFixture(), lookup = fixtureLookup(project);
  const native = JSON.parse(await nativeProject(boardCircuit(project, lookup), project.pcb, project.nets));
  expect(native.net_settings.netclass_patterns).toEqual([]);
  expect(native.net_settings.netclass_assignments).toMatchObject({ GND: ['Ground return'], SIGNAL: ['Small signal'] });
  expect(native.net_settings.classes.find((item: { name: string }) => item.name === 'Small signal')).toMatchObject({ track_width: .25, clearance: .15, via_drill: .2, via_diameter: .6 });
  const filled = await fillNativeZones(project, lookup, localEda), ground = filled.fill.zones[0].polygons;
  expect(ground.some((polygon) => pointInPcbPolygon([16.45, 10], polygon))).toBe(false);
  expect(ground.some((polygon) => pointInPcbPolygon([16.65, 10], polygon))).toBe(true);
  expect(filled.findings.filter((finding) => finding.severity === 'error')).toEqual([]);
}, 60000);

it('the actual CLI enforces class min/max width while allowing a width below its preferred value', async (context) => {
  if (!(await locateZoneEngine()).supported) { context.skip(); return; }
  const project = classFixture(); project.pcb.zones = []; project.pcb.keepouts = [];
  project.pcb.traces = [{ id: 'T1', netId: 'GND', layer: 'top', width: .35, points: [[5, 10], [10, 10]] }];
  const lookup = fixtureLookup(project);
  expect((await nativeBoardDrc(project, lookup, localEda)).findings).toEqual([]);
  for (const width of [.2, .7]) {
    project.pcb.traces[0].width = width;
    const result = await nativeBoardDrc(project, lookup, localEda);
    expect(result.findings.some((finding) => /track_width/.test(finding.code)), `Native CLI must reject ${width}mm`).toBe(true);
  }
}, 60000);

it('the actual CLI permits a smaller class via and rejects a via below its own class minimum', async (context) => {
  if (!(await locateZoneEngine()).supported) { context.skip(); return; }
  const project = classFixture(); project.pcb.zones = []; project.pcb.keepouts = [];
  project.pcb.traces = [{ id: 'T1', netId: 'GND', layer: 'top', width: .4, points: [[5, 10], [10, 10]] }];
  project.pcb.vias = [{ id: 'V1', netId: 'SIG', at: [15, 10], drill: .2, diameter: .6 }];
  const lookup = fixtureLookup(project);
  expect((await nativeBoardDrc(project, lookup, localEda)).findings.filter((finding) => finding.severity === 'error')).toEqual([]);
  project.pcb.vias[0] = { ...project.pcb.vias[0], netId: 'GND', at: [7, 10] };
  const result = await nativeBoardDrc(project, lookup, localEda);
  expect(result.findings.some((finding) => /via_diameter|hole_size/.test(finding.code))).toBe(true);
}, 60000);

it('retains the canonical power minimum for an unassigned supply beside unrelated assigned classes', async (context) => {
  if (!(await locateZoneEngine()).supported) { context.skip(); return; }
  const project = classFixture(); project.pcb.zones = []; project.pcb.keepouts = [];
  project.customModules[0].pins![0].kind = 'power_in';
  project.pcb.netClasses!.assignments = project.pcb.netClasses!.assignments.filter((item) => item.netId !== 'GND');
  project.pcb.traces = [{ id: 'SUPPLY', netId: 'GND', layer: 'top', width: .4, points: [[5, 10], [10, 10]] }];
  const lookup = fixtureLookup(project);
  expect((await nativeBoardDrc(project, lookup, localEda)).findings.some((finding) => /track_width/.test(finding.code))).toBe(true);
  project.pcb.traces[0].width = .6;
  expect((await nativeBoardDrc(project, lookup, localEda)).findings).toEqual([]);
}, 60000);

it('does not relax unassigned via diameter or annular copper when another class lowers the physical floor', async (context) => {
  if (!(await locateZoneEngine()).supported) { context.skip(); return; }
  const project = classFixture(); project.pcb.zones = []; project.pcb.keepouts = [];
  project.pcb.netClasses!.assignments = project.pcb.netClasses!.assignments.filter((item) => item.netId !== 'GND');
  project.pcb.netClasses!.classes[1] = { ...project.pcb.netClasses!.classes[1], viaDrill: .4, viaDiameter: .6 };
  project.pcb.traces = [{ id: 'GND', netId: 'GND', layer: 'top', width: .4, points: [[5, 10], [10, 10]] }, {id:'BOTTOM',netId:'GND',layer:'bottom',width:.4,points:[[7,10],[10,10]]}];
  project.pcb.vias = [{ id: 'V1', netId: 'GND', at: [7, 10], drill: .4, diameter: .7 }];
  const lookup = fixtureLookup(project);
  const diameter = await nativeBoardDrc(project, lookup, localEda);
  expect(diameter.findings.some((finding) => /via_diameter/.test(finding.code))).toBe(true);
  project.pcb.vias[0] = { ...project.pcb.vias[0], diameter: .8, drill: .6 };
  const annulus = await nativeBoardDrc(project, lookup, localEda);
  expect(annulus.findings.some((finding) => /annular_width/.test(finding.code))).toBe(true);
  project.pcb.netClasses!.assignments.push({netId:'GND',classId:'return'});
  expect((await nativeBoardDrc(project,lookup,localEda)).findings.some((finding)=>/annular_width/.test(finding.code))).toBe(true);
  project.pcb.vias[0].drill = .4;
  expect((await nativeBoardDrc(project, lookup, localEda)).findings).toEqual([]);
  project.pcb.netClasses!.assignments[project.pcb.netClasses!.assignments.findIndex((item)=>item.netId==='GND')].classId='signal';
  project.pcb.traces.forEach((trace)=>{trace.width=.3;});
  project.pcb.vias[0].diameter=.6;
  expect((await nativeBoardDrc(project,lookup,localEda)).findings).toEqual([]);
}, 60000);

it('actual scoped pair gaps override only member clearance and preserve the class clearance to a foreign net', async (context) => {
  if (!(await locateZoneEngine()).supported) { context.skip(); return; }
  const project = classFixture(), pcb = project.pcb, def = project.customModules[0];
  pcb.zones = []; pcb.keepouts = [];
  def.footprint = { width: .8, height: .8, pads: [{ number: '1', pinId: 'SIG', at: [0, 0], size: [.7, .7], drill: .3, shape: 'circle' }], courtyard: [[-.4, -.4], [.4, -.4], [.4, .4], [-.4, .4]] };
  project.parts = ['J1', 'J2', 'J3', 'J4'].map((id) => ({ ...project.parts[0], id, name: id }));
  project.nets[1].nodes = ['J3', 'J4'].map((partId) => ({ partId, pinId: 'SIG' }));
  pcb.placements = { J1: { x: 5, y: 5, rotation: 0, side: 'top' }, J2: { x: 25, y: 5, rotation: 0, side: 'top' }, J3: { x: 8, y: 6, rotation: 0, side: 'top' }, J4: { x: 28, y: 6, rotation: 0, side: 'top' } };
  pcb.netClasses!.classes[0] = { ...pcb.netClasses!.classes[0], minWidth: .2, trackWidth: .25, clearance: .8 };
  pcb.netClasses!.classes[1].clearance = .6;
  pcb.routing = { pairs: [{ id: 'PAIR', name: 'Explicit test pair', positiveNetId: 'GND', negativeNetId: 'SIG', width: .25, gap: .2, viaGap: .2 }], lengthTargets: [], pairTargets: [] };
  pcb.traces = [{ id: 'P', netId: 'GND', layer: 'top', width: .25, points: [[5, 5], [25, 5]] }, { id: 'N', netId: 'SIG', layer: 'top', width: .25, points: [[8, 6], [28, 6]] }];
  const lookup = fixtureLookup(project);
  expect((await nativeBoardDrc(project, lookup, localEda)).findings).toEqual([]);
  project.parts.push({ ...project.parts[0], id: 'J5', name: 'Foreign contact' });
  project.nets.push({ id: 'FOREIGN', name: 'FOREIGN', nodes: [{ partId: 'J5', pinId: 'SIG' }] });
  pcb.placements.J5 = { x: 15, y: 6.5, rotation: 0, side: 'top' };
  expect((await nativeBoardDrc(project, fixtureLookup(project), localEda)).findings.some((finding) => /clearance/.test(finding.code))).toBe(true);
}, 60000);
