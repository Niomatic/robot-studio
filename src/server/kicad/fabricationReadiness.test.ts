import { expect, it } from 'vitest';
import { fabricationReadiness } from './fabricationReadiness';
import { electricalFixture, fixtureLookup } from './fixture';
import type { KicadFinding } from './report';
import { pcbEngineeringReport } from '@core/pcbEngineering';

it('separates process evidence, whole-system electrical review and untested hardware without approving excluded findings', () => {
  const system = electricalFixture(), lookup = fixtureLookup(system);
  const input = { drc: [] as KicadFinding[], erc: [], sourceErc: [], unrouted: 0, footprintsVerified: true };
  expect(fabricationReadiness(system, lookup, input)).toMatchObject({ ready: false, processReady: true, electricalReady: false, hardwareValidated: false });
  const engineering = pcbEngineeringReport(system, lookup, { temperatureRise: 20, ambient: 40, minCopper: .03, minPlating: .02, widthTolerance: .2, drillTolerance: .1, currents: [{ netId: system.nets[0].id, current: .01 }], notes: [], sources: [] });
  const profiled = { ...input, engineering };
  expect(fabricationReadiness(system, lookup, profiled)).toMatchObject({ ready: true, processReady: true, electricalReady: true, hardwareValidated: false });
  input.drc = [{ code: 'kicad.drc.clearance', severity: 'info', message: 'Excluded copper conflict', parts: [], nets: [], excluded: true, items: [] }];
  expect(fabricationReadiness(system, lookup, input)).toMatchObject({ ready: false, processReady: false });
  input.drc = [];
  const source = structuredClone(system.customModules[0]);
  source.id = 'test.source'; source.pins![0] = { ...source.pins![0], kind: 'power_out', voltage: 5 };
  system.customModules.push(source); system.parts[1].moduleId = source.id;
  system.customModules[0].pins![0] = { ...system.customModules[0].pins![0], kind: 'power_in', vmax: 3.3 };
  const checked = fabricationReadiness(system, fixtureLookup(system), input);
  expect(checked).toMatchObject({ ready: false, processReady: true, electricalReady: false, hardwareValidated: false });
  expect(checked.issues.some((issue) => issue.code === 'net.overvoltage')).toBe(true);
});
