import { expect, it } from 'vitest';
import { applyCommand } from '@core/commands';
import { localEda } from '../eda/Eda';
import { nativeBoardDrc } from './boardDrc';
import { configureNativeBoard } from './board';
import { electricalFixture, fixtureLookup } from './fixture';
import { locateKicad } from './locator';
import { boardCircuit } from '@core/boardCircuit';
import { nativeFootprintBundle } from './footprintBundle';
import { resolvePcbModel } from '../pcbModels';

it('native KiCad cuts a board of its own shape: rounded corners and cutouts on Edge.Cuts, copper checked against them (brief 159)', async (context) => {
  const cli = await locateKicad();
  if (!cli.available || !cli.supported) { context.skip(); return; }
  const fixture = electricalFixture(), lookup = fixtureLookup(fixture);
  const project = applyCommand(fixture, { type: 'pcb.configure', configuration: { outline: { corner: 4, cutouts: [{ kind: 'circle', at: [50, 32], diameter: 5 }, { kind: 'rect', at: [12, 32], size: [8, 3], radius: 1.5 }] } } } as never, lookup).project;
  const bundle = await nativeFootprintBundle(await configureNativeBoard(await localEda.kicadPcb(boardCircuit(project, lookup)), project.pcb), project, lookup, resolvePcbModel);
  expect((bundle.text.match(/\(layer "?Edge\.Cuts"?\)/g) ?? []).length).toBeGreaterThan(30);
  expect(bundle.text).toMatch(/\(gr_circle[\s\S]{0,160}?\(layer "?Edge\.Cuts"?\)/);
  const { findings } = await nativeBoardDrc(project, lookup, localEda);
  expect(findings.map((finding) => finding.code)).not.toContain('kicad.drc.invalid_outline');
  // Copper across a cutout is copper too near the board's edge.
  const crossing = applyCommand(project, { type: 'pcb.trace.add', net: 'SIGNAL', points: [[44, 32], [56, 32]], width: .25 } as never, lookup).project;
  const across = await nativeBoardDrc(crossing, lookup, localEda);
  expect(across.findings.some((finding) => /copper_edge_clearance/.test(finding.code))).toBe(true);
}, 120_000);
