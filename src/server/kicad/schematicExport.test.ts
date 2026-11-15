import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { schematicExportFormats, schematicExportName } from '@core/schematicExport';
import { electricalFixture, fixtureLookup } from './fixture';
import { writeSchematicFiles } from './KicadService';
import { generateSchematic } from './schematic';
import { destinationFolder, newExportFolder, writeSchematicExport } from './schematicExport';

const scratch = () => mkdtempSync(join(tmpdir(), 'robot-schematic-export-'));
/** Stands in for kicad-cli: writes what it was asked to write, and remembers the call. */
function fakeKicad(calls: string[][]) {
  return async (args: string[]) => {
    calls.push(args);
    const output = args[args.indexOf('--output') + 1];
    if (args[2] === 'svg') { mkdirSync(output); writeFileSync(join(output, 'robot.svg'), '<svg/>'); } else writeFileSync(output, 'data');
  };
}

describe('the schematic\'s export (brief 120)', () => {
  it('takes known formats, each once, in the dialog\'s order, and names the export after the robot and its board', () => {
    expect(schematicExportFormats(['pdf', 'kicad', 'pdf'])).toEqual(['kicad', 'pdf']);
    expect(() => schematicExportFormats([])).toThrow(/at least one/);
    expect(() => schematicExportFormats(['kicad', 'gerber'])).toThrow(/Unknown export format gerber/);
    expect(schematicExportName('Hexapod H1', 'Controller carrier')).toBe('hexapod-h1-controller-carrier-schematic');
    expect(schematicExportName('  ')).toBe('robot-schematic');
  });

  it('writes into a new folder every time, inside an existing folder only', () => {
    const parent = scratch();
    expect(newExportFolder(parent, 'robot-schematic')).toBe(join(parent, 'robot-schematic'));
    expect(newExportFolder(parent, 'robot-schematic')).toBe(join(parent, 'robot-schematic-2'));
    expect(() => destinationFolder('relative/folder')).toThrow(/full path/);
    expect(() => destinationFolder(join(parent, 'missing'))).toThrow(/is not a folder/);
    expect(destinationFolder(parent)).toBe(parent);
  });

  it('writes the KiCad schematic it was asked for, and has KiCad draw the rest from it', async () => {
    const project = electricalFixture();
    const generated = await generateSchematic(project, fixtureLookup(project));
    const write = (folder: string, name: string) => writeSchematicFiles(folder, generated, name);
    const only = newExportFolder(scratch(), 'robot-schematic'), calls: string[][] = [];
    expect(await writeSchematicExport({ generated, folder: only, name: 'robot-schematic', formats: ['kicad'], write, staging: scratch, plot: fakeKicad(calls) })).toContain('kicad/robot.kicad_sch');
    expect(calls).toEqual([]);

    // Without the KiCad schematic among the formats, KiCad draws from one written apart.
    const folder = newExportFolder(scratch(), 'robot-schematic'), staging = scratch();
    const files = await writeSchematicExport({ generated, folder, name: 'robot-schematic', formats: ['pdf', 'svg', 'netlist', 'bom'], write, staging: () => staging, plot: fakeKicad(calls) });
    expect(files.sort()).toEqual(['robot-schematic-bom.csv', 'robot-schematic.net', 'robot-schematic.pdf', 'svg/robot.svg']);
    expect(calls.map((args) => args.slice(0, 3))).toEqual([['sch', 'export', 'pdf'], ['sch', 'export', 'svg'], ['sch', 'export', 'netlist'], ['sch', 'export', 'bom']]);
    expect(calls[0]).toContain('--draw-hop-over');
    expect(calls.every((args) => args[args.length - 1] === join(staging, 'schematic', 'robot.kicad_sch'))).toBe(true);
    expect(readdirSync(folder)).not.toContain('kicad');

    // KiCad that answers without writing the file is not taken at its word.
    const silent = newExportFolder(scratch(), 'robot-schematic');
    await expect(writeSchematicExport({ generated, folder: silent, name: 'robot-schematic', formats: ['pdf'], write, staging: scratch, plot: async () => undefined })).rejects.toThrow(/without the PDF/);
    expect(existsSync(join(silent, 'robot-schematic.pdf'))).toBe(false);
  }, 30_000);
});
