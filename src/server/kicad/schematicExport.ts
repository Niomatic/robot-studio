import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { SCHEMATIC_EXPORT_FORMATS, type SchematicExportFormat } from '@core/schematicExport';
import type { GeneratedSchematic } from './schematic';

/** A folder the person (or an agent) named as the destination: it has to be there already, and be a folder. */
export function destinationFolder(folder: unknown): string {
  if (typeof folder !== 'string' || !isAbsolute(folder)) throw new Error('The destination must be a full path to a folder.');
  if (!existsSync(folder) || !statSync(folder).isDirectory()) throw new Error(`${folder} is not a folder.`);
  return folder;
}

/** A new folder for the export inside `parent` — "name", else "name-2", "name-3" …: an export never writes into a folder that is already there. */
export function newExportFolder(parent: string, name: string): string {
  for (let n = 1; n < 1000; n++) {
    const folder = join(parent, n === 1 ? name : `${name}-${n}`);
    if (existsSync(folder)) continue;
    mkdirSync(folder);
    return folder;
  }
  throw new Error(`${parent} already holds a thousand exports named ${name}.`);
}

const filesIn = (folder: string): string[] => readdirSync(folder, { withFileTypes: true }).flatMap((entry) => entry.isDirectory()
  ? filesIn(join(folder, entry.name)).map((file) => `${entry.name}/${file}`)
  : [entry.name]);

/**
 * Writes the formats into `folder`. The KiCad schematic is written first, for KiCad draws every other
 * format from it — into `folder/kicad` when it was asked for, else into `staging()` (a folder of the
 * app's own). `plot` runs kicad-cli. Answers with the files written, relative to `folder`.
 */
export async function writeSchematicExport(input: {
  generated: GeneratedSchematic;
  folder: string;
  name: string;
  formats: SchematicExportFormat[];
  write(folder: string, subfolder: string): string;
  staging(): string;
  plot(args: string[]): Promise<unknown>;
}): Promise<string[]> {
  const { folder, name, formats } = input;
  const schematic = formats.includes('kicad') ? input.write(folder, 'kicad') : input.write(input.staging(), 'schematic');
  const commands: Partial<Record<SchematicExportFormat, (output: string) => string[]>> = {
    pdf: (output) => ['sch', 'export', 'pdf', '--draw-hop-over', '--output', output, schematic],
    svg: (output) => ['sch', 'export', 'svg', '--draw-hop-over', '--output', output, schematic],
    netlist: (output) => ['sch', 'export', 'netlist', '--format', 'kicadsexpr', '--output', output, schematic],
    bom: (output) => ['sch', 'export', 'bom', '--output', output, schematic],
  };
  for (const format of SCHEMATIC_EXPORT_FORMATS) {
    const command = commands[format.id];
    if (!command || !formats.includes(format.id)) continue;
    const output = join(folder, format.file(name).replace(/\/$/, ''));
    await input.plot(command(output));
    if (!existsSync(output) || (statSync(output).isDirectory() ? !readdirSync(output).length : !statSync(output).size)) throw new Error(`KiCad returned success without the ${format.name}.`);
  }
  return filesIn(folder);
}
