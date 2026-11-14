import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { validateSchematicFilename, type GeneratedSchematic } from './schematic';
import { schematicProject } from './schematicProject';

/** Same-basename adjacency is required by native PCB↔schematic parity checks. */
export function carrierFiles(generated: GeneratedSchematic): Record<string, string> {
  const files = { ...(generated.files ?? { 'robot.kicad_sch': generated.text }), ...generated.libraryFiles };
  if (files['robot.kicad_sch'] !== generated.text) throw new Error('The carrier schematic root is missing.');
  for (const [name, text] of Object.entries(files)) {
    if (name !== 'RobotStudio.kicad_sym' && name !== 'sym-lib-table' && name !== 'symbol-notices.txt') validateSchematicFilename(name);
    const prefix = name === 'RobotStudio.kicad_sym' ? '(kicad_symbol_lib' : name === 'sym-lib-table' ? '(sym_lib_table' : name === 'symbol-notices.txt' ? 'Robot Studio schematic symbol notices' : '(kicad_sch';
    if (!text.startsWith(prefix)) throw new Error('Invalid carrier schematic/library file.');
  }
  return files;
}

export function writeCarrierFiles(folder: string, generated: GeneratedSchematic): string {
  for (const [name, text] of Object.entries(carrierFiles(generated))) writeFileSync(join(folder, name), text, { encoding: 'utf8', flag: 'wx' });
  const project = join(folder, 'robot.kicad_pro');
  if (!existsSync(project)) writeFileSync(project, schematicProject(), { encoding: 'utf8', flag: 'wx' });
  return join(folder, 'robot.kicad_sch');
}
