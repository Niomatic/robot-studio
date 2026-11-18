import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { BUILTIN_CATALOG } from '@core/catalog';
import { applyCommand } from '@core/commands';
import { createProject, makeLookup } from '@core/project';
import { resolvedFootprint } from '@core/pcbFootprint';
import { Jobs } from '../jobs/Jobs';
import { KicadLibraries } from './KicadLibraries';

const SHARE = process.env.ROBOT_STUDIO_KICAD_SHARE ?? 'D:/Robot-Studio/.tools/kicad/share/kicad';

it.skipIf(!existsSync(join(SHARE, 'symbols')))('finds a chip in KiCad\'s libraries, offers its footprints, and adds a part of it with its pads, in one step (brief 166, S3d)', async () => {
  process.env.ROBOT_STUDIO_KICAD_SHARE = SHARE;
  const libraries = new KicadLibraries(new Jobs());
  const found = await libraries.search('LM358');
  expect(found.symbols[0]).toMatchObject({ library: 'Amplifier_Operational', name: 'LM358' });
  expect((await libraries.search('dual opamp')).total).toBeGreaterThan(10);
  const details = await libraries.details('Amplifier_Operational', 'LM358');
  expect(details.symbol).toMatchObject({ units: 3, pins: 8 });
  expect(details.footprints[0]).toBe('Package_SO:SOIC-8_3.9x4.9mm_P1.27mm');
  const { module } = await libraries.module('Amplifier_Operational', 'LM358', 'Package_SO:SOIC-8_3.9x4.9mm_P1.27mm');
  const catalog = new Map(BUILTIN_CATALOG.map((def) => [def.id, def]));
  let project = createProject('KiCad parts');
  const library = (id: string) => catalog.get(id);
  const lookup = (id: string) => makeLookup(project, library)(id);
  const added = applyCommand(project, { type: 'part.addModule', module, boardId: 'PCB1' }, library);
  project = added.project;
  expect(added.result).toMatchObject({ module: module.id });
  const part = project.parts.find((item) => item.id === added.result.id)!;
  const def = lookup(part.moduleId)!;
  expect(def.footprint?.pads).toHaveLength(8);
  expect(resolvedFootprint(def).pads).toHaveLength(8);
  // Added again: the module is reused, not defined twice.
  project = applyCommand(project, { type: 'part.addModule', module, boardId: 'PCB1' }, library).project;
  expect(project.customModules.filter((item) => item.id === module.id)).toHaveLength(1);
  expect(project.parts.filter((item) => item.moduleId === module.id)).toHaveLength(2);
  await expect(libraries.module('Amplifier_Operational', 'LM358', 'Nowhere:Nothing')).rejects.toThrow(/no footprint/);
}, 120_000);
