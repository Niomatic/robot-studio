import { describe, expect, it } from 'vitest';
import { applyCommand } from '@core/commands';
import { PICTURE_BAND, SCH } from '@core/schematic';
import { schematicImageDataUrl } from '@core/schematicAppearanceImage';
import { electricalFixture, fixtureLookup, png } from './fixture';
import { generateSchematic, schematicCircuit } from './schematic';

describe('KiCad schematic adapter', () => {
  it('exports real library symbols, electrical pins and named connections without changing the project', async () => {
    const project = electricalFixture();
    const before = JSON.stringify(project);
    const circuit = schematicCircuit(project, fixtureLookup(project));
    expect(circuit.filter((element) => element.type === 'schematic_component')).toHaveLength(2);
    expect(circuit.filter((element) => element.type === 'source_port')).toHaveLength(4);
    expect(circuit.filter((element) => element.type === 'source_port' && element.name === 'SIG').every((element) => element.is_bidirectional)).toBe(true);
    const generated = await generateSchematic(project, fixtureLookup(project));
    expect(generated.text).toContain('(kicad_sch');
    expect(generated.text).toContain('(lib_symbols');
    expect(generated.text).toContain('bidirectional');
    // The sheet draws SIGNAL as a wire between the two pins: KiCad wires, and one label that keeps its name.
    expect(generated.text).toContain('(wire');
    expect(generated.text.match(/\(global_label "SIGNAL"/g)).toHaveLength(1);
    for (const part of project.parts) {
      expect(generated.text).toContain(`(property "Reference" "${part.id}"`);
      expect(Object.values(generated.uuidParts)).toContain(part.id);
    }
    expect(JSON.stringify(project)).toBe(before);
  }, 30_000);

  it('joins every pin by its label on a sheet with no drawing of its own (the carrier\'s)', async () => {
    const project = electricalFixture();
    const generated = await generateSchematic(project, fixtureLookup(project), { drawing: false });
    expect(generated.text).not.toContain('(wire');
    expect(generated.text.match(/\(global_label "SIGNAL"/g)).toHaveLength(2);
  }, 30_000);

  it('puts a part\'s picture in the band of its symbol, as the sheet shows it', async () => {
    let project = electricalFixture();
    const picture = schematicImageDataUrl(png(200, 100, 2835));
    project = applyCommand(project, { type: 'schematic.appearance.set', target: { kind: 'part', id: project.parts[0].id }, appearance: { imageDataUrl: picture } }, () => undefined).project;
    const lookup = fixtureLookup(project);
    // Its pins sit lower by the band, as on the sheet (circuit y runs up; 15 mm a circuit unit).
    const top = (drawing: boolean) => Math.max(...schematicCircuit(project, lookup, { drawing }).filter((element) => element.type === 'schematic_port' && element.schematic_component_id === 'sch0').map((element) => (element.center as { y: number }).y));
    expect(top(false) - top(true)).toBeCloseTo(PICTURE_BAND * 2.54 / SCH.grid / 15);
    const generated = await generateSchematic(project, lookup);
    const images = [...generated.text.matchAll(/\(image\s+\(at ([\d.-]+) ([\d.-]+)\)\s+\(scale ([\d.]+)\)/g)];
    expect(images).toHaveLength(1);
    expect(generated.warnings.some((warning) => warning.includes('1 part picture'))).toBe(true);
    expect(await generateSchematic(project, lookup, { drawing: false }).then((schematic) => schematic.text)).not.toContain('(image');
  }, 30_000);

  it('rejects dangling pin references rather than silently dropping connections', async () => {
    const project = electricalFixture();
    project.nets[0].nodes[0].pinId = 'missing';
    await expect(generateSchematic(project, fixtureLookup(project))).rejects.toThrow('missing pin');
  });
});
