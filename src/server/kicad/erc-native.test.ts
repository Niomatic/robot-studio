import { expect, it } from 'vitest';
import { BUILTIN_CATALOG } from '@core/catalog';
import { applyCommand, type Command } from '@core/commands';
import { createProject, makeLookup } from '@core/project';
import { DEFAULT_PIN_MAP, ERC_PIN_KINDS } from '@core/schematicErcSettings';
import type { Project } from '@core/types';
import { locateKicad } from './locator';
import { nativeSchematicErc } from './ErcService';

it('native KiCad checks the schematic and names the pins of each violation in the project\'s own ids (brief 166)', async (context) => {
  const cli = await locateKicad();
  if (!cli.available || !cli.supported || !cli.path) { context.skip(); return; }
  let project: Project = createProject('ERC native fixture');
  const catalog = new Map(BUILTIN_CATALOG.map((def) => [def.id, def]));
  const lookup = (id: string) => makeLookup(project, (wanted) => catalog.get(wanted))(id);
  const run = (command: Command) => { const outcome = applyCommand(project, command, lookup); project = outcome.project; return outcome.result; };
  // Two line sensors whose digital outputs drive one net, their supplies left open.
  const a = String(run({ type: 'part.add', moduleId: 'sensor.line.tcrt5000', boardId: 'PCB1', schematic: { x: 100, y: 100 } }).id);
  const b = String(run({ type: 'part.add', moduleId: 'sensor.line.tcrt5000', boardId: 'PCB1', schematic: { x: 600, y: 100 } }).id);
  run({ type: 'net.connect', name: 'LINE', pins: [{ partId: a, pinId: 'DO' }, { partId: b, pinId: 'DO' }] });
  const found = await nativeSchematicErc(project, lookup);
  const pinsOf = (rule: string) => found.violations.filter((violation) => violation.rule === rule).flatMap((violation) => violation.pins.map((pin) => `${pin.partId}.${pin.pinId}`)).sort();
  expect(found.version).toMatch(/^\d+\.\d+/);
  // Two outputs on one net conflict: KiCad names both, in the project's own ids.
  expect(pinsOf('pin_to_pin')).toEqual([`${a}.DO`, `${b}.DO`].sort());
  // The open supply pins are named one by one.
  expect(pinsOf('pin_not_connected')).toEqual(expect.arrayContaining([`${a}.VCC`, `${a}.GND`, `${b}.VCC`, `${b}.GND`]));
  // Flagged not connected, they are meant: what is left is the conflict alone.
  run({ type: 'schematic.noConnect', pins: [a, b].flatMap((partId) => [{ partId, pinId: 'VCC' }, { partId, pinId: 'GND' }]), on: true });
  const flagged = await nativeSchematicErc(project, lookup);
  expect(flagged.violations.filter((violation) => !violation.excluded && violation.rule === 'pin_not_connected')).toEqual([]);
  expect(flagged.violations.some((violation) => violation.rule === 'pin_to_pin')).toBe(true);
}, 240_000);

it('native KiCad follows the project\'s own rule check settings: a severity set to ignore, an output pair allowed by the pin map (brief 166, S3)', async (context) => {
  const cli = await locateKicad();
  if (!cli.available || !cli.supported || !cli.path) { context.skip(); return; }
  let project: Project = createProject('ERC settings fixture');
  const catalog = new Map(BUILTIN_CATALOG.map((def) => [def.id, def]));
  const lookup = (id: string) => makeLookup(project, (wanted) => catalog.get(wanted))(id);
  const run = (command: Command) => { const outcome = applyCommand(project, command, lookup); project = outcome.project; return outcome.result; };
  const a = String(run({ type: 'part.add', moduleId: 'sensor.line.tcrt5000', boardId: 'PCB1', schematic: { x: 100, y: 100 } }).id);
  const b = String(run({ type: 'part.add', moduleId: 'sensor.line.tcrt5000', boardId: 'PCB1', schematic: { x: 600, y: 100 } }).id);
  run({ type: 'net.connect', name: 'LINE', pins: [{ partId: a, pinId: 'DO' }, { partId: b, pinId: 'DO' }] });
  // Open supplies ignored, and two outputs allowed on one net (wired-OR outputs, say).
  const map = DEFAULT_PIN_MAP.map((row) => [...row]);
  const out = ERC_PIN_KINDS.indexOf('output');
  map[out][out] = 0;
  run({ type: 'schematic.erc.settings', severities: { pin_not_connected: 'ignore' }, pinMap: map });
  const found = await nativeSchematicErc(project, lookup);
  expect(found.violations.filter((violation) => violation.rule === 'pin_not_connected' || violation.rule === 'pin_to_pin')).toEqual([]);
  // Back to KiCad's defaults, both come back.
  run({ type: 'schematic.erc.settings', reset: true });
  expect(project.ercSettings).toBeUndefined();
  const again = await nativeSchematicErc(project, lookup);
  expect(again.violations.some((violation) => violation.rule === 'pin_to_pin')).toBe(true);
  expect(again.violations.some((violation) => violation.rule === 'pin_not_connected')).toBe(true);
}, 240_000);
